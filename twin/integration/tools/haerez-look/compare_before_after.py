#!/usr/bin/env python3
"""Compare BEFORE vs AFTER renders of Ha'Erez + Chess Club against Ariel's photos (CIE ΔE & brightness).

Usage:
  python -I -X utf8 twin/integration/tools/haerez-look/compare_before_after.py

Reads:
  twin/data/photos/night-2026-11-30-{2,3,4}.jpg
  twin/integration/tools/haerez-look/measured_params.json
  twin/integration/tools/haerez-look/shots/before/{*.png, meta.json}
  twin/integration/tools/haerez-look/shots/after/{*.png, meta.json}
Writes:
  twin/integration/tools/haerez-look/compare/*.jpg  (side-by-side comparison images)
  twin/integration/tools/haerez-look/compare_results.json
"""
import json
import math
import os
import numpy as np
from PIL import Image, ImageDraw

HERE = os.path.dirname(os.path.abspath(__file__))
TWIN = os.path.abspath(os.path.join(HERE, '..', '..', '..'))
PHOTOS_DIR = os.path.join(TWIN, 'data', 'photos')
BEFORE_DIR = os.path.join(HERE, 'shots', 'before')
AFTER_DIR = os.path.join(HERE, 'shots', 'after')
OUT_DIR = os.path.join(HERE, 'compare')

# Outdoor window crop of each night photo (excluding car hood/dashboard/roof/watermark)
PHOTO_OUTDOOR_CROP = {
    'night-2026-11-30-4.jpg': [0.18, 0.22, 0.98, 0.76],
    'night-2026-11-30-2.jpg': [0.02, 0.14, 0.84, 0.78],
    'night-2026-11-30-3.jpg': [0.06, 0.16, 0.84, 0.60],
}

# Render crop (excluding top HUD pill bar y<0.09)
RENDER_CROP = [0.02, 0.10, 0.98, 0.96]


def srgb_to_linear(arr):
    c = np.clip(arr.astype(np.float32) / 255.0, 0.0, 1.0)
    return np.where(c <= 0.04045, c / 12.92, ((c + 0.055) / 1.055) ** 2.4)


def linear_to_lab_array(lin):
    r, g, b = lin[..., 0], lin[..., 1], lin[..., 2]
    X = 0.4124564 * r + 0.3575761 * g + 0.1804375 * b
    Y = 0.2126729 * r + 0.7151522 * g + 0.0721750 * b
    Z = 0.0193339 * r + 0.1191920 * g + 0.9503041 * b
    eps = 216.0 / 24389.0
    def f(t):
        return np.where(t > eps, np.cbrt(np.maximum(t, 0.0)), (24389.0 / 27.0 * t + 16.0) / 116.0)
    fx, fy, fz = f(X / 0.95047), f(Y), f(Z / 1.08883)
    L = 116.0 * fy - 16.0
    a = 500.0 * (fx - fy)
    b_ = 200.0 * (fy - fz)
    return np.stack([L, a, b_], axis=-1), Y


def crop_norm(im, box):
    w, h = im.size
    return im.crop((int(box[0]*w), int(box[1]*h), int(box[2]*w), int(box[3]*h)))


def image_stats(im, box, size=(320, 240)):
    sub = crop_norm(im.convert('RGB'), box).resize(size, Image.Resampling.BILINEAR)
    arr = np.asarray(sub)
    lin = srgb_to_linear(arr)
    lab, Y = linear_to_lab_array(lin)
    med_lab = [float(np.median(lab[..., i])) for i in range(3)]
    mean_lab = [float(np.mean(lab[..., i])) for i in range(3)]
    # 3x3 coarse spatial grid of L* and (a*,b*)
    gh, gw = size[1] // 3, size[0] // 3
    grid_L = np.array([[lab[r*gh:(r+1)*gh, c*gw:(c+1)*gw, 0].mean() for c in range(3)] for r in range(3)])
    # Distribution quantiles of L* (Wasserstein-1 approximation)
    L_sorted = np.sort(lab[..., 0].ravel())
    # Bright glare / over-lit night window fraction (L* > 70)
    hi_frac = float((lab[..., 0] > 70.0).mean())
    return {
        'med_lab': [round(x, 2) for x in med_lab],
        'mean_lab': [round(x, 2) for x in mean_lab],
        'mean_Y': round(float(Y.mean()), 4),
        'med_Y': round(float(np.median(Y)), 4),
        'hi_frac': round(hi_frac, 4),
        '_grid_L': grid_L,
        '_L_sorted': L_sorted,
    }


def delta_e(lab1, lab2):
    return round(math.sqrt(sum((a - b) ** 2 for a, b in zip(lab1, lab2))), 2)


def delta_e_ab(lab1, lab2):
    return round(math.sqrt((lab1[1] - lab2[1]) ** 2 + (lab1[2] - lab2[2]) ** 2), 2)


def compare_pair(photo_im, render_im, photo_crop):
    ps = image_stats(photo_im, photo_crop)
    rs = image_stats(render_im, RENDER_CROP)
    de_med = delta_e(ps['med_lab'], rs['med_lab'])
    de_mean = delta_e(ps['mean_lab'], rs['mean_lab'])
    de_chroma = delta_e_ab(ps['mean_lab'], rs['mean_lab'])
    dL_w1 = round(float(np.abs(ps['_L_sorted'] - rs['_L_sorted']).mean()), 2)
    d_grid_L = round(float(np.abs(ps['_grid_L'] - rs['_grid_L']).mean()), 2)
    dY = round(abs(ps['mean_Y'] - rs['mean_Y']), 4)
    d_hi = round(abs(ps['hi_frac'] - rs['hi_frac']), 4)
    return {
        'deltaE_median': de_med,
        'deltaE_mean': de_mean,
        'deltaE_chroma': de_chroma,
        'L_wasserstein': dL_w1,
        'grid_L_diff': d_grid_L,
        'brightness_dY': dY,
        'bright_frac_diff': d_hi,
        'photo': {k: v for k, v in ps.items() if not k.startswith('_')},
        'render': {k: v for k, v in rs.items() if not k.startswith('_')},
    }


