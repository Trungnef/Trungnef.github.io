// The shapes the CV's tokens take around the page.
//
// `place(i, o)` puts tile `i` of a form into `o`: where it is, which way its text
// runs, which way its face looks, its size and how brightly it is lit. Units are
// those of a box `width` by `height`, centred on 0, y up and z towards the reader;
// the stage scales that box to the room the page gives it.

export const TILE = 30; // height of a tile
const GAP = 5;
const LINE = TILE + GAP;
const TAU = Math.PI * 2;

// Repeatable noise in 0..1.
export const noise = (i, salt = 0) => {
  const s = Math.sin(i * 127.1 + salt * 311.7) * 43758.5453;
  return s - Math.floor(s);
};
const mod = (value, size) => ((value % size) + size) % size;
const smooth = (from, to, value) => {
  const x = Math.min(Math.max((value - from) / (to - from), 0), 1);
  return x * x * (3 - 2 * x);
};
// 1 at 0, falling to 0 at a distance of 1.
const bump = (distance) => Math.max(1 - distance * distance, 0) ** 2;

export const createTile = () => ({
  x: 0, y: 0, z: 0, // the middle of the tile
  tx: 1, ty: 0, tz: 0, // along its text
  nx: 0, ny: 0, nz: 1, // out of its face
  w: 0, h: 0, // size; 0 hides it
  glow: 0, // 0 is graphite, 1 is white
  plain: false, // without its text
});

