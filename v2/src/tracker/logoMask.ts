/**
 * Un masque à la forme du logo, tiré de sa carte de distance (la même texture que le shader) :
 * opaque dans le logo, transparent autour. Le tracker s'en sert pour passer « derrière » le logo.
 * Le seuil est un peu plus large que le contour, pour couvrir le flou et le léger flottement du logo.
 */
export async function createLogoMask(url = '/textures/logo_sdf.png', resolution = 256): Promise<string> {
  const image = new Image();
  image.src = url;
  await image.decode();

  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = resolution;
  const context = canvas.getContext('2d', { willReadFrequently: true });
  if (!context) return '';
  context.drawImage(image, 0, 0, resolution, resolution);
  const pixels = context.getImageData(0, 0, resolution, resolution);
  const data = pixels.data;
  for (let i = 0; i < data.length; i += 4) {
    const d = data[i] / 255;
    const inside = Math.min(1, Math.max(0, (d - 0.3) / 0.12));
    data[i] = data[i + 1] = data[i + 2] = 0;
    data[i + 3] = Math.round(inside * inside * (3 - 2 * inside) * 255);
  }
  context.putImageData(pixels, 0, 0);
  return canvas.toDataURL('image/png');
}
