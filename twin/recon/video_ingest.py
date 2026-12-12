"""Q13: Overlapping short-video-clip (1–3 s) ingest, sharp-keyframe selection, and >=90% registration gate.

Supports two real scanner/field workflows:
  1. Overlapping 1–3 s video files (.mp4, .webm, .mov, .mkv, .avi) decoded via PyAV (`av`) or `ffmpeg`.
  2. Scanner JPEG frame sessions exported with `meta.videoClip` / `meta.burst` metadata.

Core algorithms (numpy + Pillow only, cross-platform Windows & Linux):
  - Per-slot sharpest-frame selection via 4-neighbor Laplacian variance (rejects motion blur).
  - Static-duplicate pruning via luma MAD (preserves first/last bridge anchors per clip).
  - Inter-clip visual overlap verification via translation-tolerant ZNCC (flags gaps before SfM).
  - Q13 registration gate: `sfm_registered / images_used >= 0.90`.
"""
from __future__ import annotations

import glob
import json
import math
import os
import shutil
import subprocess
import tempfile
from typing import Any, Dict, List, Optional, Sequence, Tuple

import numpy as np
from PIL import Image, ImageFilter, ImageOps

VIDEO_EXTS = ("mp4", "webm", "mov", "mkv", "avi", "m4v")
IMAGE_EXTS = ("jpg", "jpeg", "png", "heic", "heif", "webp")

DEFAULTS = {
    "target_fps": 4.0,
    "min_clip_sec": 0.5,
    "max_clip_sec": 4.0,  # target 1-3 s, allow slight timing margin
    "sample_w": 64,
    "sample_h": 48,
    "overlap_w": 32,
    "overlap_h": 24,
    "max_shift_px": 4,
    "min_sharpness": 18.0,
    "min_motion_mad": 2.2,
    "min_inter_clip_overlap": 0.45,
    "min_registration_ratio": 0.90,
    "max_side": 1600,
    "max_images": 80,
}


def to_gray_array(img: Image.Image, size: Tuple[int, int]) -> np.ndarray:
    """Resize PIL image to `size=(w, h)` and return float32 grayscale array [0..255]."""
    g = img.convert("L").resize(size, Image.Resampling.BILINEAR)
    return np.asarray(g, dtype=np.float32)


def laplacian_sharpness(gray: np.ndarray) -> float:
    """4-neighbor Laplacian variance Var(4*c - l - r - u - d). Higher = sharper."""
    if gray.ndim != 2 or gray.shape[0] < 3 or gray.shape[1] < 3:
        return 0.0
    lap = (
        4.0 * gray[1:-1, 1:-1]
        - gray[1:-1, :-2]
        - gray[1:-1, 2:]
        - gray[:-2, 1:-1]
        - gray[2:, 1:-1]
    )
    return round(float(np.var(lap)), 3)


def frame_mad(a: np.ndarray, b: np.ndarray) -> float:
    """Mean absolute luminance difference [0..255] between two same-shape gray arrays."""
    if a.shape != b.shape or a.size == 0:
        return 255.0
    return round(float(np.mean(np.abs(a - b))), 3)


def compute_overlap_score(
    prev_gray: np.ndarray,
    cur_gray: np.ndarray,
    max_shift: int = 4,
) -> Dict[str, Any]:
    """Translation-tolerant normalized cross-correlation (ZNCC) mapped to [0, 1]."""
    if prev_gray.shape != cur_gray.shape or prev_gray.ndim != 2:
        return {"score": 0.0, "overlap_pct": 0, "dx": 0, "dy": 0, "shift_frac": 1.0, "zncc": 0.0}
    h, w = prev_gray.shape
    ms = max(0, int(max_shift))
    best_score = -1.0
    best_zncc = -1.0
    best_dx = 0
    best_dy = 0
    for dy in range(-ms, ms + 1):
        y0 = max(0, -dy)
        y1 = min(h, h - dy)
        for dx in range(-ms, ms + 1):
            x0 = max(0, -dx)
            x1 = min(w, w - dx)
            if (y1 - y0) * (x1 - x0) < 16:
                continue
            a = prev_gray[y0:y1, x0:x1]
            b = cur_gray[y0 + dy : y1 + dy, x0 + dx : x1 + dx]
            ma = float(np.mean(a))
            mb = float(np.mean(b))
            da = a - ma
            db = b - mb
            denom = math.sqrt(float(np.sum(da * da) * np.sum(db * db)))
            if denom > 1e-6:
                zncc = float(np.sum(da * db)) / denom
            else:
                zncc = 1.0 if abs(ma - mb) < 4.0 else 0.0
            shift_frac = math.hypot(dx, dy) / max(w, h)
            score = max(0.0, zncc) * (1.0 - 0.35 * shift_frac)
            if score > best_score:
                best_score = score
                best_zncc = zncc
                best_dx = dx
                best_dy = dy
    clamped = max(0.0, min(1.0, best_score))
    sf = round(math.hypot(best_dx, best_dy) / max(w, h), 3)
    return {
        "score": round(clamped, 3),
        "overlap_pct": int(round(clamped * 100)),
        "dx": int(best_dx),
        "dy": int(best_dy),
        "shift_frac": sf,
        "zncc": round(max(-1.0, min(1.0, best_zncc)), 3),
    }


