#!/usr/bin/env python3
"""Measure surface colors (CIE Lab, sRGB hex, linear RGB, brightness Y) from Ariel's Ha'Erez & Chess Club photos.

Usage:
  python -I -X utf8 twin/integration/tools/haerez-look/measure_photos.py [--debug-dir <dir>]

Reads:
  twin/data/photos/night-2026-11-30-{1,2,3,4}.jpg
Writes:
  twin/integration/tools/haerez-look/measured_params.json

All coordinates are normalized [x0, y0, x1, y1] in 0..1 on the 2212x1659 REDMI Note 14 photos,
strictly excluding the bottom watermark band (y >= 0.90), car interior, and saturated glare pixels (max>=250).
Note: these are night photos under warm LED street lamps / car headlights / cool pergola LED, with phone AWB.
Reported colors are therefore measured camera-seen values (with daylight albedo derived & marked as estimated/derived).
"""
import argparse
import json
import math
import os
import numpy as np
from PIL import Image, ImageDraw

HERE = os.path.dirname(os.path.abspath(__file__))
TWIN = os.path.abspath(os.path.join(HERE, '..', '..', '..'))
PHOTOS_DIR = os.path.join(TWIN, 'data', 'photos')

# Verified ROI boxes [x0, y0, x1, y1] (0..1) on 2212x1659 photos
ROIS = {
    'night-2026-11-30-4.jpg': {
        'club_plaster_wall':       [0.84, 0.25, 0.96, 0.37],  # Chess Club upper white-cream rough plaster wall
        'club_plinth_concrete':    [0.82, 0.56, 0.97, 0.67],  # Chess Club elevated concrete terrace plinth
        'club_railing_white':      [0.78, 0.41, 0.95, 0.51],  # Chess Club white vertical-bar metal railing (top bright pixels)
        'club_stairs_concrete':    [0.67, 0.50, 0.74, 0.62],  # Concrete steps up to Chess Club entrance
        'club_canopy_dark':        [0.64, 0.34, 0.74, 0.40],  # Dark entrance canopy/awning above stairs
        'club_curb_yellow':        [0.86, 0.70, 0.97, 0.745], # Yellow painted curb along plinth base
        'dumpster_green_1100l':    [0.58, 0.52, 0.63, 0.61],  # Large 1100L 4-wheel green municipal dumpster
        'school_blue_fence':       [0.27, 0.48, 0.35, 0.56],  # Geulim School blue-teal metal vertical-bar gate/fence
        'school_facade_concrete':  [0.49, 0.40, 0.60, 0.47],  # Geulim School beige-grey 2-story concrete facade
        'parking_asphalt_lit':     [0.25, 0.64, 0.55, 0.74],  # Parking lot worn asphalt/concrete surface
        'night_sky_over_club':     [0.32, 0.27, 0.56, 0.35],  # Ashdod overcast night sky above school/club
    },
    'night-2026-11-30-2.jpg': {
        'gabled_house_plaster':    [0.34, 0.26, 0.44, 0.36],  # 2-story gabled house warm-taupe plaster wall
        'gabled_house_ac_unit':    [0.50, 0.31, 0.525, 0.345],# External white AC condenser unit on upper wall
        'pergola_cool_led':        [0.55, 0.36, 0.63, 0.41],  # Cool-white LED lit pergola/porch
        'bg_tower_facade':         [0.46, 0.16, 0.52, 0.24],  # Background residential tower light facade
        'garden_wall_beige':       [0.51, 0.56, 0.58, 0.64],  # Plastered beige garden wall
        'garden_fence_dark_slat':  [0.43, 0.52, 0.51, 0.555], # Dark metal slat fence above garden wall
        'stone_retaining_wall':    [0.01, 0.54, 0.07, 0.62],  # Natural stone retaining wall (left)
        'parking_asphalt_warm':    [0.06, 0.66, 0.32, 0.78],  # Street/parking asphalt under warm lamp
        'tree_foliage_lit':        [0.26, 0.37, 0.36, 0.48],  # Street tree foliage lit by warm street lamp
    },
    'night-2026-11-30-3.jpg': {
        'modern_villa_grey_wall':  [0.70, 0.20, 0.77, 0.27],  # Modern 2-story villa dark-grey upper plaster
        'modern_villa_gate_frame': [0.66, 0.38, 0.79, 0.42],  # Concrete lintel/frame above garage gate
        'modern_villa_black_gate': [0.66, 0.44, 0.79, 0.56],  # Wide black/anthracite slatted garage gate
        'red_paver_sidewalk':      [0.60, 0.57, 0.70, 0.60],  # Red-brown paver sidewalk edge along west side
        'parked_car_dark':         [0.345, 0.565, 0.415, 0.59],  # Dark parked crossover/hatchback lower body (plate blurred above)
        'garden_wall_left_beige':  [0.10, 0.48, 0.24, 0.55],  # East-side beige plastered garden wall
    },
    'night-2026-11-30-1.jpg': {
        'elec_cabinet_grey':       [0.285, 0.46, 0.335, 0.54],# Light-grey utility/electrical cabinet on sidewalk
        'garden_wall_east_beige':  [0.35, 0.42, 0.45, 0.50],  # East-side plastered garden wall
        'house_light_plaster':     [0.70, 0.45, 0.73, 0.51],  # Light plaster wall right of recessed door
        'hanging_foliage_lit':     [0.45, 0.35, 0.49, 0.43],  # Bright green hanging foliage under street lamp
    },
}

