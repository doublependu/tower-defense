// The battle camera fits the whole map in the free part of the screen, in landscape and portrait (ai/plan_0.md, "3D that matters").
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { Vector3 } from 'three';
import { CameraRig } from '../src/render/camera.js';

function fits(w, h, insets) {
  const rig = new CameraRig();
  rig.setBounds({ minX: -30, maxX: 30, minZ: -18, maxZ: 18, minY: -0.5, maxY: 5 });
  rig.setViewport(w, h, insets);
  rig.snap();
  const fx0 = -1 + (2 * insets.left) / w - 1e-3, fx1 = 1 - (2 * insets.right) / w + 1e-3;
  const fy0 = -1 + (2 * insets.bottom) / h - 1e-3, fy1 = 1 - (2 * insets.top) / h + 1e-3;
  let x0 = 9, x1 = -9, y0 = 9, y1 = -9;
  for (const x of [-30, 30]) for (const y of [-0.5, 5]) for (const z of [-18, 18]) {
    const v = new Vector3(x, y, z).project(rig.camera);
    x0 = Math.min(x0, v.x); x1 = Math.max(x1, v.x); y0 = Math.min(y0, v.y); y1 = Math.max(y1, v.y);
  }
  assert.ok(x0 >= fx0 && x1 <= fx1 && y0 >= fy0 && y1 <= fy1, `${w}×${h}: ${[x0, x1, y0, y1].map((n) => n.toFixed(3))}`);
  // and it fills the free space along one side
  assert.ok(x1 - x0 > (fx1 - fx0) * 0.9 || y1 - y0 > (fy1 - fy0) * 0.9, `${w}×${h} fills the space`);
  return rig;
}

test('the map fits a landscape screen beside the tray', () => { fits(1280, 720, { top: 56, right: 90, bottom: 8, left: 8 }); });
test('the map fits a portrait phone above the tray, turned', () => {
  const rig = fits(390, 844, { top: 50, right: 8, bottom: 90, left: 8 });
  assert.ok(Math.abs(rig.yaw - Math.PI / 2) < 1e-6);
});
test('the map fits a short landscape phone', () => { fits(844, 390, { top: 48, right: 84, bottom: 8, left: 8 }); });
test('zoom is clamped and the pan stays over the map', () => {
  const rig = new CameraRig();
  rig.setViewport(1280, 720, { top: 0, right: 0, bottom: 0, left: 0 });
  rig.snap();
  rig.zoomAt(100, 640, 360);
  assert.equal(rig.zoomTo, rig.maxZoom);
  rig.panBy(1e5, 1e5);
  assert.ok(Math.abs(rig.panTo.x) < 40 && Math.abs(rig.panTo.z) < 30);
  rig.zoomAt(0.001, 640, 360);
  assert.equal(rig.zoomTo, 1);
  assert.deepEqual(rig.panTo, { x: 0, z: 0 });
});