def decode_video_clip(video_path: str, max_side: int = 1600) -> Tuple[List[Image.Image], Dict[str, Any]]:
    """Decode all RGB frames from a short video clip using PyAV (`av`) or `ffmpeg`."""
    try:
        import av  # type: ignore

        frames: List[Image.Image] = []
        with av.open(video_path) as container:
            stream = next((s for s in container.streams if s.type == "video"), None)
            if stream is None:
                raise ValueError(f"No video stream in {video_path}")
            fps = float(stream.average_rate) if stream.average_rate else 30.0
            for frame in container.decode(stream):
                im = frame.to_image().convert("RGB")
                if max_side and max(im.width, im.height) > max_side:
                    im.thumbnail((max_side, max_side), Image.Resampling.LANCZOS)
                frames.append(im)
        dur = len(frames) / fps if fps > 0 else 0.0
        w, h = (frames[0].width, frames[0].height) if frames else (0, 0)
        return frames, {
            "path": os.path.basename(video_path),
            "backend": "pyav",
            "fps": round(fps, 3),
            "total_frames": len(frames),
            "duration_s": round(dur, 3),
            "width": w,
            "height": h,
        }
    except ImportError:
        pass

    ffmpeg = shutil.which("ffmpeg")
    if not ffmpeg:
        raise RuntimeError("Neither PyAV (`av`) nor `ffmpeg` is available to decode video clips")

    with tempfile.TemporaryDirectory(prefix="esh27_vid_") as td:
        pat = os.path.join(td, "raw_%05d.jpg")
        cmd = [ffmpeg, "-hide_banner", "-loglevel", "error", "-i", video_path, "-q:v", "2", pat]
        proc = subprocess.run(cmd, capture_output=True, text=True)
        if proc.returncode != 0:
            raise RuntimeError(f"ffmpeg decode failed ({proc.returncode}): {proc.stderr[:200]}")
        paths = sorted(glob.glob(os.path.join(td, "raw_*.jpg")))
        frames = []
        for p in paths:
            im = Image.open(p).convert("RGB")
            if max_side and max(im.width, im.height) > max_side:
                im.thumbnail((max_side, max_side), Image.Resampling.LANCZOS)
            frames.append(im.copy())
            im.close()
        fps = 30.0
        ffprobe = shutil.which("ffprobe")
        if ffprobe:
            pr = subprocess.run(
                [ffprobe, "-v", "error", "-select_streams", "v:0", "-show_entries", "stream=avg_frame_rate", "-of", "default=nw=1:nk=1", video_path],
                capture_output=True,
                text=True,
            )
            txt = pr.stdout.strip()
            if "/" in txt:
                num, den = txt.split("/", 1)
                if float(den) > 0:
                    fps = float(num) / float(den)
            elif txt:
                try:
                    fps = float(txt)
                except ValueError:
                    pass
        dur = len(frames) / fps if fps > 0 else 0.0
        w, h = (frames[0].width, frames[0].height) if frames else (0, 0)
        return frames, {
            "path": os.path.basename(video_path),
            "backend": "ffmpeg",
            "fps": round(fps, 3),
            "total_frames": len(frames),
            "duration_s": round(dur, 3),
            "width": w,
            "height": h,
        }