# Measured counts & qualitative architectural observations directly from photos + catalog-001-122
COUNTS_AND_LAYOUT = {
    'chess_club_w543568895': {
        'source': 'night-2026-11-30-4.jpg (direct pixels) + catalog-001-122 photos 001/002/003/045/046/061/063',
        'floors': {'value': 1, 'prov': 'נמדד/נצפה (001/002/003/061/063/night-4)'},
        'plinth_height_m': {'value': 0.95, 'range': [0.85, 1.10], 'prov': 'נגזר מספירת 6–7 מדרגות (night-4, 001): ~6.5 × 0.15 מ׳'},
        'front_windows_count': {'value': 6, 'side_visible_in_night4': 3, 'catalog_061_side': 7, 'catalog_063_front': 6, 'prov': 'נספר (061/063/night-4)'},
        'window_bars': {'vertical': 4, 'horizontal': 1, 'color': 'white', 'prov': 'נצפה (night-4, 002)'},
        'railing': {'style': 'white vertical metal pickets with top/bottom rails and plinth side-brackets', 'height_m': 1.0, 'bar_spacing_m': 0.12, 'prov': 'נצפה (night-4, 001/063)'},
        'stairs': {'steps': 6, 'wing_wall_left': True, 'canopy_above': True, 'canopy_style': 'dark pitched metal/wood awning', 'prov': 'נספר/נצפה (night-4)'},
        'curb_along_plinth': {'color': 'yellow', 'prov': 'נצפה (night-4, 045)'},
        'dumpster_beside_stairs': {'type': '1100L 4-wheel green municipal dumpster with dark sloped lid', 'count': 1, 'prov': 'נצפה (night-4)'},
        'roof_sign': {'text': 'מועדון שחמט אשדוד', 'logos': 3, 'prov': 'נצפה (001/002/062/063)'},
        'wall_emblem': {'type': 'blue anchor / Ashdod emblem near entrance', 'prov': 'נצפה (003/063)'},
    },
    'geulim_school_boundary_w101969909': {
        'source': 'night-2026-11-30-4.jpg + catalog 003',
        'fence_type': 'blue-teal vertical-bar metal fence & double gate (~2.0m)',
        'flags': {'count': 2, 'type': 'Israeli flags on poles behind gate', 'prov': 'נספר (night-4, 003)'},
        'pedestrian_barrier': {'count': 1, 'color': 'red-brown tubular rail in front of gate', 'prov': 'נצפה (night-4)'},
        'school_floors': {'value': 2, 'facade': 'beige-grey concrete', 'prov': 'נצפה (night-4) + OSM w101969909'},
    },
    'haerez_street_facades_and_furniture': {
        'source': 'night-2026-11-30-1/2/3.jpg + catalog 004/055/057/058/062/064/065',
        'balconies_per_floor_tower': {'value': 1.0, 'note': '1 recessed balcony per bay on visible 6 upper floors of background tower (night-2)', 'prov': 'נספר (night-2)'},
        'ac_units_per_floor_villa_walkup': {'value': 0.5, 'note': '1 external white condenser clearly mounted on 2nd floor of gabled house (night-2); multiple on club side (061)', 'prov': 'נספר (night-2, 061)'},
        'garden_wall_height_m': {'wall': 1.35, 'dark_slat_top': 0.55, 'total': 1.90, 'prov': 'נגזר מקנה מידה של פחים/שער (night-2)'},
        'garage_gate_modern_villa': {'width_m': 4.0, 'height_m': 2.2, 'style': 'black/anthracite slatted wide gate with light concrete frame + warm corner sconce', 'prov': 'נצפה (night-3, 064)'},
        'bins_along_haerez': {'types': ['1100L green 4-wheel dumpster', '240L green 2-wheel bin'], 'observed_count_night2_and_4': 3, 'prov': 'נספר (night-2, night-4)'},
        'electric_cabinet': {'count': 1, 'color': 'light grey-beige', 'location': 'east sidewalk garden wall (night-1)', 'prov': 'נצפה (night-1)'},
        'pergola_cool_led': {'count': 1, 'color_temp': 'cool white ~6000K', 'location': 'yard opposite Chess Club (night-2)', 'prov': 'נצפה (night-2)'},
        'parked_car_distribution': {
            'source': 'night-2026-11-30-3.jpg (1 dark crossover) + catalog 001/003/055/061/063 (11 parked cars)',
            'types': {'hatch': 0.35, 'suv_crossover': 0.35, 'sedan': 0.20, 'mini': 0.10},
            'colors': {'white': 0.42, 'silver_grey': 0.30, 'dark_charcoal_black': 0.22, 'dark_blue': 0.06},
            'prov': 'נגזר מתצפיות (night-3 + קטלוג 001–063; התפלגות חלקית משוערת)',
        },
        'trees_observed': {
            'species': ['Ficus microcarpa (FMIC)', 'Olea europaea (OLEA)', 'Washingtonia/Phoenix palm (WASH/PHOE)', 'Eucalyptus (EUCA)'],
            'source': 'night-2 (2 broadleaf + 1 fan palm), night-1 (hanging vine/broadleaf), catalog 001/061/062/064/065',
            'prov': 'נצפה/משוער למין',
        },
    },
    'chess_table_and_plaza_at_164771_634185': {
        'source': '93-chess-station.js (ITM 166280.1, 634943.7 = sample 164772.3, 634185.9)',
        'status': 'משוער (estimated) — שולחן השחמט החיצוני והרחבה המרוצפת סביבו אינם מצולמים ישירות בתמונות 1–4; החומרים מותאמים לגווני האספלט/הריצוף/הבטון המדודים מהתמונות',
        'prov': 'משוער',
    },
}


