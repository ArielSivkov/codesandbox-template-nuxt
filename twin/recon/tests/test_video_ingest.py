"""Q13 automated tests: overlapping short-video-clip ingest, sharp-slot selection,
inter-clip overlap bridging, >=90% registration gate, and session_gate.video_gate.

Run from twin/:
    python -m pytest recon/tests/test_video_ingest.py -q -rs
"""
from __future__ import annotations

import glob
import json
import os
import sys

import numpy as np
import pytest
from PIL import Image, ImageFilter

sys.path.insert(0, os.path.join(os.path.dirname(os.path.abspath(__file__)), ".."))
import session_gate as SG
import video_ingest as VI


def _make_textured_gray(w: int = 64, h: int = 48, shift_x: int = 0, shift_y: int = 0) -> np.ndarray:
    xs = np.arange(w)[None, :] + shift_x
    ys = np.arange(h)[:, None] + shift_y
    v = (
        np.where((xs * 17 + ys * 31) % 23 < 11, 185, 55)
        + np.where(((xs // 4) + (ys // 4)) % 2 == 0, 45, -30)
        + ((xs * xs + ys * 7) % 37)
    )
    return np.clip(v, 0, 255).astype(np.float32)


def test_sharpness_and_overlap_metrics():
    sharp = _make_textured_gray(64, 48, 0, 0)
    im_s = Image.fromarray(sharp.astype(np.uint8), mode="L")
    blur = np.asarray(im_s.filter(ImageFilter.GaussianBlur(radius=2.5)), dtype=np.float32)
    flat = np.full((48, 64), 120.0, dtype=np.float32)

    s_sharp = VI.laplacian_sharpness(sharp)
    s_blur = VI.laplacian_sharpness(blur)
    s_flat = VI.laplacian_sharpness(flat)
    assert s_sharp > s_blur * 4.0 and s_sharp > 100.0 and s_flat == 0.0

    a = _make_textured_gray(32, 24, 0, 0)
    b_shift = _make_textured_gray(32, 24, 2, -1)
    b_unrelated = np.random.default_rng(77).integers(0, 256, size=(24, 32)).astype(np.float32)
    ov_same = VI.compute_overlap_score(a, a, max_shift=4)
    ov_shift = VI.compute_overlap_score(a, b_shift, max_shift=4)
    ov_bad = VI.compute_overlap_score(a, b_unrelated, max_shift=4)
    assert ov_same["score"] == 1.0 and ov_same["overlap_pct"] == 100
    assert ov_shift["score"] >= 0.70 and ov_shift["dx"] == -2 and ov_shift["dy"] == 1
    assert ov_bad["score"] < 0.35


def test_sharp_slot_selection_rejects_blur_and_static_duplicates():
    tex = VI._build_rich_facade_texture(800, 450, seed=11)
    # 12 frames = 2.0 s @ 6 fps -> target_fps=3 -> 6 slots of 2 frames each
    frames = []
    for i in range(12):
        # Slots 2 and 3 sit at identical camera position (static pause)
        pos_i = 4 if i in (6, 7) else i
        im = VI._render_perspective_view(tex, (-1.5 + pos_i * 0.25, 0.0, 4.5), 0.0, 240, 180)
        # Even frames are crisp, odd frames are heavily motion-blurred
        if i % 2 == 1:
            im = im.filter(ImageFilter.GaussianBlur(radius=4.0))
        frames.append(im)

    res = VI.select_clip_keyframes(frames, fps=6.0, target_fps=3.0)
    kept = res["kept"]
    assert res["stats"]["slots"] == 6
    # Every kept frame must come from an even (crisp) frame index, never a blurred odd frame!
    assert all(k["src_idx"] % 2 == 0 for k in kept)
    assert all(not k["blur_warning"] for k in kept)
    # Static duplicate slot must be pruned while start & end anchors are preserved
    assert res["stats"]["dropped_static"] >= 1
    assert kept[0]["is_anchor"] == "start" and kept[-1]["is_anchor"] == "end"


def test_real_mp4_overlapping_clips_ingest_and_90pct_registration_gate(tmp_path):
    """End-to-end Q13 test on real encoded/decoded .mp4 overlapping 1–3 s clips:
    1. Renders 3 overlapping 2.0 s clips (72 frames) with injected blur & static frames into real .mp4 files.
    2. Decodes & ingests via `ingest_video_session` -> verifies sharp selection, bridge continuity, manifest.
    3. Runs multi-view RANSAC homography registration verifier -> proves >=90% frames register in 1 model!
    4. Runs negative canaries: disconnected clip gap + random uncorrelated frames must FAIL the gate.
    """
    pytest.importorskip("av")
    raw_dir = str(tmp_path / "clips")
    out_dir = str(tmp_path / "ingest")
    gen = VI.render_synthetic_facade_clips(
        raw_dir,
        n_clips=3,
        clip_sec=2.0,
        src_fps=12,
        width=320,
        height=240,
        inject_blur=True,
        inject_static=True,
        encode_mp4=True,
    )
    assert len(gen["clip_paths"]) == 3 and all(os.path.getsize(p) > 5000 for p in gen["clip_paths"])

    man = VI.ingest_video_session(gen["clip_paths"], out_dir, target_fps=4.0, max_side=640, max_images=60)
    assert man["clips_count"] == 3
    assert man["images_written"] >= 18
    assert man["all_clips_bridged"] is True
    assert man["min_inter_clip_overlap"] is not None and man["min_inter_clip_overlap"] >= 0.45
    assert os.path.isfile(os.path.join(out_dir, "video_ingest_manifest.json"))

    # Verify all extracted frames are sharp (no blurred frames leaked through)
    assert all(not f["blur_warning"] for f in man["frames"])

    # Geometric registration check: >=90% registered in ONE connected model!
    img_paths = sorted(glob.glob(os.path.join(out_dir, "images", "f*.jpg")))
    reg = VI.verify_pairwise_registration(img_paths, window=4, min_inliers=12)
    gate = VI.check_registration_gate(reg, min_ratio=0.90)
    assert gate["ok"], f"Q13 >=90% registration gate failed: {reg}"
    assert reg["sfm_models"] == 1 and reg["sfm_registered_ratio"] >= 0.90

    # Session video_gate agrees end-to-end
    sg_clips = [
        {
            "duration_s": c["video"]["duration_s"],
            "kept_frames": c["selection"]["kept"],
            "sharp_frames": c["selection"]["sharp_kept"],
            "overlap_prev": c["overlap_prev"],
        }
        for c in man["clips"]
    ]
    vg = SG.video_gate(sg_clips, sfm_summary=reg)
    assert vg["ok"], vg

    # Canary 1: cap max_images tightly -> all 6 start/end bridge anchors MUST survive!
    out_cap = str(tmp_path / "ingest_cap")
    man_cap = VI.ingest_video_session(gen["clip_paths"], out_cap, target_fps=4.0, max_side=640, max_images=10)
    assert man_cap["images_written"] == 10 and man_cap["sampled_down"] is True
    anchors = [f for f in man_cap["frames"] if f["is_anchor"] is not None]
    assert len(anchors) == 6  # 3 clips * (start + end)

    # Canary 2: uncorrelated noise images MUST fail >=90% registration gate
    noise_dir = tmp_path / "noise"
    noise_dir.mkdir()
    rng = np.random.default_rng(99)
    noise_paths = []
    for i in range(8):
        p = str(noise_dir / f"n{i:02d}.jpg")
        Image.fromarray(rng.integers(0, 256, size=(180, 240, 3), dtype=np.uint8)).save(p)
        noise_paths.append(p)
    reg_bad = VI.verify_pairwise_registration(noise_paths, window=3, min_inliers=12)
    assert not VI.check_registration_gate(reg_bad, min_ratio=0.90)["ok"]


def test_disconnected_clip_canary(tmp_path):
    """Replacing clip #2 with an unrelated blank/inverted clip must trigger `disconnected_clips`."""
    pytest.importorskip("av")
    import av

    raw_dir = str(tmp_path / "disc")
    gen = VI.render_synthetic_facade_clips(raw_dir, n_clips=2, clip_sec=1.5, src_fps=8, width=160, height=120, encode_mp4=True)
    # Create an unrelated 3rd clip with completely different inverted random blocks
    rng = np.random.default_rng(123)
    bad_mp4 = os.path.join(raw_dir, "clip_003.mp4")
    with av.open(bad_mp4, mode="w") as container:
        stream = container.add_stream("mpeg4", rate=8)
        stream.width = 160
        stream.height = 120
        stream.pix_fmt = "yuv420p"
        for _ in range(12):
            arr = rng.integers(0, 256, size=(120, 160, 3), dtype=np.uint8)
            for pkt in stream.encode(av.VideoFrame.from_image(Image.fromarray(arr))):
                container.mux(pkt)
        for pkt in stream.encode():
            container.mux(pkt)

    man = VI.ingest_video_session(gen["clip_paths"] + [bad_mp4], str(tmp_path / "out_disc"), target_fps=3.0)
    assert man["all_clips_bridged"] is False
    assert len(man["disconnected_clips"]) >= 1
    assert man["disconnected_clips"][-1]["to_clip"] == "clip_003"


def test_pycolmap_real_sfm_on_overlapping_video_clips(tmp_path):
    """Real `pycolmap` incremental SfM test on overlapping short video clips (runs in CI where pycolmap is installed)."""
    pytest.importorskip("pycolmap")
    raw_dir = str(tmp_path / "colmap_clips")
    out_dir = str(tmp_path / "colmap_ingest")
    gen = VI.render_synthetic_facade_clips(
        raw_dir,
        n_clips=3,
        clip_sec=2.0,
        src_fps=10,
        width=480,
        height=360,
        inject_blur=True,
        inject_static=False,
        encode_mp4=False,
    )
    # Save selected keyframes directly through `select_clip_keyframes`
    img_dir = os.path.join(out_dir, "images")
    os.makedirs(img_dir, exist_ok=True)
    idx = 0
    for flist in gen["frame_lists"]:
        sel = VI.select_clip_keyframes(flist, fps=10.0, target_fps=4.0)
        for item in sel["kept"]:
            item["image"].save(os.path.join(img_dir, f"f{idx:04d}.jpg"), quality=95)
            idx += 1

    res = VI.run_pycolmap_sfm(img_dir, str(tmp_path / "sfm_work"), seq_overlap=16)
    gate = VI.check_registration_gate(res, min_ratio=0.90)
    assert gate["ok"], f"pycolmap Q13 >=90% gate failed: {res}"
    assert res["sfm_points3d"] > 50


def test_registration_gate_and_session_video_gate_boundaries():
    assert VI.check_registration_gate({"images_used": 20, "sfm_registered": 18})["ok"] is True
    assert VI.check_registration_gate({"images_used": 20, "sfm_registered": 17})["ok"] is False
    assert VI.check_registration_gate({"images_used": 4, "sfm_registered": 4})["ok"] is False
    assert VI.check_registration_gate({"images_used": 0, "sfm_registered": 0})["ok"] is False

    clips = [
        {"duration_s": 2.0, "kept_frames": 8, "sharp_frames": 8, "overlap_prev": None},
        {"duration_s": 2.5, "kept_frames": 10, "sharp_frames": 9, "overlap_prev": {"score": 0.72}},
    ]
    assert SG.video_gate(clips, {"images_used": 18, "sfm_registered": 17})["ok"] is True
    assert SG.video_gate(clips, {"images_used": 18, "sfm_registered": 15})["ok"] is False
    long_clips = [dict(clips[0], duration_s=12.0), clips[1]]
    assert SG.video_gate(long_clips)["rules"]["clip_durations_ok"] is False