def select_clip_keyframes(
    frames: Sequence[Image.Image],
    fps: float = 30.0,
    target_fps: float = DEFAULTS["target_fps"],
    min_sharpness: float = DEFAULTS["min_sharpness"],
    min_motion_mad: float = DEFAULTS["min_motion_mad"],
    sample_size: Tuple[int, int] = (DEFAULTS["sample_w"], DEFAULTS["sample_h"]),
    overlap_size: Tuple[int, int] = (DEFAULTS["overlap_w"], DEFAULTS["overlap_h"]),
) -> Dict[str, Any]:
    """Select sharp, non-redundant keyframes from a single 1–3 s clip, preserving bridge anchors."""
    n = len(frames)
    if n == 0:
        return {"kept": [], "stats": {"total_in": 0, "kept": 0, "dropped_blur": 0, "dropped_static": 0}}

    dur_s = n / max(1.0, float(fps))
    n_slots = max(2, min(n, int(round(dur_s * target_fps)))) if n >= 2 else 1

    grays = [to_gray_array(im, sample_size) for im in frames]
    sharps = [laplacian_sharpness(g) for g in grays]
    med_sharp = float(np.median(sharps)) if sharps else 0.0
    eff_min_sharp = max(float(min_sharpness), 0.35 * med_sharp) if med_sharp >= min_sharpness else float(min_sharpness)

    # Partition into contiguous slots and pick the sharpest candidate per slot
    slot_picks: List[Dict[str, Any]] = []
    for s in range(n_slots):
        i0 = int(math.floor(s * n / n_slots))
        i1 = int(math.floor((s + 1) * n / n_slots))
        if i1 <= i0:
            i1 = min(n, i0 + 1)
        best_idx = max(range(i0, i1), key=lambda idx: sharps[idx])
        slot_picks.append(
            {
                "slot": s,
                "src_idx": best_idx,
                "sharpness": sharps[best_idx],
                "gray": grays[best_idx],
                "is_anchor": "start" if s == 0 else ("end" if s == n_slots - 1 else None),
            }
        )

    kept: List[Dict[str, Any]] = []
    dropped_blur = 0
    dropped_static = 0
    prev_gray: Optional[np.ndarray] = None

    for p in slot_picks:
        is_anchor = p["is_anchor"] is not None
        blurry = p["sharpness"] < eff_min_sharp
        mad = frame_mad(prev_gray, p["gray"]) if prev_gray is not None else 255.0

        if not is_anchor and blurry:
            dropped_blur += 1
            continue
        if not is_anchor and prev_gray is not None and mad < min_motion_mad:
            dropped_static += 1
            continue

        prev_gray = p["gray"]
        idx = p["src_idx"]
        kept.append(
            {
                "src_idx": idx,
                "slot": p["slot"],
                "image": frames[idx],
                "sharpness": p["sharpness"],
                "blur_warning": blurry,
                "mad_from_prev": mad,
                "is_anchor": p["is_anchor"],
                "overlap_gray": to_gray_array(frames[idx], overlap_size),
            }
        )

    return {
        "kept": kept,
        "stats": {
            "total_in": n,
            "duration_s": round(dur_s, 3),
            "slots": n_slots,
            "kept": len(kept),
            "sharp_kept": sum(1 for k in kept if not k["blur_warning"]),
            "dropped_blur": dropped_blur,
            "dropped_static": dropped_static,
            "median_sharpness": round(med_sharp, 2),
            "eff_min_sharpness": round(eff_min_sharp, 2),
        },
    }


