// The battle camera (ai/plan_0.md, "3D that matters"): it looks down at about 55° and fits the whole map in the free part of the
// screen (the HUD's insets left out), in portrait or landscape. In portrait it turns 90° so the map's long side runs up the screen.
// Pinch and wheel zoom from the whole map to 2.6× closer, dragging pans within the map, a small turn (±30°) is allowed, and ⌖ resets.
// The fit is worked out every frame from the smoothed angles, so turning the phone mid-battle refits without a wrong scale.
import { PerspectiveCamera, Vector3, Raycaster, Vector2, Plane } from 'three';

const DEG = Math.PI / 180;
const v = new Vector3(), right = new Vector3(), up = new Vector3(), fwd = new Vector3();

export class CameraRig {
  constructor() {
    this.camera = new PerspectiveCamera(36, 1, 0.5, 500);
    this.bounds = { minX: -30, maxX: 30, minZ: -18, maxZ: 18, minY: 0, maxY: 4 };
    this.pitch = 55 * DEG;
    this.width = 1; this.height = 1;
    this.insets = { top: 0, right: 0, bottom: 0, left: 0 };
    this.zoom = 1; this.zoomTo = 1;
    this.userYaw = 0; this.userYawTo = 0;
    this.yaw = 0; this.yawTo = 0;
    this.pan = { x: 0, z: 0 }; this.panTo = { x: 0, z: 0 };
    this.maxZoom = 2.6;
    this.raycaster = new Raycaster();
    this.settled = true;
    this.shake = 0;
  }

  get portrait() { return this.height > this.width * 1.05; }

  setBounds(b) { this.bounds = { ...this.bounds, ...b }; }

  setViewport(w, h, insets = this.insets) {
    this.width = w; this.height = h; this.insets = insets;
    this.camera.aspect = w / h;
    this.yawTo = this.portrait ? Math.PI / 2 : 0;
  }

  resetView() { this.zoomTo = 1; this.userYawTo = 0; this.panTo = { x: 0, z: 0 }; }

  /** Snaps to the targets (no easing): after a rotation, tests, the first frame */
  snap() { this.zoom = this.zoomTo; this.userYaw = this.userYawTo; this.yaw = this.yawTo; this.pan = { ...this.panTo }; this.update(0); }

  update(dt) {
    const k = dt ? 1 - Math.exp(-dt * 7) : 1;
    let dy = this.yawTo - this.yaw;
    this.yaw += dy * k;
    this.userYaw += (this.userYawTo - this.userYaw) * k;
    this.zoom += (this.zoomTo - this.zoom) * k;
    this.pan.x += (this.panTo.x - this.pan.x) * k;
    this.pan.z += (this.panTo.z - this.pan.z) * k;
    this.settled = Math.abs(dy) < 1e-3 && Math.abs(this.zoomTo - this.zoom) < 1e-3 && Math.abs(this.panTo.x - this.pan.x) < 0.01 && Math.abs(this.panTo.z - this.pan.z) < 0.01;
    this.place(this.yaw + this.userYaw, this.zoom, this.pan);
    if (this.shake > 0) {
      const s = this.shake * 0.25;
      this.camera.position.x += (Math.random() - 0.5) * s;
      this.camera.position.y += (Math.random() - 0.5) * s;
      this.shake = Math.max(0, this.shake - dt * 3);
    }
  }

