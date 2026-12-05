"""Exporte les cartes du v1 (alien/data.js + alien/img/photos.js) pour les posters de la page evidence de la v2 :
- ../v2/src/data/posters.json : une entrée par match (stats, classe, paniers, contres, gouttes du shader, photo) ;
- ../v2/public/evidence/*.webp : les photos des matchs, entières (sans détourage : le poster les pose dans un cadre),
  en couleur (le shader les passe en noir et blanc), réduites à 1100 px de côté.
Les posters reprennent la matière des cartes du v1 (même shader), dans une mise en page d'affiche : voir v2/src/evidence/.

Coordonnées du terrain : celles de la NBA (LOC_X / LOC_Y), en dixièmes de pied, le cercle en (0, 0).
"""
import json, os
from PIL import Image

ALIEN = "alien"
OUT_JSON = os.path.join("..", "v2", "src", "data", "posters.json")
OUT_IMG = os.path.join("..", "v2", "public", "evidence")
SOURCES = os.path.join("sources", "match")   # les photos d'origine, avec leur fond
PHOTO_SIDE = 1100


def load_js(path):
    with open(path, encoding="utf-8") as f:
        return json.loads(f.read().split("=", 1)[1].rstrip().rstrip(";"))


data = load_js(os.path.join(ALIEN, "data.js"))
photos = load_js(os.path.join(ALIEN, "img", "photos.js"))

# --- photos : les originaux des photos des cartes, entiers (les détourages du v1 étaient trop approximatifs)
os.makedirs(OUT_IMG, exist_ok=True)
for old in os.listdir(OUT_IMG):
    os.remove(os.path.join(OUT_IMG, old))
used = sorted({p["ph"] for p in photos["cards"].values()})
sizes = {}
for name in used:
    im = Image.open(os.path.join(SOURCES, f"{name}.png")).convert("RGB")
    im.thumbnail((PHOTO_SIDE, PHOTO_SIDE), Image.LANCZOS)
    im.save(os.path.join(OUT_IMG, f"{name}.webp"), "WEBP", quality=86, method=6)
    sizes[name] = list(im.size)

# --- les cartes
posters = []
for c in data["cards"]:
    ph = photos["cards"].get(str(c["no"]))
    posters.append({
        "no": c["no"], "date": c["d"], "season": c["s"], "opponent": c["opp"], "home": c["home"],
        "result": c["wl"], "score": [c["sas"], c["op"]],
        "pts": c["pts"], "reb": c["reb"], "ast": c["ast"], "blk": c["blk"], "min": c["min"],
        "fgm": c["fgm"], "fga": c["fga"], "pHuman": c["p"], "tier": c["tier"],
        "att": c["att"], "dfn": c["dfn"], "pose": c["pose"],
        "made": c["marks_made"], "blocks": c["marks_blk"],
        "warm": c["warm"], "balls": c["balls"],
        "photo": ph["ph"] if ph else None,
    })

os.makedirs(os.path.dirname(OUT_JSON), exist_ok=True)
with open(OUT_JSON, "w", encoding="utf-8", newline="\n") as f:
    json.dump({"total": len(posters), "photos": sizes, "posters": posters}, f, ensure_ascii=False, separators=(",", ":"))
print(OUT_JSON, len(posters), "posters ·", len(used), "photos")