def ingest_video_session(
    video_paths: Sequence[str],
    out_dir: str,
    target_fps: float = DEFAULTS["target_fps"],
    max_side: int = DEFAULTS["max_side"],
    max_images: int = DEFAULTS["max_images"],
    min_sharpness: float = DEFAULTS["min_sharpness"],
    min_motion_mad: float = DEFAULTS["min_motion_mad"],
    min_overlap: float = DEFAULTS["min_inter_clip_overlap"],
) -> Dict[str, Any]:
    """Ingest overlapping 1–3 s video clips into sequential JPEGs + manifest ready for SfM."""
    img_dir = os.path.join(out_dir, "images")
    os.makedirs(img_dir, exist_ok=True)

    clip_records: List[Dict[str, Any]] = []
    all_items: List[Dict[str, Any]] = []
    prev_end_gray: Optional[np.ndarray] = None
    prev_clip_id: Optional[str] = None
    disconnected_clips: List[Dict[str, Any]] = []

    for ci, vp in enumerate(sorted(video_paths)):
        frames, vmeta = decode_video_clip(vp, max_side=max_side)
        sel = select_clip_keyframes(
            frames,
            fps=vmeta["fps"],
            target_fps=target_fps,
            min_sharpness=min_sharpness,
            min_motion_mad=min_motion_mad,
        )
        kept = sel["kept"]
        clip_id = f"clip_{ci + 1:03d}"
        overlap_prev = None
        if prev_end_gray is not None and kept:
            overlap_prev = compute_overlap_score(
                prev_end_gray,
                kept[0]["overlap_gray"],
                max_shift=DEFAULTS["max_shift_px"],
            )
            overlap_prev["from_clip"] = prev_clip_id
            if overlap_prev["score"] < min_overlap:
                disconnected_clips.append(
                    {"from_clip": prev_clip_id, "to_clip": clip_id, "score": overlap_prev["score"]}
                )
        if kept:
            prev_end_gray = kept[-1]["overlap_gray"]
            prev_clip_id = clip_id

        for fi, item in enumerate(kept):
            all_items.append(
                {
                    "clip_id": clip_id,
                    "clip_index": ci,
                    "frame_in_clip": fi,
                    "is_anchor": item["is_anchor"],
                    "sharpness": item["sharpness"],
                    "blur_warning": item["blur_warning"],
                    "mad_from_prev": item["mad_from_prev"],
                    "image": item["image"],
                }
            )
        clip_records.append(
            {
                "clip_id": clip_id,
                "file": os.path.basename(vp),
                "video": vmeta,
                "selection": sel["stats"],
                "overlap_prev": overlap_prev,
            }
        )

    # Cap total frames while ALWAYS retaining inter-clip bridge anchors
    sampled_down = False
    if max_images and len(all_items) > max_images:
        sampled_down = True
        anchor_idxs = [i for i, x in enumerate(all_items) if x["is_anchor"] is not None]
        non_anchors = [i for i, x in enumerate(all_items) if x["is_anchor"] is None]
        budget_non = max(0, max_images - len(anchor_idxs))
        if budget_non > 0 and non_anchors:
            step = len(non_anchors) / budget_non
            chosen_non = [non_anchors[int(i * step)] for i in range(budget_non)]
        else:
            chosen_non = []
        keep_set = sorted(set(anchor_idxs[:max_images] + chosen_non))
        all_items = [all_items[i] for i in keep_set]

    saved_files: List[str] = []
    manifest_frames: List[Dict[str, Any]] = []
    sizes: Dict[str, int] = {}
    for idx, item in enumerate(all_items):
        fname = f"f{idx:04d}.jpg"
        fpath = os.path.join(img_dir, fname)
        im: Image.Image = item["image"]
        im.save(fpath, quality=92)
        saved_files.append(fpath)
        sz = f"{im.width}x{im.height}"
        sizes[sz] = sizes.get(sz, 0) + 1
        manifest_frames.append(
            {
                "name": fname,
                "clip_id": item["clip_id"],
                "clip_index": item["clip_index"],
                "frame_in_clip": item["frame_in_clip"],
                "is_anchor": item["is_anchor"],
                "sharpness": item["sharpness"],
                "blur_warning": item["blur_warning"],
                "mad_from_prev": item["mad_from_prev"],
                "w": im.width,
                "h": im.height,
            }
        )

    max_clip_frames = max((c["selection"]["kept"] for c in clip_records), default=0)
    inter_overlaps = [c["overlap_prev"]["score"] for c in clip_records if c["overlap_prev"] is not None]
    manifest = {
        "schema": "esh27.recon.video_ingest.v1",
        "clips_count": len(clip_records),
        "images_written": len(saved_files),
        "sampled_down": sampled_down,
        "sizes": sizes,
        "recommended_seq_overlap": max(12, max_clip_frames + 6),
        "inter_clip_overlaps": inter_overlaps,
        "min_inter_clip_overlap": round(min(inter_overlaps), 3) if inter_overlaps else None,
        "disconnected_clips": disconnected_clips,
        "all_clips_bridged": len(disconnected_clips) == 0,
        "clips": clip_records,
        "frames": manifest_frames,
    }
    with open(os.path.join(out_dir, "video_ingest_manifest.json"), "w", encoding="utf-8") as fh:
        json.dump(manifest, fh, ensure_ascii=False, indent=1)
    return manifest


def check_registration_gate(
    summary: Dict[str, Any],
    min_ratio: float = DEFAULTS["min_registration_ratio"],
) -> Dict[str, Any]:
    """Evaluate the Q13 exit criterion: SfM registers >=90% of a video session's frames."""
    total = int(summary.get("images_used") or summary.get("images_written") or 0)
    reg = int(summary.get("sfm_registered") or 0)
    if total <= 0:
        return {"ok": False, "registered": 0, "total": 0, "ratio": 0.0, "min_ratio": min_ratio, "reason": "no_images"}
    ratio = round(reg / total, 4)
    ok = total >= 6 and ratio >= min_ratio
    reason = "ok" if ok else ("too_few_images" if total < 6 else f"ratio {ratio:.1%} < {min_ratio:.0%}")
    return {
        "ok": ok,
        "registered": reg,
        "total": total,
        "ratio": ratio,
        "min_ratio": min_ratio,
        "reason": reason,
    }


# ------------------------------------------------------------------ CPU Multi-view Registration & Synthetic 3D Video Generator

