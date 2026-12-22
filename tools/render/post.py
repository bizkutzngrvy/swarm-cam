"""ffmpeg finishing: bloom, vignette, grain, grade, then JPEG under a size cap. Only ffmpeg."""
import subprocess, os, sys

FFMPEG = os.environ.get("FFMPEG", "ffmpeg")


def chain(bloom=0.5, thresh=175, sigma1=5, sigma2=28, vig=True, grain=3, contrast=1.0, sat=1.0,
          gamma=1.0, bright=0.0, letterbox=0, tint=None, sharpen=True, topdark=None):
    """Return a -filter_complex string. Input [0:v], output [out]."""
    f = []
    f.append("[0:v]format=gbrp,split=3[a][b1][b2]")
    lut = f"lutrgb=r='clip((val-{thresh})*4,0,255)':g='clip((val-{thresh})*4,0,255)':b='clip((val-{thresh})*4,0,255)'"
    f.append(f"[b1]{lut},gblur=sigma={sigma1}[g1]")
    f.append(f"[b2]{lut},gblur=sigma={sigma2}[g2]")
    f.append(f"[g1][g2]blend=all_mode=addition[g]")
    f.append(f"[a][g]blend=all_mode=screen:all_opacity={bloom}[c]")
    tail = []
    eq = f"eq=contrast={contrast}:saturation={sat}:gamma={gamma}:brightness={bright}"
    tail.append(eq)
    if tint:
        # colorbalance shadows/highlights tint: (rs,gs,bs,rh,gh,bh)
        rs, gs, bs, rh, gh, bh = tint
        tail.append(f"colorbalance=rs={rs}:gs={gs}:bs={bs}:rh={rh}:gh={gh}:bh={bh}")
    if sharpen:
        tail.append("unsharp=5:5:0.5:5:5:0.0")
    if topdark:
        a_, b_, c_, span = topdark
        tail.append("format=rgb24")
        tail.append(f"geq=r='r(X,Y)*({a_}+(1-{a_})*min(1,Y/(H*{span})))':g='g(X,Y)*({b_}+(1-{b_})*min(1,Y/(H*{span})))':b='b(X,Y)*({c_}+(1-{c_})*min(1,Y/(H*{span})))'")
    if vig:
        tail.append("vignette=angle=PI/4.6:mode=forward")
    if grain:
        tail.append(f"noise=alls={grain}:allf=t")
    if letterbox:
        tail.append(f"drawbox=x=0:y=0:w=iw:h={letterbox}:color=black:t=fill")
        tail.append(f"drawbox=x=0:y=ih-{letterbox}:w=iw:h={letterbox}:color=black:t=fill")
    f.append("[c]" + ",".join(tail) + "[out]")
    return ";".join(f)


def to_jpeg(src, dst, cap=390_000, **kw):
    fc = chain(**kw)
    for q in (4, 5, 6, 7, 9, 11, 14):
        subprocess.run([FFMPEG, "-y", "-v", "error", "-i", src, "-filter_complex", fc, "-map", "[out]",
                        "-frames:v", "1", "-update", "1", "-q:v", str(q), "-pix_fmt", "yuvj420p", dst], check=True)
        if os.path.getsize(dst) <= cap:
            return q, os.path.getsize(dst)
    return q, os.path.getsize(dst)


if __name__ == "__main__":
    src, dst = sys.argv[1], sys.argv[2]
    print(to_jpeg(src, dst))
