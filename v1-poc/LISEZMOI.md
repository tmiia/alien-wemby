# ALIEN — v1 (POC)

Première version de l'expérience « Dossier W-01 » : terminal CRT Three.js, modèle « humain », cartes à collectionner.

- `alien/` : le site (ouvrir avec `python -m http.server 8051 --directory alien`, puis http://localhost:8051/#cartes).
- `fetch_*.py` : récupération des données NBA (nba_api) dans `data/`.
- `anomaly_*.py`, `twoway.py` : le modèle humain (xFG, contres attendus, probabilité deux sens).
- `export_experience.py` : écrit `alien/data.js` (83 cartes, classes I à V, pose dominante).
- `read_photos.py` → `prepare_images.py --match` → `match_photos.py` : lecture IA des photos, détourage, attribution d'un cliché à chaque carte.

Toutes les commandes se lancent depuis ce dossier (`v1-poc/`).