def _harris_corners(gray: np.ndarray, max_corners: int = 160, min_dist: int = 8) -> np.ndarray:
    """Fast pure-numpy Harris corner detector returning Nx2 (x, y) int coordinates."""
    h, w = gray.shape
    ix = np.zeros_like(gray)
    iy = np.zeros_like(gray)
    ix[:, 1:-1] = 0.5 * (gray[:, 2:] - gray[:, :-2])
    iy[1:-1, :] = 0.5 * (gray[2:, :] - gray[:-2, :])
    ixx = ix * ix
    iyy = iy * iy
    ixy = ix * iy

    def box3(a: np.ndarray) -> np.ndarray:
        out = np.zeros_like(a)
        out[1:-1, 1:-1] = (
            a[:-2, :-2] + a[:-2, 1:-1] + a[:-2, 2:]
            + a[1:-1, :-2] + a[1:-1, 1:-1] + a[1:-1, 2:]
            + a[2:, :-2] + a[2:, 1:-1] + a[2:, 2:]
        ) / 9.0
        return out

    sxx, syy, sxy = box3(ixx), box3(iyy), box3(ixy)
    det = sxx * syy - sxy * sxy
    tr = sxx + syy
    resp = det - 0.04 * (tr * tr)
    margin = 10
    resp[:margin, :] = 0
    resp[-margin:, :] = 0
    resp[:, :margin] = 0
    resp[:, -margin:] = 0
    thresh = float(np.max(resp)) * 0.015
    if thresh <= 1e-4:
        return np.zeros((0, 2), dtype=np.int32)
    ys, xs = np.where(resp > thresh)
    order = np.argsort(resp[ys, xs])[::-1]
    pts: List[Tuple[int, int]] = []
    min_d2 = min_dist * min_dist
    for idx in order:
        x, y = int(xs[idx]), int(ys[idx])
        if all((x - px) ** 2 + (y - py) ** 2 >= min_d2 for px, py in pts):
            pts.append((x, y))
            if len(pts) >= max_corners:
                break
    return np.array(pts, dtype=np.int32) if pts else np.zeros((0, 2), dtype=np.int32)


def _patch_descriptors(gray: np.ndarray, pts: np.ndarray, radius: int = 5) -> np.ndarray:
    """Zero-mean unit-norm patch descriptors around each corner."""
    if len(pts) == 0:
        return np.zeros((0, (2 * radius + 1) ** 2), dtype=np.float32)
    descs = []
    for x, y in pts:
        patch = gray[y - radius : y + radius + 1, x - radius : x + radius + 1].reshape(-1)
        patch = patch - np.mean(patch)
        norm = float(np.linalg.norm(patch))
        descs.append(patch / (norm + 1e-6))
    return np.asarray(descs, dtype=np.float32)


def _fit_homography(src: np.ndarray, dst: np.ndarray) -> Optional[np.ndarray]:
    """Normalized DLT 2D homography from 4+ point pairs."""
    if len(src) < 4:
        return None
    A = []
    for (x, y), (u, v) in zip(src, dst):
        A.append([-x, -y, -1.0, 0.0, 0.0, 0.0, u * x, u * y, u])
        A.append([0.0, 0.0, 0.0, -x, -y, -1.0, v * x, v * y, v])
    try:
        _, _, vt = np.linalg.svd(np.asarray(A, dtype=np.float64))
    except np.linalg.LinAlgError:
        return None
    H = vt[-1].reshape(3, 3)
    if abs(H[2, 2]) < 1e-9:
        return None
    return H / H[2, 2]


def _ransac_homography_inliers(
    p1: np.ndarray, p2: np.ndarray, reproj_px: float = 3.5, iters: int = 120, seed: int = 7
) -> Tuple[int, float]:
    """RANSAC geometric verification between matched 2D points -> (inlier_count, mean_err_px)."""
    n = len(p1)
    if n < 4:
        return 0, 999.0
    rng = np.random.default_rng(seed)
    p1_h = np.concatenate([p1.astype(np.float64), np.ones((n, 1))], axis=1)
    best_mask = np.zeros(n, dtype=bool)
    best_err = 999.0
    for _ in range(iters):
        idx = rng.choice(n, size=4, replace=False)
        H = _fit_homography(p1[idx], p2[idx])
        if H is None:
            continue
        proj = p1_h @ H.T
        z = proj[:, 2]
        if np.any(np.abs(z) < 1e-6):
            continue
        uv = proj[:, :2] / z[:, None]
        errs = np.linalg.norm(uv - p2, axis=1)
        mask = errs <= reproj_px
        cnt = int(np.sum(mask))
        if cnt > int(np.sum(best_mask)):
            best_mask = mask
            best_err = float(np.mean(errs[mask])) if cnt > 0 else 999.0
    return int(np.sum(best_mask)), round(best_err, 3)


