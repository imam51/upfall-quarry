// Keyboard and mouse plumbing: pointer lock, WASD, hotbar keys, wheel, and the
// F key that flips gravity. The game polls `keys` and drains the mouse deltas.
export class Input {
  constructor(canvas, handlers = {}) {
    this.canvas = canvas;
    this.handlers = handlers;
    this.keys = new Set();
    this.dx = 0;
    this.dy = 0;
    this.jumpBuffer = 0;
    this.locked = false;

    window.addEventListener('keydown', (event) => {
      if (event.code === 'Space') this.jumpBuffer = 0.16;
      this.keys.add(event.code);
      if (event.repeat) return;
      if (event.code === 'KeyF') this.handlers.flip?.();
      const digit = /^Digit([1-5])$/.exec(event.code);
      if (digit) this.handlers.select?.(Number(digit[1]) - 1);
      if (event.code === 'Escape') this.handlers.escape?.();
    });

    window.addEventListener('keyup', (event) => {
      this.keys.delete(event.code);
    });

    window.addEventListener('blur', () => this.keys.clear());

    canvas.addEventListener('mousedown', (event) => {
      if (!this.locked) return;
      if (event.button === 0) this.handlers.mine?.();
      if (event.button === 2) this.handlers.place?.();
    });

    canvas.addEventListener('contextmenu', (event) => event.preventDefault());

    canvas.addEventListener(
      'wheel',
      (event) => {
        if (!this.locked) return;
        event.preventDefault();
        this.handlers.scroll?.(Math.sign(event.deltaY));
      },
      { passive: false },
    );

    document.addEventListener('mousemove', (event) => {
      if (!this.locked) return;
      this.dx += event.movementX || 0;
      this.dy += event.movementY || 0;
    });

    document.addEventListener('pointerlockchange', () => {
      this.locked = document.pointerLockElement === canvas;
      this.handlers.lockChange?.(this.locked);
    });
  }

  lock() {
    if (document.pointerLockElement === this.canvas) return;
    const request = this.canvas.requestPointerLock?.();
    if (request && typeof request.catch === 'function') request.catch(() => {});
  }

  unlock() {
    if (document.pointerLockElement) document.exitPointerLock?.();
  }

  /** Movement wish in camera space: forward/back and strafe, already normalised. */
  wish(forward, right) {
    let x = 0;
    let z = 0;
    if (this.keys.has('KeyW') || this.keys.has('ArrowUp')) z += 1;
    if (this.keys.has('KeyS') || this.keys.has('ArrowDown')) z -= 1;
    if (this.keys.has('KeyD') || this.keys.has('ArrowRight')) x += 1;
    if (this.keys.has('KeyA') || this.keys.has('ArrowLeft')) x -= 1;
    const wx = forward.x * z + right.x * x;
    const wz = forward.z * z + right.z * x;
    const len = Math.hypot(wx, wz);
    if (len < 1e-4) return { x: 0, z: 0, moving: false };
    return { x: wx / len, z: wz / len, moving: true };
  }

  consumeJump(dt) {
    this.jumpBuffer = Math.max(0, this.jumpBuffer - dt);
    if (this.jumpBuffer > 0) {
      this.jumpBuffer = 0;
      return true;
    }
    return false;
  }

  consumeMouse() {
    const out = { dx: this.dx, dy: this.dy };
    this.dx = 0;
    this.dy = 0;
    return out;
  }

  clearKeys() {
    this.keys.clear();
    this.jumpBuffer = 0;
  }
}
