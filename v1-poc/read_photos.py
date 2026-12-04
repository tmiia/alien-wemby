"""Deuxième intervention de l'IA : lire chaque photo de sources/match/ comme le ferait l'agent.
Claude (vision) décrit l'action, l'émotion, l'adversaire reconnu au maillot, le cadrage et la boîte du sujet,
au format fixe ci-dessous. Résultat : sources/match/lecture_ia.json, ensuite utilisé par match_photos.py.

Prérequis : pip install anthropic (Python 3.10+ pour le SDK 1.x) et une clé (ANTHROPIC_API_KEY ou `ant auth login`).
Usage : python read_photos.py            (lit toutes les photos absentes du fichier)
        python read_photos.py --tout     (relit tout)
"""
import base64, glob, json, os, sys
import anthropic

DIR = "sources/match"; OUT = f"{DIR}/lecture_ia.json"
TEAMS = ["ATL","BOS","BKN","CHA","CHI","CLE","DAL","DEN","DET","GSW","HOU","IND","LAC","LAL","MEM","MIA","MIL","MIN",
         "NOP","NYK","OKC","ORL","PHI","PHX","POR","SAC","TOR","UTA","WAS","aucun"]
SCHEMA = {
    "type": "object", "additionalProperties": False,
    "required": ["action", "pose", "emotion", "intensite", "collectif", "adversaire", "adversaire_confiance",
                 "maillot", "contexte", "cadrage", "bbox", "lecture"],
    "properties": {
        "action": {"type": "string", "enum": ["contre", "dunk", "tir", "poste", "celebration", "posture"]},
        "pose": {"type": "string", "enum": ["contre", "dunk", "tir", "aucune"]},
        "emotion": {"type": "string", "enum": ["rage", "joie", "domination", "concentration", "calme", "recueillement"]},
        "intensite": {"type": "number"},
        "collectif": {"type": "number"},
        "adversaire": {"type": "string", "enum": TEAMS},
        "adversaire_confiance": {"type": "number"},
        "maillot": {"type": "string", "enum": ["blanc", "noir", "gris", "autre"]},
        "contexte": {"type": "string", "enum": ["match", "echauffement", "hors-terrain"]},
        "cadrage": {"type": "string", "enum": ["plein-pied", "mi-corps", "dos", "portrait"]},
        "bbox": {"type": "array", "items": {"type": "number"}},
        "lecture": {"type": "string"},
    },
}
SYSTEM = """Tu es un agent de la DSAT (Division de Surveillance des Anomalies Terrestres). Tu classes des clichés du sujet W-01,
Victor Wembanyama (San Antonio Spurs, n°1, le plus grand joueur sur l'image). Pour chaque cliché, décris objectivement :
- action : ce que fait le sujet (contre, dunk, tir, poste = jeu dos au panier ou ballon protégé, celebration, posture = immobile/geste).
- pose : à quelle carte de jeu le cliché correspond (contre, dunk, tir) ou "aucune" pour une célébration ou une posture.
- emotion : l'émotion dominante lisible sur le sujet.
- intensite : de 0 (geste banal) à 1 (moment extrême).
- collectif : de 0 (sujet seul) à 1 (le cliché est centré sur un groupe de coéquipiers).
- adversaire : l'équipe adverse reconnue à ses couleurs et à son maillot ("aucun" si personne ou incertain),
  et adversaire_confiance de 0 à 1.
- maillot du sujet, contexte (match, échauffement, hors terrain), cadrage.
- bbox : boîte englobant le sujet (et ses coéquipiers si collectif > 0.5), [x0, y0, x1, y1] en fraction de l'image.
- lecture : deux phrases maximum, en français, ton de rapport d'agent, factuel, sans exagération."""

def media_type(path):
    return {"png": "image/png", "jpg": "image/jpeg", "jpeg": "image/jpeg", "webp": "image/webp"}[path.rsplit(".", 1)[1].lower()]

def read_one(client, path):
    data = base64.standard_b64encode(open(path, "rb").read()).decode()
    resp = client.beta.messages.create(
        model="claude-opus-5-5",
        max_tokens=4000,
        betas=["server-side-fallback-2026-07-01"],
        fallbacks="default",
        system=SYSTEM,
        output_config={"effort": "medium", "format": {"type": "json_schema", "schema": SCHEMA}},
        messages=[{"role": "user", "content": [
            {"type": "image", "source": {"type": "base64", "media_type": media_type(path), "data": data}},
            {"type": "text", "text": "Classe ce cliché."},
        ]}],
    )
    if resp.stop_reason == "refusal":
        raise RuntimeError(f"refus : {resp.stop_details}")
    out = json.loads(next(b.text for b in resp.content if b.type == "text"))
    if out["adversaire"] == "aucun": out["adversaire"] = None
    if out["pose"] == "aucune": out["pose"] = None
    return out

if __name__ == "__main__":
    lect = json.load(open(OUT, encoding="utf-8")) if os.path.exists(OUT) else {}
    client = anthropic.Anthropic()
    for p in sorted(glob.glob(f"{DIR}/*.png") + glob.glob(f"{DIR}/*.jpg") + glob.glob(f"{DIR}/*.webp")):
        name = os.path.splitext(os.path.basename(p))[0]
        if name in lect and "--tout" not in sys.argv: continue
        try:
            lect[name] = read_one(client, p)
            print(name, "->", lect[name]["action"], lect[name]["emotion"], lect[name]["adversaire"])
        except anthropic.RateLimitError:
            print(name, ": limite de débit, relancer plus tard"); break
        except (anthropic.APIStatusError, anthropic.APIConnectionError, RuntimeError) as e:
            print(name, ": échec", e)
    lect["_source"] = "Lecture Claude Opus 5.5 via read_photos.py"
    json.dump(lect, open(OUT, "w", encoding="utf-8"), ensure_ascii=False, indent=2)
