"""Rebuild the two original overlay fixtures. Run python3 -I tools/make_check_media.py.
Requires FFmpeg with libx264. All pixels come from this file, with no external inputs.
"""
from pathlib import Path
import subprocess

ROOT = Path(__file__).resolve().parents[1]


def backdrop():
    # A sunlit valley with dark silhouettes and a bright river for the transparency check.
    return """<svg xmlns="http://www.w3.org/2000/svg" width="1920" height="1080" viewBox="0 0 1920 1080">
<title>River crossing at dawn</title>
<defs>
<linearGradient id="dawn" x2="0" y2="1">
<stop stop-color="#427fc0"/><stop offset=".5" stop-color="#ffe5bb"/><stop offset="1" stop-color="#74c4d4"/>
</linearGradient>
<linearGradient id="river" x2="0" y2="1">
<stop stop-color="#fff4bf"/><stop offset="1" stop-color="#2d82af"/>
</linearGradient>
</defs>
<path fill="url(#dawn)" d="M0 0h1920v1080H0z"/>
<circle cx="1170" cy="378" r="161" fill="#fff6d2"/>
<path fill="#697fa4" d="M0 292l400 250 282-251 323 277 245-139 270 150 400-376v877H0z"/>
<path fill="#3c5976" d="M0 360l497 290 230-110 310 127 393-139 136 24 354-188v716H0z"/>
<path fill="#33796f" d="M0 480q500 121 728 193l530 12 662-207v602H0z"/>
<path fill="url(#river)" d="M891 664c543 26 516 92 116 138s-153 82 480 278H356c-183-265 161-270 551-314s271-78-16-102Z"/>
<path fill="#173246" d="M0 577l362 209-103 126 248 168H0zm1920 76-400 105-106 147 299 175h207z"/>
<path fill="#0e2638" d="M92 729l114-393 125 393h-94l129 169H57l127-169zm1490 35 98-322 112 322h-88l130 194h-302l129-194z"/>
<path fill="none" stroke="#ffe1a1" stroke-width="7" d="M680 851h212m-125 20h110m54-134h155m-83 223h212"/>
</svg>
"""


def main():
    clip = ROOT / 'package/sample/pictures/check-clip.mp4'
    scene = ROOT / 'package/checks/game-backdrop.svg'
    # Identical dimensions, rate and length on every run. A moving amber marker
    # over alternating navy and teal tracks makes a stopped player easy to spot.
    command = ['ffmpeg', '-nostdin', '-loglevel', 'error', '-y', '-f', 'rawvideo',
               '-pixel_format', 'rgb24', '-video_size', '320x180', '-framerate', '15',
               '-i', 'pipe:0', '-an', '-c:v', 'libx264', '-threads', '1', '-pix_fmt', 'yuv420p',
               '-map_metadata', '-1', '-fflags', '+bitexact', '-flags:v', '+bitexact',
               '-metadata:s:v', 'encoder=', '-movflags', '+faststart', str(clip)]
    colors = [bytes.fromhex(c) for c in ('0d1c39', '16676c', 'ffc062')]
    frames = bytearray()
    for frame in range(30):
        for y in range(180):
            line = colors[(y // 30) % 2] * 320
            start = frame * 30
            frames.extend(line[:start] + colors[2] * 20 + line[start+60:])
    subprocess.run(command, input=frames, check=True)
    scene.write_text(backdrop(), encoding='ascii')


if __name__ == '__main__':
    main()
