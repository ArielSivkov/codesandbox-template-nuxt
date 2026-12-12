#!/usr/bin/env python3
"""בדיקות יחידה מהירות (בלי דפדפן): אינטרפולציית תנוחה לסרטונים, חילוץ פריימים מקליפ סינתטי (ffmpeg), ציון, מסנן התיקונים הבטוחים.
python3 -I twin/integration/tools/photomatch/tests/test_photoloop_units.py"""
import os, sys, json, tempfile, subprocess, shutil, unittest
HERE = os.path.dirname(os.path.abspath(__file__)); sys.path.insert(0, os.path.dirname(HERE))
import video_frames as vf, score as sc, safe_fixes as sf

class Interp(unittest.TestCase):
    KF = [{'t': 0, 'E': 0, 'N': 0, 'heading_true_deg': 350, 'pitch_deg': 0}, {'t': 10, 'E': 100, 'N': -50, 'heading_true_deg': 30, 'pitch_deg': 10}]
    def test_wrap_short_arc(self):
        self.assertAlmostEqual(vf.pose_at(self.KF, 5)['heading_true_deg'], 10.0, places=6)   # 350→30 דרך 0, לא דרך 190
    def test_linear_position(self):
        p = vf.pose_at(self.KF, 2.5); self.assertAlmostEqual(p['E'], 25); self.assertAlmostEqual(p['N'], -12.5); self.assertAlmostEqual(p['pitch_deg'], 2.5)
    def test_clamp(self):
        self.assertEqual(vf.pose_at(self.KF, -3)['E'], 0); self.assertEqual(vf.pose_at(self.KF, 99)['E'], 100)
    def test_time(self):
        self.assertEqual(vf.add_seconds('17:09:30', 45), '17:10'); self.assertEqual(vf.add_seconds('23:59:50', 20), '00:00')

@unittest.skipUnless(shutil.which('ffmpeg'), 'ffmpeg missing')
class SyntheticClip(unittest.TestCase):
    def test_extract_and_pose(self):
        d = tempfile.mkdtemp(); vd = os.path.join(d, 'videos'); os.makedirs(vd)
        subprocess.run(['ffmpeg', '-v', 'error', '-y', '-f', 'lavfi', '-i', 'testsrc=duration=4:size=320x240:rate=10', '-pix_fmt', 'yuv420p', os.path.join(vd, 'clip.mp4')], check=True)
        json.dump({'date': '2026-11-23', 'time_il': '17:09:00', 'keyframes': self_kf()}, open(os.path.join(vd, 'clip.pose.json'), 'w'))
        open(os.path.join(vd, 'nopose.mp4'), 'wb').write(open(os.path.join(vd, 'clip.mp4'), 'rb').read())
        jobs, notes = vf.video_jobs(vd, d, every=1.0, maxn=10)
        self.assertEqual(len(jobs), 4); self.assertTrue(any('nopose' in n and 'מדולג' in n for n in notes))
        self.assertTrue(all(os.path.exists(j['photo']) for j in jobs))
        self.assertAlmostEqual(jobs[1]['video']['t_s'], 1.5); self.assertAlmostEqual(jobs[1]['pose']['heading_true_deg'], 100 + 1.5 * 10, places=5)
        self.assertEqual(jobs[0]['id'], 'v-clip-f0001'); shutil.rmtree(d)

def self_kf(): return [{'t': 0, 'E': 166650, 'N': 635830, 'heading_true_deg': 100, 'pitch_deg': 0}, {'t': 4, 'E': 166650, 'N': 635830, 'heading_true_deg': 140, 'pitch_deg': 0}]

class Score(unittest.TestCase):
    def m(self, sky=0.0, de=10.0, iou=1.0):
        return {'metrics': {'bands': {k: {'dE_mean': de} for k in ('sky', 'mid', 'ground')}, 'skyline': {'median_diff_deg': sky}, 'align': {'iou0': iou}}, 'confidence': {'weight_far': 0.5}}
    def test_perfect(self): self.assertEqual(sc.job_score(self.m(0, 0, 1))['score'], 100)
    def test_monotonic(self):
        self.assertGreater(sc.job_score(self.m(1))['score'], sc.job_score(self.m(3))['score'])
        self.assertGreater(sc.job_score(self.m(de=5))['score'], sc.job_score(self.m(de=20))['score'])

class SafeFilter(unittest.TestCase):
    def setUp(self):
        ring = [(0, 0), (20, 0), (20, 20), (0, 20)]
        self.tb = {'wR': {'src': 'R', 'h': 13, 'ring': ring}, 'wQ': {'src': 'Q', 'h': 60, 'ring': ring}, 'wFar': {'src': 'R', 'h': 13, 'ring': [(500, 500), (520, 500), (520, 520), (500, 520)]}}
    def e(self, i, h=40, s=10, warn=None): return {'id': i, 'h': h, 's': s, 'f': 13, 'warning': warn}
    def test_ok(self): self.assertEqual(sf.classify(self.e('wFar'), self.tb, set(), [], []), [])
    def test_measured_src(self): self.assertTrue(sf.classify(self.e('wQ'), self.tb, set(), [], []))
    def test_height_override_list(self): self.assertTrue(sf.classify(self.e('wFar'), self.tb, {'wFar'}, [], []))
    def test_layer13_point(self): self.assertTrue(sf.classify(self.e('wR'), self.tb, set(), [(10, 10)], []))
    def test_tower(self): self.assertTrue(sf.classify(self.e('wR'), self.tb, set(), [], [(15, 15)]))
    def test_too_tall_or_uncertain(self):
        self.assertTrue(sf.classify(self.e('wFar', h=120), self.tb, set(), [], []))
        self.assertTrue(sf.classify(self.e('wFar', h=40, s=30), self.tb, set(), [], []))
        self.assertTrue(sf.classify(self.e('wFar', warn='x'), self.tb, set(), [], []))
    def test_missing(self): self.assertTrue(sf.classify(self.e('nope'), self.tb, set(), [], []))

if __name__ == '__main__':
    unittest.main(verbosity=1)