def srgb_to_linear(c):
    c = np.clip(c / 255.0, 0.0, 1.0)
    return np.where(c <= 0.04045, c / 12.92, ((c + 0.055) / 1.055) ** 2.4)


def linear_to_srgb(c):
    c = np.clip(c, 0.0, 1.0)
    out = np.where(c <= 0.0031308, c * 12.92, 1.055 * (c ** (1.0 / 2.4)) - 0.055)
    return np.clip(np.round(out * 255.0), 0, 255).astype(int)


def linear_rgb_to_lab(rgb):
    r, g, b = float(rgb[0]), float(rgb[1]), float(rgb[2])
    X = 0.4124564 * r + 0.3575761 * g + 0.1804375 * b
    Y = 0.2126729 * r + 0.7151522 * g + 0.0721750 * b
    Z = 0.0193339 * r + 0.1191920 * g + 0.9503041 * b
    def f(t):
        return t ** (1.0 / 3.0) if t > 216.0 / 24389.0 else (24389.0 / 27.0 * t + 16.0) / 116.0
    fx, fy, fz = f(X / 0.95047), f(Y / 1.0), f(Z / 1.08883)
    L = 116.0 * fy - 16.0
    a = 500.0 * (fx - fy)
    b_ = 200.0 * (fy - fz)
    return [round(L, 2), round(a, 2), round(b_, 2)], round(Y, 4)


