// Only alive while framing a shot. The existing camera and framebuffer are reused.
import type { PerspectiveCamera, Vector3 } from 'three';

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

  frame(camera: PerspectiveCamera, car: Vector3, heading: number) {
    const a = this.azimuth + heading, x = Math.sin(a), z = Math.cos(a);
    const cx = car.x + z * this.slide, cz = car.z - x * this.slide;
    camera.position.set(cx + x * this.distance, car.y + this.height, cz + z * this.distance);
    camera.lookAt(cx, car.y + 0.78 + this.lift, cz);
    camera.fov = camera.aspect < 0.95 ? 64 : 43;
    camera.updateProjectionMatrix();
  }
}
