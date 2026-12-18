// Sends only the instances in use to the GPU: an instanced mesh is made for the most it will ever hold (1600 balloons, 900 quills),
// and re-sending all of it every frame is half a megabyte a frame, which a weak or software GPU stalls on. Nothing at all is sent for
// a mesh that was empty and still is.

/** Sets how many instances of `mesh` are drawn (the first n) and marks just those for upload */
export function showInstances(mesh, n) {
  const was = mesh.count;
  mesh.count = n;
  if (n === 0 && was === 0) return;
  const m = mesh.instanceMatrix;
  m.clearUpdateRanges();
  m.addUpdateRange(0, Math.max(1, n) * 16);
  m.needsUpdate = true;
  const c = mesh.instanceColor;
  if (c) {
    c.clearUpdateRanges();
    c.addUpdateRange(0, Math.max(1, n) * 3);
    c.needsUpdate = true;
  }
}