def measure_roi(arr, box, bright_pct=None):
    h, w, _ = arr.shape
    x0, y0, x1, y1 = [int(round(box[0] * w)), int(round(box[1] * h)), int(round(box[2] * w)), int(round(box[3] * h))]
    patch = arr[y0:y1, x0:x1].reshape(-1, 3).astype(np.float32)
    # Exclude clipped white glare pixels
    ok = patch.max(axis=1) < 250
    if ok.sum() > 20:
        patch = patch[ok]
    if bright_pct is not None and len(patch) > 40:
        # For thin white railing bars over darker wall, select top bright quantile
        lum = 0.2126 * patch[:, 0] + 0.7152 * patch[:, 1] + 0.0722 * patch[:, 2]
        thr = np.percentile(lum, bright_pct)
        sub = patch[lum >= thr]
        if len(sub) > 15:
            patch = sub
    med_srgb = np.median(patch, axis=0)
    mean_srgb = np.mean(patch, axis=0)
    lin = srgb_to_linear(med_srgb)
    lab, Y = linear_rgb_to_lab(lin)
    hex_c = '#{:02X}{:02X}{:02X}'.format(*[int(round(v)) for v in med_srgb])
    # Also compute chromaticity-normalized albedo estimate (removing warm lamp tint estimate for daytime reference)
    return {
        'box_norm': box,
        'n_px': int(len(patch)),
        'median_srgb': [int(round(v)) for v in med_srgb],
        'mean_srgb': [round(float(v), 1) for v in mean_srgb],
        'hex': hex_c,
        'linear_rgb': [round(float(v), 4) for v in lin],
        'lab': lab,
        'Y': Y,
    }


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument('--debug-dir', default='')
    args = ap.parse_args()

    out = {
        'schema': 'haerez-look-measured-v1',
        'photos_dir': 'twin/data/photos',
        'note': 'Measured directly from Ariel REDMI Note 14 night photos (30.11.2026 23:26-23:27); watermark (y>=0.90) & clipped glare excluded. Daylight albedos derived from these + catalog-001-122 are marked derived/estimated.',
        'photos': {},
        'surfaces': {},
        'counts_and_layout': COUNTS_AND_LAYOUT,
    }

    for fn, rois in ROIS.items():
        path = os.path.join(PHOTOS_DIR, fn)
        im = Image.open(path).convert('RGB')
        arr = np.asarray(im)
        h, w, _ = arr.shape
        # Whole-scene (excluding bottom 10% watermark) Lab + brightness
        scene = arr[:int(h * 0.90), :, :].reshape(-1, 3).astype(np.float32)
        scene_med = np.median(scene, axis=0)
        scene_mean = np.mean(scene, axis=0)
        scene_lab, scene_Y = linear_rgb_to_lab(srgb_to_linear(scene_med))
        out['photos'][fn] = {
            'size': [w, h],
            'scene_median_srgb': [int(round(v)) for v in scene_med],
            'scene_mean_srgb': [round(float(v), 1) for v in scene_mean],
            'scene_median_lab': scene_lab,
            'scene_Y': scene_Y,
        }
        dbg = im.copy() if args.debug_dir else None
        draw = ImageDraw.Draw(dbg) if dbg is not None else None
        for name, box in rois.items():
            bp = 82 if name in ('club_railing_white', 'gabled_house_ac_unit') else None
            m = measure_roi(arr, box, bright_pct=bp)
            m['photo'] = fn
            m['prov'] = 'נמדד מפיקסלים בצילום לילה (כולל תאורה ואיזון לבן אוטומטי)'
            out['surfaces'][name] = m
            if draw is not None:
                x0, y0, x1, y1 = int(box[0]*w), int(box[1]*h), int(box[2]*w), int(box[3]*h)
                draw.rectangle([x0, y0, x1, y1], outline=(0, 255, 180), width=4)
                draw.text((x0 + 4, max(0, y0 - 22)), f"{name} {m['hex']}", fill=(255, 255, 0))
        if dbg is not None:
            os.makedirs(args.debug_dir, exist_ok=True)
            dbg.resize((1106, 830)).save(os.path.join(args.debug_dir, 'roi_' + fn), quality=82)

    # Derive white-balanced daylight albedo estimates relative to known white references in the photos
    # Photo 4 illuminant reference: club_railing_white (matte painted white metal, target albedo ~0.88)
    # Photos 1-3 illuminant reference: warm LED streetlamp measured in night-2026-11-30.json (~[1.0, 0.88, 0.70])
    ref4 = np.array(out['surfaces']['club_railing_white']['linear_rgb'], dtype=np.float32)
    ref4_norm = ref4 / max(float(ref4.max()), 1e-4)
    ref_lamp = np.array([1.0, 0.88, 0.70], dtype=np.float32)
    for k, m in out['surfaces'].items():
        if k in ('night_sky_over_club', 'pergola_cool_led'):
            continue
        ill = ref4_norm if m['photo'] == 'night-2026-11-30-4.jpg' else ref_lamp
        lin = np.array(m['linear_rgb'], dtype=np.float32)
        # Chromaticity-balanced relative reflectance scaled to photo-4 white railing (Y_ref=0.27 -> albedo 0.86)
        gain = 0.86 / max(float(out['surfaces']['club_railing_white']['Y']), 0.05) if m['photo'] == 'night-2026-11-30-4.jpg' else 3.2
        alb = np.clip((lin / np.maximum(ill, 0.25)) * gain, 0.02, 0.94)
        srgb_est = linear_to_srgb(alb)
        lab_est, Y_est = linear_rgb_to_lab(alb)
        m['daylight_albedo_est'] = {
            'hex': '#{:02X}{:02X}{:02X}'.format(*[int(x) for x in srgb_est]),
            'linear_rgb': [round(float(x), 4) for x in alb],
            'lab': lab_est,
            'Y': Y_est,
            'prov': 'נגזר (נרמול תאורה מול מעקה לבן/פנס רחוב – משוער ליום)',
        }

    out_path = os.path.join(HERE, 'measured_params.json')
    with open(out_path, 'w', encoding='utf-8') as f:
        json.dump(out, f, ensure_ascii=False, indent=1)
    print(f'Wrote {out_path} ({len(out["surfaces"])} surfaces across {len(out["photos"])} photos)')
    for k, v in out['surfaces'].items():
        print(f'  {k:26s} {v["hex"]} Lab={v["lab"]} Y={v["Y"]:.4f} ({v["photo"]})')


if __name__ == '__main__':
    main()
