"""성장이야기 썸네일 만들기
사용법: python tools/make-thumbs.py <원본폴더>
원본폴더 안의 파일 이름을 slug 로 맞춰 두세요 (예: brand.jpg, story5.png, tax.webp).
결과: img/stories/<slug>.jpg  (1200x675 가운데 자르기, 150KB 이하가 될 때까지 품질 조정)
"""
import sys, pathlib
from PIL import Image, ImageOps
src = pathlib.Path(sys.argv[1]); out = pathlib.Path(__file__).resolve().parent.parent / 'img' / 'stories'
out.mkdir(parents=True, exist_ok=True)
for f in sorted(src.iterdir()):
    if f.suffix.lower() not in ('.jpg', '.jpeg', '.png', '.webp'): continue
    im = ImageOps.exif_transpose(Image.open(f)).convert('RGB')
    im = ImageOps.fit(im, (1200, 675), Image.LANCZOS, centering=(0.5, 0.45))
    dst = out / (f.stem + '.jpg')
    for q in range(85, 40, -5):
        im.save(dst, 'JPEG', quality=q, optimize=True, progressive=True)
        if dst.stat().st_size <= 150_000: break
    print(f'{dst.name}: {dst.stat().st_size//1024}KB q={q}')