  /** Places the camera: the fit for this yaw, then the zoom and pan */
  place(yaw, zoom, pan) {
    const b = this.bounds;
    const cam = this.camera;
    const corners = [];
    for (const x of [b.minX, b.maxX]) for (const y of [b.minY, b.maxY]) for (const z of [b.minZ, b.maxZ]) corners.push(new Vector3(x, y, z));
    const target = new Vector3((b.minX + b.maxX) / 2, (b.minY + b.maxY) / 2, (b.minZ + b.maxZ) / 2);
    const dir = new Vector3(-Math.sin(yaw) * Math.cos(this.pitch), -Math.sin(this.pitch), -Math.cos(yaw) * Math.cos(this.pitch));
    const W = this.width, H = this.height, ins = this.insets;
    const fx0 = -1 + (2 * ins.left) / W, fx1 = 1 - (2 * ins.right) / W;
    const fy0 = -1 + (2 * ins.bottom) / H, fy1 = 1 - (2 * ins.top) / H;
    cam.aspect = W / H;
    cam.updateProjectionMatrix();
    const extents = (dist) => {
      cam.position.copy(target).addScaledVector(dir, -dist);
      cam.lookAt(target);
      cam.updateMatrixWorld();
      let x0 = Infinity, x1 = -Infinity, y0 = Infinity, y1 = -Infinity;
      for (const c of corners) {
        v.copy(c).project(cam);
        x0 = Math.min(x0, v.x); x1 = Math.max(x1, v.x); y0 = Math.min(y0, v.y); y1 = Math.max(y1, v.y);
      }
      return { x0, x1, y0, y1 };
    };
    // the distance at which the map fits the free rectangle
    let lo = 5, hi = 400;
    for (let i = 0; i < 26; i++) {
      const mid = (lo + hi) / 2;
      const e = extents(mid);
      // a hair of margin, so the centring below (which is approximate in perspective) can't push a corner out
      if (e.x1 - e.x0 <= (fx1 - fx0) * 0.985 && e.y1 - e.y0 <= (fy1 - fy0) * 0.985) hi = mid; else lo = mid;
    }
    let dist = hi;
    // centre it in the free rectangle: move the target across the view
    for (let pass = 0; pass < 3; pass++) {
      const e = extents(dist);
      const dx = (fx0 + fx1) / 2 - (e.x0 + e.x1) / 2, dyN = (fy0 + fy1) / 2 - (e.y0 + e.y1) / 2;
      const halfH = Math.tan((cam.fov * DEG) / 2) * dist, halfW = halfH * cam.aspect;
      right.setFromMatrixColumn(cam.matrixWorld, 0);
      up.setFromMatrixColumn(cam.matrixWorld, 1);
      target.addScaledVector(right, -dx * halfW).addScaledVector(up, -dyN * halfH);
    }
    this.fitDist = dist;
    // zoom and pan
    dist /= zoom;
    target.x += pan.x;
    target.z += pan.z;
    cam.position.copy(target).addScaledVector(dir, -dist);
    cam.lookAt(target);
    cam.updateMatrixWorld();
    this.target = target;
    this.dist = dist;
  }

  /** The world units one screen pixel covers at the target */
  worldPerPx() { return (2 * Math.tan((this.camera.fov * DEG) / 2) * this.dist) / this.height; }

  /** Clamps the pan so the view stays over the map */
  clampPan() {
    const b = this.bounds;
    const room = 1 - 1 / Math.max(1, this.zoomTo);
    const mx = ((b.maxX - b.minX) / 2) * room + 2, mz = ((b.maxZ - b.minZ) / 2) * room + 2;
    this.panTo.x = Math.max(-mx, Math.min(mx, this.panTo.x));
    this.panTo.z = Math.max(-mz, Math.min(mz, this.panTo.z));
    if (this.zoomTo <= 1.001) { this.panTo.x = 0; this.panTo.z = 0; }
  }

  /** The ray under a screen point (CSS px) */
  ray(x, y) {
    this.raycaster.setFromCamera(new Vector2((x / this.width) * 2 - 1, -(y / this.height) * 2 + 1), this.camera);
    return this.raycaster.ray;
  }

  /** Where a screen point meets the plane y = h */
  groundAt(x, y, h = 0) {
    const r = this.ray(x, y);
    const p = new Vector3();
    return r.intersectPlane(new Plane(new Vector3(0, 1, 0), -h), p) ? p : null;
  }

  /** Zooms by a factor about a screen point, keeping the ground under it still */
  zoomAt(factor, x, y) {
    const before = this.groundAt(x, y, 1);
    this.zoomTo = Math.max(1, Math.min(this.maxZoom, this.zoomTo * factor));
    if (before) {
      // where that point would be after the zoom, with the current pan: move the pan by the difference
      const saved = { zoom: this.zoom, pan: { ...this.pan } };
      this.place(this.yaw + this.userYaw, this.zoomTo, this.panTo);
      const after = this.groundAt(x, y, 1);
      if (after) { this.panTo.x += before.x - after.x; this.panTo.z += before.z - after.z; }
      this.place(this.yaw + this.userYaw, saved.zoom, saved.pan);
    }
    this.clampPan();
  }

  /** Pans by a screen drag (CSS px) */
  panBy(dx, dy) {
    const k = this.worldPerPx();
    fwd.set(-Math.sin(this.yaw + this.userYaw), 0, -Math.cos(this.yaw + this.userYaw));
    right.set(-fwd.z, 0, fwd.x);
    this.panTo.x -= (right.x * dx - fwd.x * dy * 1.2) * k;
    this.panTo.z -= (right.z * dx - fwd.z * dy * 1.2) * k;
    this.clampPan();
  }

  turnBy(dYaw) { this.userYawTo = Math.max(-30 * DEG, Math.min(30 * DEG, this.userYawTo + dYaw)); }
}