// Sets tiles in lines of the given lengths, one after another, like type on a
// page. Each full line is stretched a little so that it ends exactly on time.
function typeset(widths, lengths, first = 0) {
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
function createTurn() {
  const m = new Float64Array(9);
  const turned = (x, y, z, row) => m[row] * x + m[row + 1] * y + m[row + 2] * z;
  return {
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

// Where a smooth curve through b and c is at `t`, given the points before and after
// them (a centripetal Catmull-Rom spline, which never loops or overshoots).
function curveAt(a, b, c, d, t) {
  const gap = (p, q) => Math.max(Math.hypot(q[0] - p[0], q[1] - p[1], q[2] - p[2]) ** 0.5, 1e-4);
  const [ab, bc, cd] = [gap(a, b), gap(b, c), gap(c, d)];
  return b.map((_, k) => {
    const leave = ((b[k] - a[k]) / ab - (c[k] - a[k]) / (ab + bc) + (c[k] - b[k]) / bc) * bc;
    const arrive = ((c[k] - b[k]) / bc - (d[k] - b[k]) / (bc + cd) + (d[k] - c[k]) / cd) * bc;
    const [t2, t3] = [t * t, t * t * t];
    return b[k] * (2 * t3 - 3 * t2 + 1) + leave * (t3 - 2 * t2 + t) + c[k] * (3 * t2 - 2 * t3) + arrive * (t3 - t2);
  });
}

// A path for ribbons: position, direction and facing at evenly spaced points of a
// curve. `stops` are pairs of a point to pass and the way the ribbon faces there.
function createTrack(stops, closed = false) {
  const steps = 260;
  const fine = 24; // samples between two stops
  const points = stops.map(([point]) => point);
  const last = points.length - 1;
  const beyond = (end, next) => end.map((v, k) => 2 * v - next[k]);
  const pointAt = (i) => {
    if (closed) return points[mod(i, points.length)];
    return points[i] ?? (i < 0 ? beyond(points[0], points[1]) : beyond(points[last], points[last - 1]));
  };
  const spans = closed ? points.length : last;
  const samples = [];
  let length = 0;
  for (let i = 0; i <= spans * fine; i++) {
    const span = Math.min(Math.floor(i / fine), spans - 1);
    const at = curveAt(pointAt(span - 1), pointAt(span), pointAt(span + 1), pointAt(span + 2), i / fine - span);
    const before = samples[i - 1]?.at ?? at;
    length += Math.hypot(at[0] - before[0], at[1] - before[1], at[2] - before[2]);
    samples.push({ at, length });
  }

  const table = new Float32Array((steps + 1) * 10);
  for (let i = 0, k = 0; i <= steps; i++) {
    const goal = (length * i) / steps;
    while (k < samples.length - 2 && samples[k + 1].length < goal) k++;
    const [from, to] = [samples[k], samples[k + 1]];
    const f = (goal - from.length) / Math.max(to.length - from.length, 1e-6);
    const along = to.at.map((v, a) => v - from.at[a]);
    const size = Math.hypot(...along);
    const stop = (k + f) / fine;
    const [was, will] = [Math.floor(stop), Math.floor(stop) + 1].map((n) => stops[closed ? n % stops.length : Math.min(n, last)][1]);
    const turn = smooth(0, 1, stop - Math.floor(stop));
    const tangent = along.map((v) => v / size);
    const face = was.map((v, a) => v + (will[a] - v) * turn);
    const lean = face.reduce((sum, v, a) => sum + v * tangent[a], 0);
    const flat = face.map((v, a) => v - lean * tangent[a]);
    const norm = Math.hypot(...flat);
    table.set([...from.at.map((v, a) => v + along[a] * f), ...tangent, ...flat.map((v) => v / norm)], i * 10);
  }
  // How sharply it bends sideways: the turn of its direction, seen across the ribbon.
  for (let i = 0; i <= steps; i++) {
    const [before, after] = [Math.max(i - 1, 0), Math.min(i + 1, steps)];
    const [tx, ty, tz, nx, ny, nz] = table.subarray(i * 10 + 3);
    const [dx, dy, dz] = [3, 4, 5].map((k) => table[after * 10 + k] - table[before * 10 + k]);
    const turn = dx * (ny * tz - nz * ty) + dy * (nz * tx - nx * tz) + dz * (nx * ty - ny * tx);
    table[i * 10 + 9] = (turn * steps) / (length * (after - before));
  }
  return {
    length,
    // `across` moves sideways from the middle of the ribbon, towards its first line.
    // Returns how large tiles can be there: less than 1 where a bend leaves less room.
    place(u, across, o) {
      const at = Math.min(Math.max(u, 0), 1) * steps;
      const whole = Math.min(Math.floor(at), steps - 1);
      const i = whole * 10;
      const f = at - whole;
      const v = (k) => table[i + k] + (table[i + 10 + k] - table[i + k]) * f;
      o.tx = v(3); o.ty = v(4); o.tz = v(5);
      o.nx = v(6); o.ny = v(7); o.nz = v(8);
      o.x = v(0) + across * (o.ny * o.tz - o.nz * o.ty);
      o.y = v(1) + across * (o.nz * o.tx - o.nx * o.tz);
      o.z = v(2) + across * (o.nx * o.ty - o.ny * o.tx);
      return Math.min(Math.max(1 - across * v(9), 0.35), 1);
    },
  };
}

const lines = (count, length) => new Array(count).fill(length);
const hide = (o) => {
  o.w = o.h = 0;
};

/* ------------------------------------------------------------------- the forms */

// The hero: the whole CV on one ribbon that comes out of the distance, winds
// around the end of the name and runs past below it, readable, from right to left.
function createStream(widths) {
  const rows = 8;
  let total = 0;
  for (const width of widths) total += width + GAP;
  const length = total / rows;
  const set = typeset(widths, lines(rows, length));
  let track;
  let scale = 1;
  let shift = 0;
  let time = 0;
  return {
    width: 0, // in screen pixels already
    height: 0,
    resize(w, h) {
      const to = (x, y, z, face) => [[x * w, y * h, z], face];
      const stops =
        h > w
          ? [
              to(-0.95, -0.47, 260, [0, 0.55, 0.85]),
              to(-0.2, -0.42, 190, [0, 0.5, 0.87]),
              to(0.42, -0.3, 60, [0.1, 0.3, 0.95]),
              to(0.5, -0.08, -140, [0.9, 0.1, 0.45]),
              to(0.1, 0.1, -330, [0.1, 0.4, -0.9]),
              to(-0.5, 0.3, -700, [-0.2, 0.7, -0.7]),
              to(-0.2, 0.62, -1300, [0, 0.8, 0.5]),
              to(1.4, 0.95, -2300, [0, 0.6, 0.8]),
            ]
          : [
              to(-0.82, -0.47, 330, [0, 0.62, 0.8]),
              to(-0.3, -0.45, 250, [0, 0.58, 0.82]),
              to(0.16, -0.4, 170, [-0.05, 0.45, 0.9]),
              to(0.42, -0.2, 40, [0.55, 0.05, 0.85]),
              to(0.37, 0.06, -170, [0.75, 0.45, -0.3]),
              to(0.12, 0.2, -420, [0.1, 0.9, -0.4]),
              to(-0.35, 0.36, -900, [-0.1, 0.8, 0.5]),
              to(-0.85, 0.62, -1500, [0.1, 0.5, 0.85]),
              to(-1.3, 1.3, -2600, [0, 0.4, 0.9]),
            ];
      track = createTrack(stops);
      scale = Math.min(Math.max(w / 1500, 0.72), 1.15) * 0.98;
    },
    begin(t) {
      time = t;
      shift = t * 46;
    },
    place(i, o) {
      const line = set.line[i];
      if (line < 0) return hide(o);
      const s = mod(set.at[i] - shift, length) * scale;
      const u = s / track.length;
      const room = track.place(u, ((rows - 1) / 2 - line) * LINE * scale, o);
      const size = u > 1 ? 0 : scale * room * smooth(0, 0.03, u) * (1 - smooth(0.95, 1, u));
      const wave = (Math.sin(u * 19 + time * 1.1 + line * 0.32) * 9 + Math.sin(u * 7 - time * 0.7) * 16) * scale;
      o.x += o.nx * wave;
      o.y += o.ny * wave;
      o.z += o.nz * wave;
      o.w = widths[i] * set.fit[i] * size;
      o.h = TILE * size;
      // A light runs along it from the far end to the near one, trailing sparks. It only
      // shows on the printed side: where the ribbon turns away there is text before it.
      const behind = u - 1.25 + mod(time * 0.2, 1.7);
      o.glow = behind < 0 ? bump(behind / 0.012) : Math.exp(-behind * 34) * (0.35 + 0.65 * noise(i, 6));
      o.glow *= smooth(-0.1, 0.4, o.nz);
    },
  };
}

// FPT Software: agents as rings that pass messages around a coordinator.
function createAgents(widths, words) {
  const scale = 0.94;
  // `tilt` is how far the reader looks down on a ring, or up at it; `roll` turns it
  // in the plane of the screen. Seen like this no ring ever hides the coordinator.
  const rings = [
    { radius: 425, rows: 4, pace: 0.12, tilt: 0.5, roll: (t) => 0.2 + Math.sin(t * 0.21) * 0.16 },
    { radius: 316, rows: 3, pace: -0.17, tilt: -0.86, roll: (t) => t * 0.11 },
    { radius: 212, rows: 3, pace: 0.24, tilt: 0.92, roll: (t) => 1 - t * 0.17 },
  ];
  const set = typeset(widths, rings.flatMap(({ radius, rows }) => lines(rows, (TAU * radius) / scale)));
  const owner = rings.flatMap((ring, r) => new Array(ring.rows).fill(0).map((_, row) => ({ r, row })));
  const tilts = rings.map(createTurn);
  const rolls = rings.map(createTurn);
  const core = 64;
  // Messages between the coordinator and the rings: a dozen words, one after another.
  const sent = words.filter((i) => i >= set.end + core).slice(0, 12);
  const onto = (r, o) => {
    tilts[r].apply(o);
    rolls[r].apply(o);
  };
  // 0 behind the near side of the outer ring, where a light would only flash through
  // the gaps between its tiles.
  let across = [1, 0];
  const inSight = ({ x, y }) => {
    const [cos, sin] = across;
    const side = (x * cos + y * sin) / rings[0].radius;
    return smooth(60, 125, y * cos - x * sin + 215 * Math.sqrt(Math.max(1 - side * side, 0)));
  };
  let time = 0;
  return {
    width: 900,
    height: 720,
    begin(t) {
      time = t;
      rings.forEach(({ tilt, roll }, r) => {
        tilts[r].set(tilt + Math.sin(t * 0.23 + r * 2) * 0.09, 0);
        rolls[r].set(0, 0, roll(t));
      });
      across = [Math.cos(rings[0].roll(t)), Math.sin(rings[0].roll(t))];
    },
    place(i, o) {
      const line = set.line[i];
      if (line < 0) {
        const j = i - set.end;
        if (j >= 0 && j < core) {
          ball(j, core, 76, time * 0.4, o);
          o.w = widths[i] * 0.62;
          o.h = TILE * 0.62;
          o.glow = 0.55 + 0.45 * bump(mod(noise(j, 9) + time * 0.35, 1) * 3);
          return undefined;
        }
        const m = sent.indexOf(i);
        if (m < 0) return hide(o);
        // There and back again, always facing the reader.
        const r = m % rings.length;
        const { radius, pace } = rings[r];
        const way = mod(time * 0.17 + m / sent.length, 1);
        wrap(m * 2.39996 + time * pace, 90 + (radius - 90) * smooth(0, 1, m % 2 ? way : 1 - way), 0, o);
        onto(r, o);
        const size = 0.8 * Math.min(Math.sin(way * Math.PI) * 4, 1) * inSight(o);
        Object.assign(o, { tx: 1, ty: 0, tz: 0, nx: 0, ny: 0, nz: 1, w: widths[i] * size, h: TILE * size, glow: 0.9 });
        return undefined;
      }
      const { r, row } = owner[line];
      const { radius, rows, pace } = rings[r];
      const a = (set.at[i] * scale) / radius + time * pace;
      wrap(a, radius, ((rows - 1) / 2 - row) * LINE * scale, o);
      onto(r, o);
      o.w = widths[i] * set.fit[i] * scale;
      o.h = TILE * scale;
      const ahead = mod(a - time * (0.9 + r * 0.35) * Math.sign(pace), TAU / 2) - TAU / 4;
      o.glow = 0.9 * bump(ahead / 0.2);
      if (r) o.glow *= inSight(o);
      else o.glow = Math.max(o.glow, 0.075);
      return undefined;
    },
  };
}

// A spot on an upright cylinder, text running around it and readable from outside.
function wrap(angle, radius, up, o) {
  const sin = Math.sin(angle);
  const cos = Math.cos(angle);
  o.x = radius * sin; o.y = up; o.z = radius * cos;
  o.tx = cos; o.ty = 0; o.tz = -sin;
  o.nx = sin; o.ny = 0; o.nz = cos;
}

// Spot `j` of `count` spread evenly over a ball.
function ball(j, count, radius, turn, o) {
  const up = 1 - (2 * (j + 0.5)) / count;
  const flat = Math.sqrt(1 - up * up);
  wrap(j * 2.39996 + turn, radius * flat, radius * up, o);
  o.nx *= flat; o.ny = up; o.nz *= flat;
}

// NTTEA: official documents, fanned out, being written line by line.
function createPages(widths) {
  const scale = 0.92;
  const count = 5;
  const rows = 16;
  const page = 250;
  const set = typeset(widths, lines(count * rows, page / scale));
  const turn = createTurn();
  let time = 0;
  return {
    width: 1000,
    height: 640,
    begin(t) {
      time = t;
      turn.set(0.12, Math.sin(t * 0.32) * 0.3);
    },
    place(i, o) {
      const line = set.line[i];
      if (line < 0) return hide(o);
      const p = Math.floor(line / rows);
      const row = line % rows;
      const across = set.at[i] * scale - page / 2;
      const angle = (p - (count - 1) / 2) * 0.62;
      wrap(angle, 400, ((rows - 1) / 2 - row) * LINE * scale, o);
      o.x += o.tx * across;
      o.z += o.tz * across - 280;
      turn.apply(o);
      o.w = widths[i] * set.fit[i] * scale;
      o.h = TILE * scale;
      const written = mod(time * 4.2 + p * 7, rows + 9) - row - set.at[i] / (page / scale);
      o.glow = written > 0 ? Math.exp(-written * 1.6) : 0;
    },
  };
}

// Rakuyaku: a pile of PDFs with one check running through all of them.
function createPile(widths) {
  const scale = 0.92;
  const count = 5;
  const rows = 9;
  const page = 440;
  const set = typeset(widths, lines(count * rows, page / scale));
  const turn = createTurn();
  let time = 0;
  return {
    width: 760,
    height: 780,
    begin(t) {
      time = t;
      turn.set(0.52, -0.62 + Math.sin(t * 0.3) * 0.32);
    },
    place(i, o) {
      const line = set.line[i];
      if (line < 0) return hide(o);
      const p = Math.floor(line / rows);
      o.x = set.at[i] * scale - page / 2;
      o.y = ((count - 1) / 2 - p) * (132 + Math.sin(time * 0.6 + p) * 6);
      o.z = ((line % rows) - (rows - 1) / 2) * LINE * scale;
      o.tx = 1; o.ty = 0; o.tz = 0;
      o.nx = 0; o.ny = 1; o.nz = 0;
      const beam = Math.sin(time * 0.8) * (page / 2 + 40);
      o.glow = 0.95 * bump((o.x - beam) / 44);
      turn.apply(o);
      o.w = widths[i] * set.fit[i] * scale;
      o.h = TILE * scale;
    },
  };
}

// QA Assist: question and answer, wound around each other.
function createTalk(widths) {
  const scale = 0.94;
  const radius = 205;
  const tall = 700;
  const turns = 1.75;
  const rows = 4;
  const around = TAU * turns * radius;
  const strand = Math.hypot(around, tall);
  const set = typeset(widths, lines(rows * 2, strand / scale));
  const turn = createTurn();
  let time = 0;
  return {
    width: 640,
    height: 900,
    begin(t) {
      time = t;
      turn.set(0.16, 0, 0.3);
    },
    place(i, o) {
      const line = set.line[i];
      if (line < 0) return hide(o);
      const side = line < rows ? 0 : 1;
      const u = (set.at[i] * scale) / strand;
      wrap(u * turns * TAU + side * Math.PI + time * 0.3, radius, (0.5 - u) * tall, o);
      // Tilt the text along the climb of the strand.
      const flat = around / strand;
      const drop = -tall / strand;
      const across = ((rows - 1) / 2 - (line % rows)) * LINE * scale;
      o.x -= o.tx * drop * across;
      o.z -= o.tz * drop * across;
      o.y += flat * across;
      o.tx *= flat; o.tz *= flat; o.ty = drop;
      turn.apply(o);
      const s = scale * smooth(0, 0.05, u) * (1 - smooth(0.95, 1, u));
      o.w = widths[i] * set.fit[i] * s;
      o.h = TILE * s;
      const turnTaking = mod(time * 0.42, 2);
      o.glow = 0.95 * bump((side ? turnTaking - 1.1 - (1 - u) * 0.8 : turnTaking - 0.1 - u * 0.8) / 0.07);
    },
  };
}

// Linebot: orders going round and round between two ends.
function createLoop(widths) {
  const scale = 0.96;
  const rows = 5;
  const stops = Array.from({ length: 24 }, (_, i) => {
    const a = (i / 24) * TAU;
    return [
      [395 * Math.sin(a), 205 * Math.sin(a * 2), 190 * Math.cos(a)],
      [Math.sin(a) * 0.5, 0.35, 0.8],
    ];
  });
  const track = createTrack(stops, true);
  const set = typeset(widths, lines(rows, track.length / scale));
  const turn = createTurn();
  let time = 0;
  return {
    width: 960,
    height: 760,
    begin(t) {
      time = t;
      turn.set(0.1, Math.sin(t * 0.35) * 0.42);
    },
    place(i, o) {
      const line = set.line[i];
      if (line < 0) return hide(o);
      const u = mod((set.at[i] * scale) / track.length - time * 0.03, 1);
      const size = scale * track.place(u, ((rows - 1) / 2 - line) * LINE * scale, o);
      turn.apply(o);
      o.w = widths[i] * set.fit[i] * size;
      o.h = TILE * size;
      o.glow = 0.95 * bump((mod(u + time * 0.22, 1 / 3) - 1 / 6) / 0.03);
    },
  };
}

// AimeDoc: a carousel of slides.
function createDeck(widths) {
  const scale = 0.94;
  const count = 7;
  const rows = 8;
  const slide = 300;
  const set = typeset(widths, lines(count * rows, slide / scale));
  const turn = createTurn();
  let time = 0;
  return {
    width: 1020,
    height: 620,
    begin(t) {
      time = t;
      turn.set(0.2, 0, 0.06);
    },
    place(i, o) {
      const line = set.line[i];
      if (line < 0) return hide(o);
      const p = Math.floor(line / rows);
      const row = line % rows;
      const across = set.at[i] * scale - slide / 2;
      const angle = (p / count) * TAU + time * 0.24;
      wrap(angle, 372, ((rows - 1) / 2 - row) * LINE * scale, o);
      o.x += o.tx * across;
      o.z += o.tz * across;
      const front = o.nz;
      turn.apply(o);
      o.w = widths[i] * set.fit[i] * scale;
      o.h = TILE * scale;
      o.glow = row === 0 ? 0.75 * smooth(0.8, 1, front) : 0;
    },
  };
}

// The paper: a chain of thought as stairs, each step resting on the one before.
function createSteps(widths) {
  const scale = 0.94;
  const count = 46;
  const inner = 105;
  const tread = 300;
  const rise = 17.5;
  const set = typeset(widths, lines(count * 2, tread / scale));
  const turn = createTurn();
  let time = 0;
  return {
    width: 860,
    height: 960,
    begin(t) {
      time = t;
      turn.set(0.4, t * 0.14);
    },
    place(i, o) {
      const line = set.line[i];
      if (line < 0) return hide(o);
      const step = line >> 1;
      const angle = -step * 0.245;
      const sin = Math.sin(angle);
      const cos = Math.cos(angle);
      const out = inner + set.at[i] * scale;
      const side = ((line & 1) - 0.5) * LINE * scale;
      o.x = cos * out - sin * side;
      o.z = sin * out + cos * side;
      o.y = (step - (count - 1) / 2) * rise;
      o.tx = cos; o.ty = 0; o.tz = sin;
      o.nx = 0; o.ny = 1; o.nz = 0;
      turn.apply(o);
      o.w = widths[i] * set.fit[i] * scale;
      o.h = TILE * scale;
      const climbed = mod(time * 7, count + 30) - step;
      const last = step === count - 1;
      o.glow = climbed > 0 ? Math.exp(-climbed / (last ? 14 : 2.6)) : 0;
    },
  };
}

// Skills: one cluster per group, as they would sit in an embedding space, made of
// the words around it in the CV.
function createClusters(widths, groups) {
  const each = Math.max(...groups.map((words) => words.length));
  const seats = new Int16Array(widths.length).fill(-1);
  groups.forEach((words, c) => words.forEach((i, j) => (seats[i] = c * each + j)));
  const centres = groups.map((_, c) => {
    const a = 2.42 - (c / groups.length) * TAU;
    return [345 * Math.cos(a), 335 * Math.sin(a), 110 * Math.cos(c * 2.2)];
  });
  const fit = Math.min(6 / groups.length, 1); // smaller balls when there are many
  const turn = createTurn();
  const light = new Float32Array(groups.length); // how far each group is lit
  let time = 0;
  return {
    width: 1080,
    height: 960,
    lit: -1, // the group to light up
    begin(t) {
      const since = t - time;
      const follow = since > 0 && since < 0.2 ? 1 - Math.exp(-since * 7) : 1;
      light.forEach((level, c) => (light[c] += ((c === this.lit ? 1 : 0) - level) * follow));
      time = t;
      turn.set(0.1, Math.sin(t * 0.22) * 0.55);
    },
    place(i, o) {
      if (seats[i] < 0) {
        // Some of the other words lie scattered between the groups.
        if (noise(i, 40) > 0.17) return hide(o);
        const up = noise(i, 41) * 2 - 1;
        const far = 520 * Math.sqrt(noise(i, 42));
        wrap(noise(i, 43) * TAU, far * Math.sqrt(1 - up * up), far * up, o);
        turn.apply(o);
        const size = 0.28 + noise(i, 44) * 0.2;
        Object.assign(o, { tx: 1, ty: 0, tz: 0, nx: 0, ny: 0, nz: 1, w: widths[i] * size, h: TILE * size, glow: 0.06 });
        return undefined;
      }
      const c = Math.floor(seats[i] / each);
      const j = (seats[i] * 23) % each; // so that its own words are all around
      ball(j, each, (104 + light[c] * 16 + Math.sin(time * 0.9 + c * 1.7) * 5) * fit, time * (c % 2 ? 0.25 : -0.2) + c, o);
      o.x += centres[c][0];
      o.y += centres[c][1];
      o.z += centres[c][2];
      turn.apply(o);
      o.w = widths[i] * 0.76 * fit;
      o.h = TILE * 0.76 * fit;
      o.glow = light[c] * 0.92;
    },
  };
}

// About: a corridor of lines leading to the portrait. It is skewed so that it always
// opens straight towards the reader, also from the side of a wide page.
function createCorridor(widths) {
  const scale = 1.3;
  const rows = 8;
  const back = -120;
  const flare = 0.42; // how much it widens towards the reader
  const half = [462, 570];
  const sides = [
    { x: 0, y: half[1], t: [1, 0], n: [0, -1], long: half[0] * 2 },
    { x: half[0], y: 0, t: [0, -1], n: [-1, 0], long: half[1] * 2 },
    { x: 0, y: -half[1], t: [-1, 0], n: [0, 1], long: half[0] * 2 },
    { x: -half[0], y: 0, t: [0, 1], n: [1, 0], long: half[1] * 2 },
  ];
  const set = typeset(widths, new Array(rows).fill(0).flatMap(() => sides.map(({ long }) => long / scale)));
  let time = 0;
  return {
    width: 800,
    height: 1000,
    lean: 0, // how far to the side of the reader's eye the room is
    begin(t) {
      time = t;
    },
    place(i, o) {
      const line = set.line[i];
      if (line < 0) return hide(o);
      const { x, y, t, n, long } = sides[line % 4];
      const deep = mod((line >> 2) + time * 0.35, rows) / rows;
      const near = deep * rows * LINE * scale;
      const grow = 1 + (2 * flare * near) / long;
      const along = (set.at[i] * scale - long / 2) * grow;
      o.z = back + near;
      o.x = x + t[0] * along - n[0] * flare * near - this.lean * o.z;
      o.y = y + t[1] * along - n[1] * flare * near;
      o.tx = t[0]; o.ty = t[1]; o.tz = 0;
      const out = flare + n[0] * this.lean;
      const norm = Math.hypot(1, out);
      o.nx = n[0] / norm; o.ny = n[1] / norm; o.nz = out / norm;
      const size = scale * smooth(0, 0.12, deep) * (1 - smooth(0.84, 1, deep));
      o.w = widths[i] * set.fit[i] * size * grow;
      o.h = TILE * size;
      o.glow = 0.85 * bump((mod(along + y * 2 + time * 420 + deep * 900, 2600) - 1300) / 170);
    },
  };
}

// Contact: the tiles line up and say hello in Vietnamese.
const HELLO = [
  "...........................#.......",
  "#...#.#..............#......#......",
  "#...#................#.............",
  ".#.#..#.###......###.###...###..##.",
  "..#...#.#..#....#....#..#.#..#.#..#",
  ".#.#..#.#..#....#....#..#.#..#.#..#",
  "#...#.#.#..#....#....#..#.#..#.#..#",
  "#...#.#.#..#.....###.#..#..###..##.",
];
function createHello() {
  const columns = 44;
  const rows = 12;
  const cell = 24;
  const turn = createTurn();
  let time = 0;
  return {
    width: columns * cell,
    height: rows * cell + 40,
    begin(t) {
      time = t;
      turn.set(-0.1, Math.sin(t * 0.4) * 0.16);
    },
    place(i, o) {
      if (i >= columns * rows) return hide(o);
      const column = i % columns;
      const row = Math.floor(i / columns);
      const on = HELLO[row - 2]?.[column - 4] === "#";
      const x = (column - (columns - 1) / 2) * cell;
      const wave = Math.sin(column * 0.34 + row * 0.22 - time * 1.5);
      o.x = x;
      o.y = ((rows - 1) / 2 - row) * cell;
      o.z = (on ? 34 + wave * 9 : wave * 7 - 8) - (x * x) / 2600;
      o.tx = 1; o.ty = 0; o.tz = 0;
      o.nx = 0; o.ny = 0; o.nz = 1;
      turn.apply(o);
      o.w = o.h = cell * (on ? 0.92 : 0.78);
      o.glow = on ? 1 : 0;
      o.plain = true;
    },
  };
}

export const createForms = (widths, { skills, words }) => ({
  stream: createStream(widths),
  agents: createAgents(widths, words),
  pages: createPages(widths),
  pile: createPile(widths),
  talk: createTalk(widths),
  loop: createLoop(widths),
  deck: createDeck(widths),
  steps: createSteps(widths),
  clusters: createClusters(widths, skills),
  corridor: createCorridor(widths),
  hello: createHello(),
});
