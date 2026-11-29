/* ==========================================================================
   spatial.js — Zero-Allocation Linked-List Spatial Hash Grid
   Enables O(1) broadphase queries for 200+ enemies, 400+ bullets, and AoE
   blasts with zero per-frame garbage collection (Pixel Toybox craft).
   ========================================================================== */

window.NTR = window.NTR || {};

window.NTR.SpatialGrid = class SpatialGrid {
  constructor(width, height, cellSize = 32, maxNodes = 4096) {
    this.width = width;
    this.height = height;
    this.cellSize = cellSize;
    this.invCell = 1 / cellSize;
    this.cols = Math.ceil(width / cellSize);
    this.rows = Math.ceil(height / cellSize);
    this.numCells = this.cols * this.rows;

    this.cellHead = new Int32Array(this.numCells);
    this.nodeItem = new Int32Array(maxNodes);
    this.nodeNext = new Int32Array(maxNodes);
    this.stamp = new Int32Array(maxNodes);
    this.nodeCount = 0;
    this.queryTick = 1;
    this.items = [];
    this.clear();
  }

  clear() {
    this.cellHead.fill(-1);
    this.nodeCount = 0;
    this.items.length = 0;
  }

  insert(item, x, y, r) {
    const idx = this.items.length;
    this.items.push(item);

    const minC = Math.max(0, Math.floor((x - r) * this.invCell));
    const maxC = Math.min(this.cols - 1, Math.floor((x + r) * this.invCell));
    const minR = Math.max(0, Math.floor((y - r) * this.invCell));
    const maxR = Math.min(this.rows - 1, Math.floor((y + r) * this.invCell));

    for (let row = minR; row <= maxR; row++) {
      const rowOff = row * this.cols;
      for (let col = minC; col <= maxC; col++) {
        if (this.nodeCount >= this.nodeItem.length) return idx;
        const cell = rowOff + col;
        const n = this.nodeCount++;
        this.nodeItem[n] = idx;
        this.nodeNext[n] = this.cellHead[cell];
        this.cellHead[cell] = n;
      }
    }
    return idx;
  }

  query(x, y, r, callback) {
    const tick = ++this.queryTick;
    if (tick > 2000000000) {
      this.stamp.fill(0);
      this.queryTick = 1;
    }

    const minC = Math.max(0, Math.floor((x - r) * this.invCell));
    const maxC = Math.min(this.cols - 1, Math.floor((x + r) * this.invCell));
    const minR = Math.max(0, Math.floor((y - r) * this.invCell));
    const maxR = Math.min(this.rows - 1, Math.floor((y + r) * this.invCell));

    const items = this.items;
    for (let row = minR; row <= maxR; row++) {
      const rowOff = row * this.cols;
      for (let col = minC; col <= maxC; col++) {
        let n = this.cellHead[rowOff + col];
        while (n !== -1) {
          const itemIdx = this.nodeItem[n];
          if (this.stamp[itemIdx] !== tick) {
            this.stamp[itemIdx] = tick;
            if (callback(items[itemIdx]) === true) return;
          }
          n = this.nodeNext[n];
        }
      }
    }
  }
};
