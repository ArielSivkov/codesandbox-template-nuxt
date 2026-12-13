#!/usr/bin/env python3
"""pixdiff.py – הבדל פיקסלים ישיר בין פריים לרינדור (לבדיקת הקליפ הסינתטי, שבו התשובה הנכונה ידועה).
python3 -I pixdiff.py <frame.jpg> <render.png> [...זוגות]  → JSON: mean_abs (0–255), psnr_db, ואותו דבר לחצי התחתון (_below) – העננים זזים בין הפעלות, לכן התנוחה נבדקת שם"""
import sys, json, math
import numpy as np, cv2
def diff(a, b):
    A = cv2.imread(a).astype(np.float32); B = cv2.imread(b); B = cv2.resize(B, (A.shape[1], A.shape[0]), interpolation=cv2.INTER_AREA).astype(np.float32)
    ps = lambda m: round(10 * math.log10(255 ** 2 / m), 2) if m > 0 else 99.0
    h = A.shape[0]; lo = slice(h // 2, h)   # חצי תחתון (מתחת לאופק בערך): העננים זזים בין הפעלות דפדפן, הגאומטריה לא
    return {'mean_abs': round(float(np.abs(A - B).mean()), 2), 'psnr_db': ps(float(((A - B) ** 2).mean())),
            'mean_abs_below': round(float(np.abs(A[lo] - B[lo]).mean()), 2), 'psnr_below_db': ps(float(((A[lo] - B[lo]) ** 2).mean()))}
if __name__ == '__main__':
    a = sys.argv[1:]; print(json.dumps([diff(a[i], a[i + 1]) for i in range(0, len(a), 2)]))
