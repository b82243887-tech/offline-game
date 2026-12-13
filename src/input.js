// 輸入：浮動搖桿（手指按下的位置出現）+ WASD／方向鍵。輸出 {x, y}，y 向上為正。
const RADIUS = 56;

export class Input {
  constructor(surface) {
    this.keys = new Set();
    this.touch = null; // {id, ox, oy, x, y}
    this.vec = { x: 0, y: 0 };

    this.base = document.createElement('div');
    this.base.id = 'joy-base';
    this.knob = document.createElement('div');
    this.knob.id = 'joy-knob';
    this.base.appendChild(this.knob);
    document.body.appendChild(this.base);

    surface.addEventListener('pointerdown', (e) => {
      if (this.touch) return;
      this.touch = { id: e.pointerId, ox: e.clientX, oy: e.clientY, x: e.clientX, y: e.clientY };
      surface.setPointerCapture?.(e.pointerId);
      this.base.style.left = e.clientX + 'px';
      this.base.style.top = e.clientY + 'px';
      this.base.classList.add('on');
      this.updateKnob();
    });
    surface.addEventListener('pointermove', (e) => {
      if (!this.touch || e.pointerId !== this.touch.id) return;
      this.touch.x = e.clientX;
      this.touch.y = e.clientY;
      this.updateKnob();
    });
    const end = (e) => {
      if (!this.touch || e.pointerId !== this.touch.id) return;
      this.touch = null;
      this.base.classList.remove('on');
    };
    surface.addEventListener('pointerup', end);
    surface.addEventListener('pointercancel', end);
    window.addEventListener('keydown', (e) => this.keys.add(e.code));
    window.addEventListener('keyup', (e) => this.keys.delete(e.code));
    window.addEventListener('blur', () => { this.keys.clear(); this.touch = null; this.base.classList.remove('on'); });
  }

  updateKnob() {
    const t = this.touch;
    let dx = t.x - t.ox, dy = t.y - t.oy;
    const L = Math.hypot(dx, dy);
    if (L > RADIUS) { dx *= RADIUS / L; dy *= RADIUS / L; }
    this.knob.style.transform = `translate(${dx}px, ${dy}px)`;
  }

  read() {
    let x = 0, y = 0;
    const k = this.keys;
    if (k.has('KeyA') || k.has('ArrowLeft')) x -= 1;
    if (k.has('KeyD') || k.has('ArrowRight')) x += 1;
    if (k.has('KeyW') || k.has('ArrowUp')) y += 1;
    if (k.has('KeyS') || k.has('ArrowDown')) y -= 1;
    if (x || y) { const L = Math.hypot(x, y); x /= L; y /= L; }
    if (this.touch) {
      const dx = this.touch.x - this.touch.ox, dy = this.touch.y - this.touch.oy;
      const L = Math.hypot(dx, dy);
      if (L > 6) {
        const m = Math.min(1, L / RADIUS);
        x = (dx / L) * m;
        y = (-dy / L) * m;
      }
    }
    this.vec.x = x; this.vec.y = y;
    return this.vec;
  }

  reset() { this.touch = null; this.base.classList.remove('on'); }
}