def verify_pairwise_registration(
    image_paths: Sequence[str],
    window: int = 3,
    min_inliers: int = 12,
    work_size: Tuple[int, int] = (240, 180),
) -> Dict[str, Any]:
    """CPU geometric verification graph (Harris + NCC mutual match + RANSAC homography).

    Proves multi-view geometric continuity & largest connected registered component
    even on machines without `pycolmap`. When `pycolmap` IS installed, use `run_pycolmap_sfm`.
    """
    n = len(image_paths)
    if n < 2:
        return {"images_used": n, "sfm_registered": 0, "sfm_registered_ratio": 0.0, "verified_pairs": 0}

    feats: List[Tuple[np.ndarray, np.ndarray]] = []
    for p in image_paths:
        im = Image.open(p)
        g = to_gray_array(im, work_size)
        im.close()
        pts = _harris_corners(g, max_corners=140, min_dist=7)
        desc = _patch_descriptors(g, pts, radius=5)
        feats.append((pts, desc))

    adj: List[set] = [set() for _ in range(n)]
    verified_pairs = 0
    inlier_counts: List[int] = []
    reproj_errs: List[float] = []

    for i in range(n):
        pts1, d1 = feats[i]
        if len(pts1) < 8:
            continue
        for j in range(i + 1, min(n, i + 1 + window)):
            pts2, d2 = feats[j]
            if len(pts2) < 8:
                continue
            sim = d1 @ d2.T
            m12 = np.argmax(sim, axis=1)
            m21 = np.argmax(sim, axis=0)
            p1_m, p2_m = [], []
            for a_idx, b_idx in enumerate(m12):
                if m21[b_idx] == a_idx and sim[a_idx, b_idx] >= 0.72:
                    p1_m.append(pts1[a_idx])
                    p2_m.append(pts2[b_idx])
            if len(p1_m) < min_inliers:
                continue
            inl, err = _ransac_homography_inliers(np.asarray(p1_m), np.asarray(p2_m))
            if inl >= min_inliers:
                adj[i].add(j)
                adj[j].add(i)
                verified_pairs += 1
                inlier_counts.append(inl)
                reproj_errs.append(err)

    # Largest connected component = registered frames in a single coherent model
    seen = [False] * n
    best_comp = 0
    n_models = 0
    for i in range(n):
        if seen[i] or not adj[i]:
            continue
        comp = 0
        stack = [i]
        seen[i] = True
        while stack:
            u = stack.pop()
            comp += 1
            for v in adj[u]:
                if not seen[v]:
                    seen[v] = True
                    stack.append(v)
        n_models += 1
        best_comp = max(best_comp, comp)

    ratio = round(best_comp / n, 4)
    return {
        "backend": "cpu_ransac_homography",
        "images_used": n,
        "sfm_models": n_models,
        "sfm_registered": best_comp,
        "sfm_registered_ratio": ratio,
        "verified_pairs": verified_pairs,
        "median_inliers": int(np.median(inlier_counts)) if inlier_counts else 0,
        "mean_reproj_err_px": round(float(np.mean(reproj_errs)), 3) if reproj_errs else None,
        "q13_registration_gate": best_comp >= 6 and ratio >= DEFAULTS["min_registration_ratio"],
    }


def run_pycolmap_sfm(images_dir: str, work_dir: str, seq_overlap: int = 16) -> Dict[str, Any]:
    """Run real `pycolmap` incremental SfM and evaluate the Q13 >=90% registration gate."""
    import pycolmap  # type: ignore

    os.makedirs(work_dir, exist_ok=True)
    db = os.path.join(work_dir, "db.db")
    sparse = os.path.join(work_dir, "sparse")
    os.makedirs(sparse, exist_ok=True)
    if os.path.exists(db):
        os.remove(db)

    imgs = sorted(
        p for p in glob.glob(os.path.join(images_dir, "*")) if p.lower().rsplit(".", 1)[-1] in IMAGE_EXTS
    )
    n = len(imgs)
    pycolmap.extract_features(db, images_dir, camera_mode=pycolmap.CameraMode.SINGLE)
    if n > 40:
        try:
            try:
                mo = pycolmap.SequentialPairingOptions(overlap=seq_overlap, quadratic_overlap=True)
            except Exception:
                mo = pycolmap.SequentialMatchingOptions(overlap=seq_overlap)
            try:
                pycolmap.match_sequential(db, pairing_options=mo)
            except TypeError:
                pycolmap.match_sequential(db, matching_options=mo)
            matching = f"sequential(overlap={seq_overlap})"
        except Exception:
            pycolmap.match_exhaustive(db)
            matching = "exhaustive_fallback"
    else:
        pycolmap.match_exhaustive(db)
        matching = "exhaustive"

    maps = pycolmap.incremental_mapping(db, images_dir, sparse)
    if not maps:
        return {
            "backend": f"pycolmap-{pycolmap.__version__}",
            "matching": matching,
            "images_used": n,
            "sfm_models": 0,
            "sfm_registered": 0,
            "sfm_registered_ratio": 0.0,
            "q13_registration_gate": False,
        }
    best_k = max(maps, key=lambda i: maps[i].num_reg_images())
    rec = maps[best_k]
    reg = int(rec.num_reg_images())
    ratio = round(reg / max(1, n), 4)
    return {
        "backend": f"pycolmap-{pycolmap.__version__}",
        "matching": matching,
        "images_used": n,
        "sfm_models": len(maps),
        "sfm_registered": reg,
        "sfm_registered_ratio": ratio,
        "sfm_points3d": int(rec.num_points3D()),
        "sfm_reproj_err_px": round(float(rec.compute_mean_reprojection_error()), 3),
        "sfm_mean_track_len": round(float(rec.compute_mean_track_length()), 2),
        "q13_registration_gate": check_registration_gate({"images_used": n, "sfm_registered": reg})["ok"],
    }


