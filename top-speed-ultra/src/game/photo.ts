// Only alive while framing a shot. The existing camera and framebuffer are reused.
import { Vector3, type Object3D, type PerspectiveCamera } from 'three';

const UP = new Vector3(), AT = new Vector3();

export class PhotoRig {
  azimuth = 0.72;
  height = 1.5;
  distance = 7;
  slide = 0;
  lift = 0;
  readonly restore: () => void;

  constructor(camera: PerspectiveCamera) {
    if (camera.aspect < .95) this.distance = 9.8;
    const p = camera.position.clone(), q = camera.quaternion.clone(), fov = camera.fov;
    this.restore = () => {
      camera.position.copy(p); camera.quaternion.copy(q);
      camera.fov = fov; camera.updateProjectionMatrix();
    };
  }

  /** `deck`: the car stands on something that may be steep or upside down (Pursuit's ribbon): the camera goes round it on its own
   *  deck, over it whichever way up that is, and higher the further off (the deck curves up behind the car) */
  frame(camera: PerspectiveCamera, car: Vector3, heading: number, deck: Object3D | null = null) {
    if (deck) {
      const x = Math.sin(this.azimuth), z = Math.cos(this.azimuth), h = Math.max(this.height, 0.5 + this.distance * this.distance / 200);
      camera.position.set(-z * this.slide - x * this.distance, h, x * this.slide - z * this.distance).applyQuaternion(deck.quaternion).add(car);
      AT.set(-z * this.slide, 0.78 + this.lift, x * this.slide).applyQuaternion(deck.quaternion).add(car);
      UP.copy(camera.up); camera.up.set(0, 1, 0).applyQuaternion(deck.quaternion); camera.lookAt(AT); camera.up.copy(UP);
      camera.fov = camera.aspect < 0.95 ? 64 : 43;
      camera.updateProjectionMatrix();
      return;
    }
    const a = this.azimuth + heading, x = Math.sin(a), z = Math.cos(a);
    const cx = car.x + z * this.slide, cz = car.z - x * this.slide;
    camera.position.set(cx + x * this.distance, car.y + this.height, cz + z * this.distance);
    camera.lookAt(cx, car.y + 0.78 + this.lift, cz);
    camera.fov = camera.aspect < 0.95 ? 64 : 43;
    camera.updateProjectionMatrix();
  }
}
