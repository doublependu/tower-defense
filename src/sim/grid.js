// A spatial hash on the ground plane for "which balloons are near here", rebuilt every step.
export class Grid {
  constructor(x0, z0, x1, z1, cell = 3) {
    this.x0 = x0; this.z0 = z0; this.cell = cell;
    this.nx = Math.ceil((x1 - x0) / cell) + 1;
    this.nz = Math.ceil((z1 - z0) / cell) + 1;
    this.cells = Array.from({ length: this.nx * this.nz }, () => []);
    this.used = [];
  }

  clear() {
    for (const c of this.used) this.cells[c].length = 0;
    this.used.length = 0;
  }

  insert(b) {
    const i = Math.max(0, Math.min(this.nx - 1, Math.floor((b.x - this.x0) / this.cell)));
    const j = Math.max(0, Math.min(this.nz - 1, Math.floor((b.z - this.z0) / this.cell)));
    const c = j * this.nx + i;
    const list = this.cells[c];
    if (!list.length) this.used.push(c);
    list.push(b);
  }

  /** Calls fn(b) for every balloon in the cells that touch the circle (x, z, r): the caller checks the distance */
  each(x, z, r, fn) {
    const i0 = Math.max(0, Math.floor((x - r - this.x0) / this.cell)), i1 = Math.min(this.nx - 1, Math.floor((x + r - this.x0) / this.cell));
    const j0 = Math.max(0, Math.floor((z - r - this.z0) / this.cell)), j1 = Math.min(this.nz - 1, Math.floor((z + r - this.z0) / this.cell));
    for (let j = j0; j <= j1; j++) {
      for (let i = i0; i <= i1; i++) {
        const list = this.cells[j * this.nx + i];
        for (let k = 0; k < list.length; k++) fn(list[k]);
      }
    }
  }
}