def _build_rich_facade_texture(tex_w: int = 1600, tex_h: int = 900, seed: int = 27) -> np.ndarray:
    """Create a rich, non-repeating architectural facade texture with strong multi-scale corners."""
    rng = np.random.default_rng(seed)
    img = np.full((tex_h, tex_w, 3), [212, 205, 194], dtype=np.float32)
    # Stone/plaster micro-texture
    noise = rng.normal(0, 14, size=(tex_h // 2, tex_w // 2, 3))
    noise = np.repeat(np.repeat(noise, 2, axis=0), 2, axis=1)
    img = np.clip(img + noise, 0, 255)

    # Distinct architectural features: uniquely colored/patterned windows, balconies, signs, AC units, stonework
    cols = 10
    rows = 4
    cw = tex_w // cols
    rh = tex_h // rows
    for r in range(rows):
        for c in range(cols):
            x0 = c * cw + 22
            y0 = r * rh + 28
            ww = cw - 44
            wh = rh - 58
            # Unique shutter/frame color per window so features never alias!
            tint = rng.integers(30, 180, size=3)
            img[y0 : y0 + wh, x0 : x0 + ww] = tint
            # Dark glass with asymmetric mullions & blinds
            img[y0 + 10 : y0 + wh - 10, x0 + 10 : x0 + ww - 10] = [32 + (c * 7) % 45, 48 + (r * 13) % 50, 68]
            bar_x = x0 + 18 + int(rng.integers(12, max(13, ww - 36)))
            bar_y = y0 + 18 + int(rng.integers(12, max(13, wh - 36)))
            img[y0 + 10 : y0 + wh - 10, bar_x : bar_x + 5] = [235, 228, 215]
            img[bar_y : bar_y + 5, x0 + 10 : x0 + ww - 10] = [235, 228, 215]
            # Asymmetric high-contrast plaques / AC grilles / balcony rail patterns
            for _ in range(5):
                px = int(rng.integers(c * cw + 6, (c + 1) * cw - 24))
                py = int(rng.integers(r * rh + 6, (r + 1) * rh - 24))
                pw = int(rng.integers(10, 22))
                ph = int(rng.integers(10, 22))
                col = rng.integers(20, 245, size=3)
                img[py : py + ph, px : px + pw] = col
                img[py + 3 : py + ph - 3, px + 3 : px + pw - 3] = 255 - col
    return img.astype(np.uint8)


def _render_perspective_view(
    tex: np.ndarray,
    cam_pos: Tuple[float, float, float],
    yaw_deg: float,
    out_w: int = 320,
    out_h: int = 240,
    focal_px: float = 280.0,
) -> Image.Image:
    """Render a pinhole perspective view of a 3D wall at Z=0 spanning X in [-8, 8], Y in [-4.5, 4.5]."""
    tex_h, tex_w, _ = tex.shape
    cx, cy, cz = cam_pos
    yaw = math.radians(yaw_deg)
    # Camera looks toward -Z with slight yaw around Y
    R = np.array(
        [[math.cos(yaw), 0.0, math.sin(yaw)], [0.0, 1.0, 0.0], [-math.sin(yaw), 0.0, math.cos(yaw)]],
        dtype=np.float32,
    )
    us = (np.arange(out_w, dtype=np.float32) - out_w * 0.5) / focal_px
    vs = (np.arange(out_h, dtype=np.float32) - out_h * 0.5) / focal_px
    uu, vv = np.meshgrid(us, vs)
    # Ray in camera coords: (u, v, -1) -> world coords
    rays_c = np.stack([uu, vv, -np.ones_like(uu)], axis=-1)
    rays_w = rays_c @ R.T
    # Intersect Z = 0 plane: cz + t * rz = 0 -> t = -cz / rz
    rz = np.where(np.abs(rays_w[..., 2]) < 1e-4, -1e-4, rays_w[..., 2])
    t = -cz / rz
    wx = cx + t * rays_w[..., 0]
    wy = cy + t * rays_w[..., 1]

    # Map world X in [-8, 8], Y in [-4.5, 4.5] to texture pixels
    tx = np.clip(((wx + 8.0) / 16.0) * (tex_w - 1), 0, tex_w - 1).astype(np.int32)
    ty = np.clip(((wy + 4.5) / 9.0) * (tex_h - 1), 0, tex_h - 1).astype(np.int32)
    rgb = tex[ty, tx]
    return Image.fromarray(rgb, mode="RGB")


def render_synthetic_facade_clips(
    out_dir: str,
    n_clips: int = 3,
    clip_sec: float = 2.0,
    src_fps: int = 12,
    width: int = 320,
    height: int = 240,
    inject_blur: bool = True,
    inject_static: bool = True,
    encode_mp4: bool = True,
) -> Dict[str, Any]:
    """Generate `n_clips` overlapping 1–3 s video clips along a 3D facade walk.

    Each clip overlaps ~30% of the previous clip's camera travel, and optionally contains
    motion-blurred frames and static duplicates inside slots to test sharp-slot selection.
    """
    os.makedirs(out_dir, exist_ok=True)
    tex = _build_rich_facade_texture()
    frames_per_clip = max(6, int(round(clip_sec * src_fps)))
    clip_paths: List[str] = []
    clip_frame_lists: List[List[Image.Image]] = []

    # Smooth overlapping trajectory: clip k travels [start_x, end_x] with 30% overlap with clip k-1
    clip_span_x = 2.2
    step_clip_x = clip_span_x * 0.70  # 30% spatial overlap between consecutive clips
    x_origin = -((n_clips - 1) * step_clip_x + clip_span_x) * 0.5

    for ci in range(n_clips):
        x0 = x_origin + ci * step_clip_x
        x1 = x0 + clip_span_x
        clip_imgs: List[Image.Image] = []
        for fi in range(frames_per_clip):
            u = fi / max(1, frames_per_clip - 1)
            # Optional static pause in middle of clip
            if inject_static and frames_per_clip >= 12 and (fi == frames_per_clip // 2 or fi == frames_per_clip // 2 + 1):
                u = (frames_per_clip // 2 - 1) / max(1, frames_per_clip - 1)
            cx = x0 + u * (x1 - x0)
            cy = 0.12 * math.sin(u * math.pi + ci)
            cz = 4.6 + 0.18 * math.cos(u * math.pi)
            yaw = -4.0 + 8.0 * u
            im = _render_perspective_view(tex, (cx, cy, cz), yaw, out_w=width, out_h=height)
            # Inject motion blur on 1 out of every 3 frames (never all frames in a slot)
            if inject_blur and fi % 3 == 1:
                im = im.filter(ImageFilter.GaussianBlur(radius=3.5))
            clip_imgs.append(im)

        clip_frame_lists.append(clip_imgs)
        if encode_mp4:
            import av  # type: ignore

            mp4_path = os.path.join(out_dir, f"clip_{ci + 1:03d}.mp4")
            with av.open(mp4_path, mode="w") as container:
                stream = container.add_stream("mpeg4", rate=src_fps)
                stream.width = width
                stream.height = height
                stream.pix_fmt = "yuv420p"
                stream.bit_rate = 2_400_000
                for im in clip_imgs:
                    vf = av.VideoFrame.from_image(im)
                    for pkt in stream.encode(vf):
                        container.mux(pkt)
                for pkt in stream.encode():
                    container.mux(pkt)
            clip_paths.append(mp4_path)

    return {
        "clips_count": n_clips,
        "clip_sec": clip_sec,
        "src_fps": src_fps,
        "frames_per_clip": frames_per_clip,
        "clip_paths": clip_paths,
        "frame_lists": clip_frame_lists,
    }


if __name__ == "__main__":
    import argparse

    ap = argparse.ArgumentParser(description="Q13 overlapping short-video-clip ingest & registration gate")
    ap.add_argument("inputs", nargs="*", help="Video files (.mp4/.webm/.mov) or directory")
    ap.add_argument("--out", required=True, help="Output directory for extracted JPEGs + manifest")
    ap.add_argument("--fps", type=float, default=DEFAULTS["target_fps"])
    ap.add_argument("--max-side", type=int, default=DEFAULTS["max_side"])
    ap.add_argument("--max-images", type=int, default=DEFAULTS["max_images"])
    ap.add_argument("--verify", action="store_true", help="Run registration verifier (pycolmap if available, else CPU RANSAC)")
    args = ap.parse_args()

    vids: List[str] = []
    for inp in args.inputs:
        if os.path.isdir(inp):
            for p in sorted(glob.glob(os.path.join(inp, "**", "*"), recursive=True)):
                if p.lower().rsplit(".", 1)[-1] in VIDEO_EXTS:
                    vids.append(p)
        elif os.path.isfile(inp):
            vids.append(inp)
    if not vids:
        raise SystemExit("No video files found")

    man = ingest_video_session(vids, args.out, target_fps=args.fps, max_side=args.max_side, max_images=args.max_images)
    out = {"manifest": {k: v for k, v in man.items() if k != "frames"}}
    if args.verify:
        img_paths = sorted(glob.glob(os.path.join(args.out, "images", "*.jpg")))
        try:
            out["registration"] = run_pycolmap_sfm(
                os.path.join(args.out, "images"),
                os.path.join(args.out, "sfm_work"),
                seq_overlap=man["recommended_seq_overlap"],
            )
        except ImportError:
            out["registration"] = verify_pairwise_registration(img_paths)
        out["gate"] = check_registration_gate(out["registration"])
    print(json.dumps(out, ensure_ascii=False, indent=2))
