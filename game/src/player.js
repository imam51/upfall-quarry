// First-person physics. `flipped` reverses the gravity vector, so the same
// walk/jump code drives the player across the lowland's grass and the hanging
// island's underside. The player is an axis-aligned box resolved one axis at a
// time, with one-block step-up so the chunky terrain never snags.
export const HALF_WIDTH = 0.3;
export const HALF_HEIGHT = 0.85;
const GRAVITY = 27;
const JUMP_SPEED = 8.6;
const WALK_SPEED = 5.6;
const AIR_SPEED = 5.1;

export class Player {
  constructor(world, spawn) {
    this.reset(world, spawn);
  }

  reset(world, spawn) {
    this.world = world;
    this.x = spawn.x;
    this.y = spawn.y;
    this.z = spawn.z;
    this.vx = 0;
    this.vy = 0;
    this.vz = 0;
    this.flipped = false;
    this.onGround = false;
    this.onGround = this.collides(world, this.x, this.y, this.z) ? false : this.groundProbe(world);
  }

  /** +1 when the player's head points at world +Y, -1 when they hang from a ceiling. */
  get up() {
    return this.flipped ? -1 : 1;
  }

  get gravityDir() {
    return this.flipped ? 1 : -1;
  }

  collides(world, x = this.x, y = this.y, z = this.z) {
    const x0 = Math.floor(x - HALF_WIDTH);
    const x1 = Math.floor(x + HALF_WIDTH);
    const y0 = Math.floor(y - HALF_HEIGHT + 0.002);
    const y1 = Math.floor(y + HALF_HEIGHT - 0.002);
    const z0 = Math.floor(z - HALF_WIDTH);
    const z1 = Math.floor(z + HALF_WIDTH);
    for (let bx = x0; bx <= x1; bx += 1) {
      for (let by = y0; by <= y1; by += 1) {
        for (let bz = z0; bz <= z1; bz += 1) {
          if (world.solid(bx, by, bz)) return true;
        }
      }
    }
    return false;
  }

  groundProbe(world) {
    return this.collides(world, this.x, this.y + this.gravityDir * 0.09, this.z);
  }

  update(dt, wish, jumpQueued, world) {
    this.world = world;
    const steps = Math.max(1, Math.min(8, Math.ceil(dt / 0.016)));
    const sdt = dt / steps;
    for (let i = 0; i < steps; i += 1) this.step(sdt, wish, jumpQueued && i === 0, world);
  }

  step(dt, wish, jump, world) {
    this.vy += this.gravityDir * GRAVITY * dt;
    this.vy = Math.max(-36, Math.min(36, this.vy));

    const speed = this.onGround ? WALK_SPEED : AIR_SPEED;
    const blend = 1 - Math.exp(-(this.onGround ? 17 : 6.5) * dt);
    this.vx += (wish.x * speed - this.vx) * blend;
    this.vz += (wish.z * speed - this.vz) * blend;

    this.moveHorizontal(world, 'x', this.vx * dt);
    this.moveHorizontal(world, 'z', this.vz * dt);

    const beforeY = this.y;
    this.y += this.vy * dt;
    if (this.collides(world, this.x, this.y, this.z)) {
      this.y = beforeY;
      this.vy = 0;
    }

    if (jump && this.onGround) {
      this.vy = this.up * JUMP_SPEED;
      this.onGround = false;
    }

    this.onGround = this.groundProbe(world) && Math.abs(this.vy) < 2.2;
  }

  moveHorizontal(world, axis, delta) {
    if (delta === 0) return;
    const before = this[axis];
    this[axis] += delta;
    if (!this.collides(world, this.x, this.y, this.z)) return;

    // Step up one block, the height of every ledge in the world.
    if (this.onGround) {
      const beforeY = this.y;
      this.y += 1.02;
      if (!this.collides(world, this.x, this.y, this.z)) return;
      this.y = beforeY;
    }

    this[axis] = before;
    if (axis === 'x') this.vx = 0;
    else this.vz = 0;
  }

  /** Eye position in world space, offset toward the player's own up. */
  eye() {
    return { x: this.x, y: this.y + this.up * 0.62, z: this.z };
  }
}
