(function (root) {
  'use strict';
  class WashState {
    constructor(width = 160, height = 121) {
      this.width = width; this.height = height;
      this.mud = new Float32Array(width * height);
      this.silt = new Float32Array(width * height);
      this.grime = new Float32Array(width * height);
      this.foam = new Float32Array(width * height);
      this.radius = .14;
      this.reset();
    }
    reset() { this.mud.fill(1); this.silt.fill(1); this.grime.fill(1); this.foam.fill(0); this.complete = false; }
    toolRadius(tool) { return tool === 'foam' ? .12 : tool === 'brush' ? .10 : this.radius; }
    static opacity(value, layer) {
      // The untouched dirt is fully opaque. The woven design only emerges where rinsed.
      return Math.min(1, Math.max(0, layer === 'grime' ? value / .72 : Math.pow(value, .8)));
    }
    apply(x, y, amount = 1, radius = this.radius, tool = 'water') {
      const runoff = { mass: 0, darkness: 0 };
      if (this.complete || !['water','foam','brush'].includes(tool) || ![x, y, amount, radius].every(Number.isFinite) || amount <= 0 || radius <= 0) return runoff;
      const r = radius * this.width, cx = x * this.width, cy = y * this.height;
      for (let iy = Math.max(0, Math.floor(cy - r)); iy < Math.min(this.height, Math.ceil(cy + r)); iy++) {
        for (let ix = Math.max(0, Math.floor(cx - r)); ix < Math.min(this.width, Math.ceil(cx + r)); ix++) {
          const distance = Math.hypot(ix + .5 - cx, iy + .5 - cy) / r;
          if (distance >= 1) continue;
          const i = iy * this.width + ix;
          let effort = Math.min(1, (1 - distance) * 3) * amount;
          if (tool === 'foam') {
            this.foam[i] = Math.min(1, this.foam[i] + .16 * effort);
            continue;
          }
          const boost = 1 + this.foam[i] * (tool === 'brush' ? 3 : 1.3);
          const outerRate = (tool === 'brush' ? .075 : .16) * boost;
          const middleRate = (tool === 'brush' ? .14 : .20) * boost;
          const innerRate = (tool === 'brush' ? .095 : .14) * boost;
          const outer = Math.min(this.mud[i], effort * outerRate);
          this.mud[i] = Math.max(0, this.mud[i] - outer);
          const spent = effort;
          effort -= outer / outerRate;
          // Let the brown film linger between black mud and the gradually revealed weave.
          const middle = Math.min(this.silt[i], Math.max(0, effort) * middleRate);
          this.silt[i] = Math.max(0, this.silt[i] - middle);
          effort -= middle / middleRate;
          const inner = Math.min(this.grime[i], Math.max(0, effort) * innerRate);
          this.grime[i] = Math.max(0, this.grime[i] - inner);
          this.foam[i] = Math.max(0, this.foam[i] - spent * (tool === 'water' ? .15 : .018));
          runoff.mass += outer + middle + inner;
          runoff.darkness += outer + middle * .55 + inner * .28;
        }
      }
      if (runoff.mass) runoff.darkness /= runoff.mass;
      return runoff;
    }
    progress() {
      let dirt = 0;
      for (let i = 0; i < this.mud.length; i++) dirt += this.mud[i] * .28 + this.silt[i] * .22 + this.grime[i] * .5;
      return Math.max(0, Math.min(1, 1 - dirt / this.mud.length));
    }
    foamAmount() { return this.foam.reduce((sum, value) => sum + value, 0) / this.foam.length; }
    finishIfReady() {
      // Forgive a few missed specks instead of forcing a pixel hunt.
      if (this.progress() >= .94 && this.foamAmount() < .02) {
        this.mud.fill(0); this.silt.fill(0); this.grime.fill(0); this.foam.fill(0); this.complete = true;
      }
      return this.complete;
    }
  }
  if (typeof module !== 'undefined' && module.exports) module.exports = WashState;
  else root.WashState = WashState;
})(typeof window !== 'undefined' ? window : globalThis);
