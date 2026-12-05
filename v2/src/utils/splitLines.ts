/**
 * Découpe un texte en ses lignes telles qu'elles s'affichent (selon la largeur de l'écran) :
 * chaque ligne devient un masque (`.line`, qui coupe ce qui dépasse) contenant la ligne elle-même (`.line-inner`),
 * qu'on peut faire monter de derrière le masque. À refaire quand la largeur change.
 * Le texte complet reste lisible par les lecteurs d'écran (aria-label), les lignes leur sont cachées.
 *
 * @returns les lignes (`.line-inner`), de haut en bas
 */
export function splitLines(el: HTMLElement, text: string): HTMLElement[] {
  el.setAttribute('aria-label', text);

  // 1. chaque mot dans un span, pour lire à quelle hauteur il tombe
  const words = text.split(/\s+/).filter(Boolean);
  el.replaceChildren(
    ...words.flatMap((word, i) => {
      const span = document.createElement('span');
      span.textContent = word;
      return i ? [document.createTextNode(' '), span] : [span];
    }),
  );
  const lines: string[][] = [];
  let top = Number.NaN;
  for (const span of el.querySelectorAll('span')) {
    if (span.offsetTop !== top) {
      lines.push([]);
      top = span.offsetTop;
    }
    lines[lines.length - 1].push(span.textContent ?? '');
  }

  // 2. une ligne = un masque et son contenu
  const inners = lines.map((line) => {
    const inner = document.createElement('span');
    inner.className = 'line-inner';
    inner.textContent = line.join(' ');
    return inner;
  });
  el.replaceChildren(
    ...inners.map((inner) => {
      const mask = document.createElement('span');
      mask.className = 'line';
      mask.setAttribute('aria-hidden', 'true');
      mask.append(inner);
      return mask;
    }),
  );
  return inners;
}
