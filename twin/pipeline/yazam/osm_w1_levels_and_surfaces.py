# Closes W1 (0/7,427 buildings getting OSM levels/heights in Ashdod tiles) + Morning Question 4d (OSM sidewalk/kerb surface tags)
import math
import re

NUM_RE = re.compile(r'[-+]?\d+(?:\.\d+)?')

def parse_positive_float(raw, min_val=0.5, max_val=900.0):
    if raw is None:
        return None
    s = str(raw).strip().lower().replace('m', '').strip()
    m = NUM_RE.search(s)
    if not m:
        return None
    val = float(m.group(0))
    if not math.isfinite(val) or val < min_val or val > max_val:
        return None
    return val

def extract_osm_building_height_inputs(osm_tags, field_obs=None):
    """
    Maps raw OSM/Overture building tags directly into `pipeline/yazam/heights.py` contract:
    - H_osm (source 'H'): explicit OSM `height` in meters (sigma = 1.5m)
    - L_osm (source 'L'): explicit OSM `building:levels` (+ optional `roof:levels`) (sigma = 1.0 floor)
    - F_multi (Queue #7): field floor counts accepted ONLY if n >= 2 independent angles and sigma <= 1.0 floor!
    - Fallback 'R': rule-of-thumb only when H_osm, L_osm, and F_multi are all absent.
    """
    tags = osm_tags or {}
    h_osm = parse_positive_float(tags.get('height') or tags.get('building:height'), 1.5, 500.0)
    l_main = parse_positive_float(tags.get('building:levels') or tags.get('levels'), 1.0, 120.0)
    l_roof = parse_positive_float(tags.get('roof:levels'), 0.0, 20.0) or 0.0

    # Sanhedrin Queue #7: Multi-angle field observation gate (n >= 2 and sigma <= 1.0)
    if field_obs and isinstance(field_obs, (list, tuple)) and len(field_obs) >= 2:
        vals = [float(x) for x in field_obs if x is not None and math.isfinite(float(x)) and 1 <= float(x) <= 120]
        if len(vals) >= 2:
            mean_l = sum(vals) / len(vals)
            var = sum((v - mean_l) ** 2 for v in vals) / (len(vals) - 1)
            sd = math.sqrt(var)
            if sd <= 1.0:
                return {
                    "source": "F",
                    "L_verified": round(mean_l),
                    "H_osm": h_osm,
                    "sigma_floors": round(max(0.5, sd), 2),
                    "n_angles": len(vals)
                }

    if h_osm is not None:
        return {
            "source": "H",
            "H_osm": round(h_osm, 2),
            "L_osm": round(l_main + l_roof) if l_main is not None else None,
            "sigma_m": 1.5
        }

    if l_main is not None:
        total_levels = round(l_main + 0.5 * l_roof, 1)
        return {
            "source": "L",
            "L_osm": total_levels,
            "H_osm": None,
            "sigma_floors": 1.0
        }

    return {"source": "R", "L_osm": None, "H_osm": None, "sigma_floors": 2.5}

def split_dimri_lot_polygon(footprint_xy, height_m=141.52, lot_threshold_m2=2000.0):
    """
    Closes N10: When a high-rise (>80m) is tagged on an entire construction parcel (>2,000 m2, e.g. Dimri w189733330 = 3,336.8 m2),
    keep the full parcel as a 3-floor commercial podium (11.5m) and extrude only a 25x25m (625m2) core at the centroid to height_m.
    """
    if not footprint_xy or len(footprint_xy) < 3:
        return []
    area = 0.0
    cx = sum(p[0] for p in footprint_xy) / len(footprint_xy)
    cy = sum(p[1] for p in footprint_xy) / len(footprint_xy)
    for i in range(len(footprint_xy)):
        x1, y1 = footprint_xy[i]
        x2, y2 = footprint_xy[(i + 1) % len(footprint_xy)]
        area += (x1 * y2 - x2 * y1)
    area = abs(area) * 0.5
    if height_m < 80.0 or area <= lot_threshold_m2:
        return [{"role": "single", "polygon": footprint_xy, "height_m": height_m, "area_m2": round(area, 1)}]
    half = 12.5  # 25m x 25m = 625 m2 tower core
    core = [(cx - half, cy - half), (cx + half, cy - half), (cx + half, cy + half), (cx - half, cy + half)]
    return [
        {"role": "podium", "polygon": footprint_xy, "height_m": 11.5, "area_m2": round(area, 1)},
        {"role": "tower_core", "polygon": core, "height_m": height_m, "area_m2": 625.0}
    ]

def extract_osm_street_surface_and_kerb(way_tags):
    """Morning Question 4d: Maps OSM highway/sidewalk/kerb tags to PBR material IDs instead of guessing."""
    t = way_tags or {}
    road_surf = (t.get('surface') or 'asphalt').lower()
    sw_surf = (t.get('sidewalk:surface') or t.get('footway:surface') or 'paving_stones').lower()
    kerb = (t.get('kerb') or 'raised').lower()
    kerb_color = t.get('kerb:colour') or ('red_white' if t.get('parking:lane:both') == 'no_stopping' else 'grey')
    return {
        "road_material": "asphalt_il" if road_surf in ('asphalt', 'paved') else "paver_grey",
        "sidewalk_material": "paver_red" if sw_surf in ('paving_stones:red', 'bricks') else "paver_grey",
        "kerb_profile": kerb,
        "kerb_paint": kerb_color
    }

def scan_json_for_pii_and_drive_ids(text):
    """Automated N4 compliance scanner: ensures zero Drive IDs and zero neighbor PII."""
    drive_id_hits = re.findall(r'1[A-Za-z0-9_-]{24,40}', text)
    # Filter out URLs if any, check raw IDs
    forbidden_terms = ['הארז 4 דירה', 'משפחת ', 'ת.ז']
    term_hits = [w for w in forbidden_terms if w in text]
    return {"clean": len(drive_id_hits) == 0 and len(term_hits) == 0, "drive_ids": drive_id_hits, "pii_terms": term_hits}
