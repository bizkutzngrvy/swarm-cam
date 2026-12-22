"""Grade presets. Usage: grade.py <preset> <src.png> <dst.jpg>   |   grade.py fc <preset>  (prints filter_complex for video)"""
import os, sys
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import post

P = {
 "im":  dict(bloom=0.55, thresh=165, tint=(-0.06, 0.0, 0.09, 0.05, 0.0, -0.05), contrast=1.08, sat=1.05),
 "cc":  dict(bloom=0.25, thresh=210, vig=True, grain=0, contrast=1.04, sat=1.1),
 "lk":  dict(bloom=0.7, thresh=150, sigma2=40, vig=True, grain=4, contrast=1.15, sat=1.2, gamma=0.95,
             tint=(0.0, 0.02, 0.1, 0.1, 0.0, -0.08), letterbox=92, topdark=(0.4, 0.55, 0.8, 0.7)),
 "oh":  dict(bloom=0.7, thresh=120, sigma1=5, sigma2=26, vig=True, grain=3, contrast=1.08, sat=1.1),
 "fpa": dict(bloom=0.25, thresh=190, vig=True, grain=2, contrast=1.08, sat=1.05),
 "fpb": dict(bloom=0.25, thresh=190, vig=True, grain=2, contrast=1.1, sat=1.08),
 "lt":  dict(bloom=0.7, thresh=140, sigma1=6, sigma2=34, vig=True, grain=4, contrast=1.1, sat=1.15),
 "ks":  dict(bloom=0.2, thresh=215, vig=True, grain=2, contrast=1.14, sat=1.12, gamma=0.97),
 "ed":  dict(bloom=0.8, thresh=140, sigma1=5, sigma2=30, vig=True, grain=3, contrast=1.1, sat=1.1),
}
if sys.argv[1] == "fc":
    kw = dict(P[sys.argv[2]]); kw["grain"] = 2
    print(post.chain(**kw).replace("[out]", "[o2];[o2]format=yuv420p[vout]"))
else:
    print(sys.argv[1], post.to_jpeg(sys.argv[2], sys.argv[3], **P[sys.argv[1]]))