def make_strip(panels, labels, out_path, tile_size=(384, 288)):
    tw, th = tile_size
    pad = 28
    canvas = Image.new('RGB', (tw * len(panels), th + pad), (18, 22, 28))
    draw = ImageDraw.Draw(canvas)
    for idx, (im, lbl) in enumerate(zip(panels, labels)):
        im_r = im.convert('RGB').resize((tw, th), Image.Resampling.LANCZOS)
        canvas.paste(im_r, (idx * tw, pad))
        draw.text((idx * tw + 8, 6), lbl, fill=(242, 220, 140))
    canvas.save(out_path, quality=86)


def main():
    os.makedirs(OUT_DIR, exist_ok=True)
    b_meta = json.load(open(os.path.join(BEFORE_DIR, 'meta.json'), encoding='utf-8'))
    a_meta = json.load(open(os.path.join(AFTER_DIR, 'meta.json'), encoding='utf-8'))

    results = {'night_photo_pairs': {}, 'day_views': {}, 'budget': {}}

    for vid in ('photo4_club_school_night', 'photo2_opposite_night', 'photo3_haerez_villa_night'):
        pfn = a_meta['views'][vid]['photo']
        pim = Image.open(os.path.join(PHOTOS_DIR, pfn))
        bim = Image.open(os.path.join(BEFORE_DIR, vid + '.png'))
        aim = Image.open(os.path.join(AFTER_DIR, vid + '.png'))
        crop = PHOTO_OUTDOOR_CROP[pfn]
        cb = compare_pair(pim, bim, crop)
        ca = compare_pair(pim, aim, crop)
        results['night_photo_pairs'][vid] = {
            'photo_file': pfn,
            'before': cb,
            'after': ca,
            'deltaE_mean_change': round(ca['deltaE_mean'] - cb['deltaE_mean'], 2),
            'deltaE_chroma_change': round(ca['deltaE_chroma'] - cb['deltaE_chroma'], 2),
            'L_wasserstein_change': round(ca['L_wasserstein'] - cb['L_wasserstein'], 2),
            'brightness_dY_change': round(ca['brightness_dY'] - cb['brightness_dY'], 4),
        }
        make_strip(
            [crop_norm(pim, crop), bim, aim],
            [f'Photo: {pfn}', f'Before (dE={cb["deltaE_mean"]}, dY={cb["brightness_dY"]})', f'After (dE={ca["deltaE_mean"]}, dY={ca["brightness_dY"]})'],
            os.path.join(OUT_DIR, f'{vid}_compare.jpg'),
        )

    for vid in ('chess_table_day', 'haerez_street_day', 'haerez_overview_day'):
        bim = Image.open(os.path.join(BEFORE_DIR, vid + '.png'))
        aim = Image.open(os.path.join(AFTER_DIR, vid + '.png'))
        bs = image_stats(bim, RENDER_CROP)
        as_ = image_stats(aim, RENDER_CROP)
        results['day_views'][vid] = {
            'before': {k: v for k, v in bs.items() if not k.startswith('_')},
            'after': {k: v for k, v in as_.items() if not k.startswith('_')},
            'before_vs_after_dE': delta_e(bs['mean_lab'], as_['mean_lab']),
        }
        make_strip(
            [bim, aim],
            [f'Before: {vid}', f'After: {vid}'],
            os.path.join(OUT_DIR, f'{vid}_compare.jpg'),
            tile_size=(480, 360),
        )

    for vid in a_meta['views']:
        bv, av = b_meta['views'][vid], a_meta['views'][vid]
        results['budget'][vid] = {
            'calls_before': bv['calls'], 'calls_after': av['calls'], 'calls_delta': av['calls'] - bv['calls'],
            'tris_before': bv['tris'], 'tris_after': av['tris'], 'tris_delta': av['tris'] - bv['tris'],
            'faults_after': av['faults'],
        }

    out_json = os.path.join(HERE, 'compare_results.json')
    with open(out_json, 'w', encoding='utf-8') as f:
        json.dump(results, f, ensure_ascii=False, indent=2)

    print('=== NIGHT PHOTO COMPARISON (Before -> After) ===')
    for vid, r in results['night_photo_pairs'].items():
        b, a = r['before'], r['after']
        print(f"  {vid}: dE_mean {b['deltaE_mean']}->{a['deltaE_mean']} | dE_chroma {b['deltaE_chroma']}->{a['deltaE_chroma']} | L_W1 {b['L_wasserstein']}->{a['L_wasserstein']} | dY {b['brightness_dY']}->{a['brightness_dY']} | hi {b['bright_frac_diff']}->{a['bright_frac_diff']}")
    print('=== BUDGET DELTA ===')
    for vid, b in results['budget'].items():
        print(f"  {vid}: calls {b['calls_before']}->{b['calls_after']} ({b['calls_delta']:+d}) | tris {b['tris_before']}->{b['tris_after']} ({b['tris_delta']:+d}) | faults={b['faults_after']}")


if __name__ == '__main__':
    main()
