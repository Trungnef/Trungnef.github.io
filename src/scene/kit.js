// What the forms are built with: sizes, noise, easing, lines of type and turning.

export const TILE = 30; // height of a tile
export const GAP = 5;
export const LINE = TILE + GAP;
export const TAU = Math.PI * 2;

// Repeatable noise in 0..1.
export const noise = (i, salt = 0) => {
  const s = Math.sin(i * 127.1 + salt * 311.7) * 43758.5453;
  return s - Math.floor(s);
};
export const mod = (value, size) => ((value % size) + size) % size;
export const smooth = (from, to, value) => {
  const x = Math.min(Math.max((value - from) / (to - from), 0), 1);
  return x * x * (3 - 2 * x);
};
// 1 at 0, falling to 0 at a distance of 1.
export const bump = (distance) => Math.max(1 - distance * distance, 0) ** 2;

export const createTile = () => ({
  x: 0, y: 0, z: 0, // the middle of the tile
  tx: 1, ty: 0, tz: 0, // along its text
  nx: 0, ny: 0, nz: 1, // out of its face
  w: 0, h: 0, // size; 0 hides it
  bulk: 0, // how thick and round it is, for tiles that are larger than others
  glow: 0, // 0 is graphite, 1 is white
  plain: false, // without its text
  fade: 0, // how much of it is lost in the dark
});

// Sets tiles in lines of the given lengths, one after another, like type on a
// page. Each full line is stretched a little so that it ends exactly on time.
export function typeset(widths, lengths, first = 0) {
  const at = new Float32Array(widths.length);
  const line = new Int16Array(widths.length).fill(-1);
  const fit = new Float32Array(widths.length).fill(1);
  let i = first;
  lengths.forEach((length, l) => {
    const start = i;
    let x = 0;
    for (; i < widths.length && x + widths[i] / 2 < length; i++) {
      at[i] = x + widths[i] / 2;
      line[i] = l;
      x += widths[i] + GAP;
    }
    if (i === widths.length) return;
    for (let j = start; j < i; j++) {
      fit[j] = length / x;
      at[j] *= fit[j];
    }
  });
  return { at, line, fit, end: i };
}

// Turns a whole shape: about its own upright axis first, then tilts it.
export function createTurn() {
  const m = new Float64Array(9);
  const turned = (x, y, z, row) => m[row] * x + m[row + 1] * y + m[row + 2] * z;
  return {
    m, // the rows of the turn, one after another
    set(x, y, z = 0) {
      const [a, b, c, d, e, f] = [Math.cos(x), Math.sin(x), Math.cos(y), Math.sin(y), Math.cos(z), Math.sin(z)];
      m.set([c * e, -c * f, d, a * f + b * e * d, a * e - b * f * d, -b * c, b * f - a * e * d, b * e + a * f * d, a * c]);
    },
    apply(o) {
      const { x, y, z, tx, ty, tz, nx, ny, nz } = o;
      o.x = turned(x, y, z, 0); o.y = turned(x, y, z, 3); o.z = turned(x, y, z, 6);
      o.tx = turned(tx, ty, tz, 0); o.ty = turned(tx, ty, tz, 3); o.tz = turned(tx, ty, tz, 6);
      o.nx = turned(nx, ny, nz, 0); o.ny = turned(nx, ny, nz, 3); o.nz = turned(nx, ny, nz, 6);
    },
  };
}

export const lines = (count, length) => new Array(count).fill(length);
export const hide = (o) => {
  o.w = o.h = 0;
};

// How the reader turns the forms, in radians: by scrolling past them and by pointing
// or dragging. The stage sets it before each form is drawn.
export const view = { yaw: 0, pitch: 0 };
