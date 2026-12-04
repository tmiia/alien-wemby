import { OrthographicCamera } from 'three';

/**
 * Caméra orthographique fixe. Tout est dessiné par des quads plein écran,
 * elle sert seulement à satisfaire le moteur de rendu.
 */
export default class Camera {
  readonly instance = new OrthographicCamera(-1, 1, 1, -1, 0, 1);
}
