// 以玩家為中心的固定格網，每 tick 用計數排序重建。格外的物件會夾到邊緣格（仍以距離再檢查）。
export class SpatialHash {
  constructor(cell = 64, dim = 64) {
    this.cell = cell;
    this.dim = dim;
    this.start = new Int32Array(dim * dim + 1);
    this.fill = new Int32Array(dim * dim);
    this.idx = new Int32Array(4096);
    this.sorted = [];
    this.ox = 0;
    this.oy = 0;
  }

  cellOf(x, y) {
    const d = this.dim;
    let cx = Math.floor((x - this.ox) / this.cell);
    let cy = Math.floor((y - this.oy) / this.cell);
    if (cx < 0) cx = 0; else if (cx >= d) cx = d - 1;
    if (cy < 0) cy = 0; else if (cy >= d) cy = d - 1;
    return cy * d + cx;
  }

  build(list, centerX, centerY) {
    const half = (this.dim * this.cell) / 2;
    this.ox = centerX - half;
    this.oy = centerY - half;
    const n = list.length;
    if (this.idx.length < n) this.idx = new Int32Array(n * 2);
    const start = this.start;
    start.fill(0);
    for (let i = 0; i < n; i++) {
      const e = list[i];
      if (!e.alive) { this.idx[i] = -1; continue; }
      const c = this.cellOf(e.x, e.y);
      this.idx[i] = c;
      start[c + 1]++;
    }
    for (let c = 0; c < this.dim * this.dim; c++) start[c + 1] += start[c];
    this.fill.set(start.subarray(0, this.dim * this.dim));
    const sorted = this.sorted;
    sorted.length = start[this.dim * this.dim];
    for (let i = 0; i < n; i++) {
      const c = this.idx[i];
      if (c < 0) continue;
      sorted[this.fill[c]++] = list[i];
    }
  }

  // 把可能在 (x,y) 半徑 r 內的物件放進 out，呼叫者要再檢查距離
  query(x, y, r, out) {
    out.length = 0;
    const d = this.dim, cs = this.cell;
    let x0 = Math.floor((x - r - this.ox) / cs), x1 = Math.floor((x + r - this.ox) / cs);
    let y0 = Math.floor((y - r - this.oy) / cs), y1 = Math.floor((y + r - this.oy) / cs);
    if (x0 < 0) x0 = 0; if (y0 < 0) y0 = 0;
    if (x1 >= d) x1 = d - 1; if (y1 >= d) y1 = d - 1;
    for (let cy = y0; cy <= y1; cy++) {
      for (let cx = x0; cx <= x1; cx++) {
        const c = cy * d + cx;
        for (let k = this.start[c], e = this.start[c + 1]; k < e; k++) out.push(this.sorted[k]);
      }
    }
    return out;
  }
}
