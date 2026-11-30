# Closes H3 / M7: Explicit math.isfinite() check in build_city.py:68 instead of `val || nodata` swallowing NaN
import math

def parse_elevation_cell(raw_value, nodata=-9999.0):
    if raw_value is None:
        return None
    val = float(raw_value)
    if not math.isfinite(val) or val == nodata or val < -450.0 or val > 9000.0:
        return None
    return round(val, 2)
