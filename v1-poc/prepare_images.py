"""Détoure les photos de sources/ et les prépare pour les cartes (alien/img/).
Nommer les fichiers selon la pose : tir_*.png, dunk_*.png, contre_*.png (sinon : utilisée pour toutes les poses).
Détourage : GrabCut (OpenCV), initialisé sur la zone sombre et contrastée du joueur. Sans téléchargement de modèle.
Usage : python prepare_images.py [fichier x0 y0 x1 y1]   (rectangle optionnel autour du joueur, en pixels source)"""
import sys, glob, os, json, numpy as np, cv2
from PIL import Image
OUT = "alien/img"; os.makedirs(OUT, exist_ok=True)
def cutout(path, rect=None, up=None, seeds=None, zones=None, fond=None):
    im = np.array(Image.open(path).convert("RGB"))
    if up is None: up = float(np.clip(1100 / max(im.shape[:2]), .5, 4))   # ~1100 px de travail
    im = cv2.resize(im, None, fx=up, fy=up, interpolation=cv2.INTER_CUBIC if up > 1 else cv2.INTER_AREA)
    h, w = im.shape[:2]
    if rect is None: rect = (int(w * .3), int(h * .05), int(w * .4), int(h * .9))
    else: rect = tuple(int(v * up) for v in (rect[0], rect[1], rect[2] - rect[0], rect[3] - rect[1]))
    bg, fg = np.zeros((1, 65), np.float64), np.zeros((1, 65), np.float64)
    x, y, rw, rh = rect
    lum = cv2.cvtColor(im, cv2.COLOR_RGB2GRAY).astype(float) / 255
    border = np.concatenate([lum[y:y + rh, x:x + 6].ravel(), lum[y:y + rh, x + rw - 6:x + rw].ravel()])
    if seeds or zones:   # squelette lu par l'IA : traits sûrs (premier plan), bande autour (probable), reste de la boîte (probable fond)
        mask = np.full((h, w), cv2.GC_BGD, np.uint8); mask[y:y + rh, x:x + rw] = cv2.GC_PR_BGD
        sure, prob = np.zeros((h, w), np.uint8), np.zeros((h, w), np.uint8)
        th = min(rw, rh)
        for line in seeds or []:
            pts = np.array([[px * w, py * h] for px, py in line], np.int32)
            cv2.polylines(prob, [pts], False, 1, max(6, int(.05 * th)))
            cv2.polylines(sure, [pts], False, 1, max(3, int(.012 * th)))
        for z in zones or []:   # zones pleines (torse) : premier plan sûr
            cv2.fillPoly(sure, [np.array([[px * w, py * h] for px, py in z], np.int32)], 1)
        mask[(prob > 0) & (mask == cv2.GC_PR_BGD)] = cv2.GC_PR_FGD; mask[sure > 0] = cv2.GC_FGD
        for line in fond or []:   # traits de fond sûr (zones sombres collées au sujet)
            cv2.polylines(mask, [np.array([[px * w, py * h] for px, py in line], np.int32)], False, int(cv2.GC_BGD), max(4, int(.03 * th)))
        cv2.grabCut(cv2.cvtColor(im, cv2.COLOR_RGB2BGR), mask, None, bg, fg, 10, cv2.GC_INIT_WITH_MASK)
    elif border.mean() > .6:   # fond clair (faisceau, studio) : on guide par la luminosité
        mask = np.full((h, w), cv2.GC_BGD, np.uint8)
        mask[y:y + rh, x:x + rw] = cv2.GC_PR_BGD
        sat = cv2.cvtColor(im, cv2.COLOR_RGB2HSV)[..., 1].astype(float) / 255
        core = np.zeros_like(mask, bool); core[y:y + rh, x + rw // 4:x + 3 * rw // 4] = True
        mask[(lum < .5) & core] = cv2.GC_PR_FGD
        mask[(lum < .3) & core] = cv2.GC_FGD
        mask[(lum > .9) & (sat < .12)] = cv2.GC_BGD
        cv2.grabCut(cv2.cvtColor(im, cv2.COLOR_RGB2BGR), mask, None, bg, fg, 10, cv2.GC_INIT_WITH_MASK)
    elif border.mean() < .16:   # fond noir (portrait, salle éteinte) : tout ce qui est noir est du fond
        mask = np.full((h, w), cv2.GC_BGD, np.uint8)
        mask[y:y + rh, x:x + rw] = cv2.GC_PR_BGD
        core = np.zeros_like(mask, bool); core[y + rh // 8:y + rh, x + rw // 6:x + 5 * rw // 6] = True
        mask[(lum > .18) & core] = cv2.GC_PR_FGD
        mask[(lum < .05)] = cv2.GC_BGD
        cv2.grabCut(cv2.cvtColor(im, cv2.COLOR_RGB2BGR), mask, None, bg, fg, 10, cv2.GC_INIT_WITH_MASK)
    else:
        mask = np.zeros((h, w), np.uint8)
        cv2.grabCut(cv2.cvtColor(im, cv2.COLOR_RGB2BGR), mask, rect, bg, fg, 8, cv2.GC_INIT_WITH_RECT)
    m = np.where((mask == 1) | (mask == 3), 255, 0).astype(np.uint8)
    # plus grande composante (le joueur), lissage, bord adouci
    n, lab, stats, _ = cv2.connectedComponentsWithStats(m)
    if n > 1: m = np.where(lab == 1 + np.argmax(stats[1:, cv2.CC_STAT_AREA]), 255, 0).astype(np.uint8)
    m = cv2.morphologyEx(m, cv2.MORPH_CLOSE, np.ones((9, 9), np.uint8))
    m = cv2.GaussianBlur(m, (0, 0), 2.2)
    ys, xs = np.where(m > 20); y0, y1, x0, x1 = ys.min(), ys.max(), xs.min(), xs.max()
    pad = 12; y0, x0 = max(0, y0 - pad), max(0, x0 - pad); y1, x1 = min(h, y1 + pad), min(w, x1 + pad)
    rgba = np.dstack([im, m])[y0:y1, x0:x1]
    return Image.fromarray(rgba)
args = sys.argv[1:]
if args[:1] == ["--match"]:   # photos de match : boîte du sujet donnée par la lecture IA (read_photos.py)
    lect = json.load(open("sources/match/lecture_ia.json", encoding="utf-8"))
    only = args[1:]
    for name, p in lect.items():
        if name.startswith("_") or (only and name not in only): continue
        f = f"sources/match/{name}.png"; W, H = Image.open(f).size; b = p["bbox"]
        img = cutout(f, (b[0] * W, b[1] * H, b[2] * W, b[3] * H), seeds=p.get("squelette"), zones=p.get("zones"), fond=p.get("fond")); img.save(f"{OUT}/{name}.png"); print(name, img.size)
    sys.exit()
files = [args[0]] if args else sorted(glob.glob("sources/*.*"))
rect = tuple(map(float, args[1:5])) if len(args) >= 5 else None
for f in files:
    name = os.path.splitext(os.path.basename(f))[0]
    img = cutout(f, rect); img.save(f"{OUT}/{name}.png"); print(name, img.size)
# manifeste : quelles images pour quelle pose
names = sorted(os.path.splitext(os.path.basename(p))[0] for p in glob.glob(f"{OUT}/*.png"))
man = {pose: [n + ".png" for n in names if n.startswith(pose)] for pose in ["tir", "dunk", "contre"]}
man["defaut"] = [n + ".png" for n in names if not n.startswith(("tir", "dunk", "contre"))]
open(f"{OUT}/manifest.js", "w", encoding="utf-8").write("window.IMAGES=" + json.dumps(man) + ";")
print(man)
