// What each project does, acted out on a turntable.
//
// A project is a set of parts: sheets, rings and balls of tiles. Closed, all of them
// lie folded on the table like the pages of a pop-up book; opened, they stand up and
// act out the steps listed beside them on the page. From one step to the next either
// the parts move, or the tiles of one set fly over into another. The table stays.
//
// What the CV says about a project is printed on its own model.
import { GAP, LINE, TAU, TILE, bump, createTile, createTurn, hide, mod, noise, smooth, view } from "./kit";
import { LEAD, STEP } from "./pace";
import { tokens } from "./tokens.json";

const TABLE = -205; // height of the table
const FLAT = -Math.PI / 2; // lying on it, to be read from the front
const TILT = 0.34; // how far the reader looks down on it
const FLY = 0.95; // seconds a tile needs from one set to the next
const LAG = 0.5; // and between the first of them and the last

const between = (a, b, p) => a + (b - a) * p;
const inOut = (x) => (x < 0.5 ? 4 * x * x * x : 1 - (2 - 2 * x) ** 3 / 2);
const some = (count, make) => Array.from({ length: count }, (_, k) => make(k));
// Moves a value towards its goal; at once when `dt` is negative, as in still pictures.
const follow = (value, goal, dt, rate = 4) => (dt < 0 ? goal : value + (goal - value) * (1 - Math.exp(-dt * rate)));

/* ------------------------------------------------------------------- the parts */

// `more` can hold `plain` (tiles without text), `light` (how brightly it is lit),
// `paper` (how brightly a page behind the tiles of a sheet is lit) and
// `each(o, x, y, row, i)`, which has the last word on every tile.
const sheet = (wide, rows, scale, more) => ({ wide, rows, scale, ...more });
const ring = (radius, rows, scale, more) => ({ radius, rows, scale, lean: 0, ...more });
const ball = (radius, count, scale, more) => ({ radius, count, scale, ...more });
const slab = (wide, tall, bulk, more) => ({ wide, tall, bulk, ...more }); // a single large tile
const PAPER = -1; // instead of the row of a tile: this one is the page itself

// Hands out tiles to the parts, `most` of them from token `first` on, and puts them in
// their places.
function createSet(widths, first, most, parts) {
  const count = widths.length;
  const owner = new Int16Array(count).fill(-1);
  const row = new Int16Array(count);
  const at = new Float32Array(count);
  const fit = new Float32Array(count).fill(1);
  let used = 0;
  let pages = 0; // these come from the other end, so that no word is missing from a text
  const next = () => mod(first + used, count);
  parts.forEach((part, p) => {
    Object.assign(part, { m: new Float64Array(12), size: 1, spin: 0, up: 1, flat: 0, awake: 1, order: p / parts.length, light: part.light ?? 0 });
    const left = () => used + pages < most;
    const take = (r) => {
      const i = r === PAPER ? mod(first + most - ++pages, count) : next();
      owner[i] = p;
      row[i] = r;
      if (r !== PAPER) used++;
      return i;
    };
    if ((part.bulk || part.paper !== undefined) && left()) take(PAPER);
    if (part.bulk) return;
    if (part.count) {
      for (let j = 0; j < part.count && left(); j++) take(j);
      return;
    }
    const long = (part.radius ? TAU * part.radius : part.wide) / part.scale;
    for (let r = 0; r < part.rows; r++) {
      const line = [];
      let x = 0;
      while (left() && x + widths[next()] / 2 < long) {
        const i = take(r);
        at[i] = x + widths[i] / 2;
        x += widths[i] + GAP;
        line.push(i);
      }
      for (const i of line) {
        fit[i] = long / x;
        at[i] *= fit[i];
      }
    }
  });
  return {
    parts,
    used: used + pages,
    has: (i) => owner[i] >= 0,
    // Turns everything that has been set up along with the table.
    turn(by) {
      for (const { m } of parts) {
        for (let k = 0; k < 12; k += 3) {
          const [x, y, z] = [m[k], m[k + 1], m[k + 2]];
          m[k] = by[0] * x + by[1] * y + by[2] * z;
          m[k + 1] = by[3] * x + by[4] * y + by[5] * z;
          m[k + 2] = by[6] * x + by[7] * y + by[8] * z;
        }
      }
    },
    place(i, o) {
      const p = owner[i];
      if (p < 0) {
        o.x = o.y = o.z = 0;
        return hide(o);
      }
      const part = parts[p];
      const { m, rows } = part;
      const r = row[i];
      if (r === PAPER) {
        const edge = part.bulk ? 0 : 13 * part.scale;
        const deep = part.bulk ? 0 : 7;
        o.x = m[9] - m[6] * deep; o.y = m[10] - m[7] * deep; o.z = m[11] - m[8] * deep;
        o.tx = m[0]; o.ty = m[1]; o.tz = m[2];
        o.nx = m[6]; o.ny = m[7]; o.nz = m[8];
        o.w = (part.wide + edge * 2) * part.size;
        o.h = part.size < 0.02 ? 0 : ((part.tall ?? rows * LINE * part.scale) + edge * 2) * part.size;
        o.bulk = (part.bulk ?? 1.1) * part.size;
        o.glow = (part.bulk ? part.light : part.paper) * part.awake;
        o.plain = true;
        return undefined;
      }
      const s = part.scale * part.size;
      let x = 0;
      let y = 0;
      if (part.count) {
        // Spots spread evenly over a ball.
        const high = 1 - (2 * (r + 0.5)) / part.count;
        const wide = Math.sqrt(1 - high * high);
        const a = r * 2.39996 + part.spin;
        const [sin, cos] = [Math.sin(a), Math.cos(a)];
        const far = part.radius * part.size;
        const [side, front, top] = [sin * wide, cos * wide, high];
        const lift = top * between(1, 0.14, part.flat);
        o.x = m[9] + (m[0] * side + m[3] * lift + m[6] * front) * far;
        o.y = m[10] + (m[1] * side + m[4] * lift + m[7] * front) * far;
        o.z = m[11] + (m[2] * side + m[5] * lift + m[8] * front) * far;
        o.tx = m[0] * cos - m[6] * sin; o.ty = m[1] * cos - m[7] * sin; o.tz = m[2] * cos - m[8] * sin;
        o.nx = m[0] * side + m[3] * top + m[6] * front;
        o.ny = m[1] * side + m[4] * top + m[7] * front;
        o.nz = m[2] * side + m[5] * top + m[8] * front;
      } else if (part.radius) {
        // Round an upright axis; `lean` lays it down, from facing outwards to facing up.
        const radius = part.radius * part.size;
        x = (at[i] * part.scale) / part.radius;
        y = ((rows - 1) / 2 - r) * LINE * s;
        const a = x + part.spin;
        const [sin, cos] = [Math.sin(a), Math.cos(a)];
        const lean = between(part.lean, Math.PI / 2, part.flat);
        const [low, flat] = [Math.cos(lean), Math.sin(lean)];
        const [ox, oy, oz] = [m[0] * sin + m[6] * cos, m[1] * sin + m[7] * cos, m[2] * sin + m[8] * cos];
        const far = radius - flat * y;
        o.x = m[9] + ox * far + m[3] * low * y;
        o.y = m[10] + oy * far + m[4] * low * y;
        o.z = m[11] + oz * far + m[5] * low * y;
        o.tx = m[0] * cos - m[6] * sin; o.ty = m[1] * cos - m[7] * sin; o.tz = m[2] * cos - m[8] * sin;
        o.nx = ox * low + m[3] * flat; o.ny = oy * low + m[4] * flat; o.nz = oz * low + m[5] * flat;
      } else {
        x = at[i] * part.scale - part.wide / 2;
        y = ((rows - 1) / 2 - r) * LINE * part.scale;
        const [a, b] = [x * part.size, y * part.size];
        o.x = m[9] + m[0] * a + m[3] * b;
        o.y = m[10] + m[1] * a + m[4] * b;
        o.z = m[11] + m[2] * a + m[5] * b;
        o.tx = m[0]; o.ty = m[1]; o.tz = m[2];
        o.nx = m[6]; o.ny = m[7]; o.nz = m[8];
      }
      o.w = widths[i] * fit[i] * s;
      o.h = part.size < 0.02 ? 0 : TILE * s;
      o.bulk = 0;
      o.glow = part.light;
      o.plain = Boolean(part.plain);
      part.each?.(o, x, y, r, i);
      o.glow *= part.awake;
      return undefined;
    },
  };
}

// Sets a part up: its middle, how it is turned, and its size. `yaw` turns it about its
// upright axis, `pitch` tips its top towards the reader. Folded, it lies on the table.
function pose(part, x, y, z, yaw = 0, pitch = 0, roll = 0, size = 1) {
  const { m, up, order } = part;
  const tip = part.wide ? between(FLAT, pitch, up) : pitch * up;
  const [cy, sy, cx, sx, cz, sz] = [Math.cos(yaw), Math.sin(yaw), Math.cos(tip), Math.sin(tip), Math.cos(roll * up), Math.sin(roll * up)];
  m[0] = cy * cz + sy * sx * sz; m[1] = cx * sz; m[2] = -sy * cz + cy * sx * sz;
  m[3] = -cy * sz + sy * sx * cz; m[4] = cx * cz; m[5] = sy * sz + cy * sx * cz;
  m[6] = sy * cx; m[7] = -sx; m[8] = cy * cx;
  const near = between(0.66, 1, Math.min(up, 1));
  m[9] = x * near;
  m[10] = TABLE + (y - TABLE) * up + (12 + order * 40) * Math.max(1 - up, 0);
  m[11] = z * near;
  part.flat = Math.max(1 - up, 0);
  part.size = size * (part.radius > 200 ? between(0.72, 1, up) : 1);
}

/* ------------------------------------------------------------------- the table */

// Rings of text like the grooves of a record, and a rim that shows how far the story is.
function createTable(widths, first) {
  const radii = some(15, (k) => 54 + k * 27);
  const rings = radii.map((radius) => ring(radius, 1, 0.78, { lean: Math.PI / 2 }));
  let wave = 0;
  let told = 0;
  let comet = -1;
  rings.forEach((part, k) => {
    part.each = (o) => {
      o.glow = 0.5 * bump((radii[k] - wave) / 70);
    };
  });
  const rim = ring(456, 1, 0.7, {
    each(o, a) {
      const share = a / TAU;
      o.glow = comet < 0 ? (share < told ? 0.86 : 0.03) : 0.9 * bump((mod(share - comet, 1) - 0.5) / 0.12);
    },
  });
  // It gets the words that stand before those about the project, as many as fit.
  const parts = [...rings, rim];
  let set = createSet(widths, first, widths.length, parts);
  let space = set.used;
  while ((set = createSet(widths, first - space, widths.length, parts)).used > space) space++;
  return {
    ...set,
    space, // how many tokens before the first one are taken
    // `open` is how far the story is unfolded, `share` how much of it has been told.
    move(t, open, since, share) {
      const wide = between(0.8, 1, open);
      wave = 60 + since * 430;
      told = share;
      comet = open < 0.5 ? mod(t * 0.14, 1) : -1;
      rings.forEach((part, k) => {
        pose(part, 0, TABLE, 0, 0, 0, 0, wide);
        part.flat = 0;
        part.spin = t * (k % 2 ? 0.035 : -0.028) + k * 1.7;
      });
      pose(rim, 0, TABLE - 5, 0, 0, 0, 0, wide);
      rim.flat = 0;
      rim.spin = -2.9;
    },
  };
}

/* ------------------------------------------------------------------- the stories */

// Agents that hand work to each other. One fails: follow the run to it, close the test
// around it, put it back together, then measure all of them again.
function agents() {
  const spots = some(6, (k) => {
    const a = (k / 6) * TAU + 0.5;
    return [282 * Math.sin(a), TABLE + (k % 2 ? 350 : 205), 282 * Math.cos(a)];
  });
  const middle = [0, TABLE + 305, 0];
  const bad = 5;
  const path = [1, 0, bad]; // the way of the failing run
  const lights = new Float32Array(6);
  let burst = 0;
  let closed = 0;
  let time = 0;
  const tests = some(2, () => sheet(178, 6, 0.64, { paper: 0.3 }));
  const run = sheet(118, 1, 0.8, { light: 0.95 });
  const hub = ball(74, 96, 0.64, { light: 0.62 });
  const cores = some(6, () => ball(54, 46, 0.56));
  const halos = some(6, () => ring(88, 1, 0.52));
  const gate = ring(384, 2, 0.8);
  cores[bad].each = (o, x, y, r, i) => {
    if (burst < 0.01) return;
    const { m } = cores[bad];
    const far = burst * (0.7 + 1.5 * noise(i, 61)) * (1 + 0.08 * Math.sin(time * 3 + i));
    o.x += (o.x - m[9]) * far; o.y += (o.y - m[10]) * far; o.z += (o.z - m[11]) * far;
    o.glow = Math.max(o.glow * (1 - burst), burst * (noise(i, Math.floor(time * 7) % 97) > 0.76 ? 0.85 : 0));
  };
  return {
    parts: [...tests, run, hub, ...cores, ...halos, gate],
    move(t, dt, step, since) {
      time = t;
      const traced = step === 0 ? since * 0.95 : 9;
      const measured = step === 2 ? Math.min(since / 3.6, 1) : 0;
      const gateAt = 0.5 - 0.5 * Math.cos(measured * TAU);
      const height = TABLE + 24 + gateAt * 430;
      burst = follow(burst, step === 0 ? 0.3 + 0.7 * smooth(1.8, 2.8, traced) : step === 1 ? 1 - smooth(1.5, 2.6, since) : 0, dt, 7);
      closed = follow(closed, step === 1 ? smooth(0.3, 1.2, since) - smooth(3.7, 4.5, since) * 0.4 : 0, dt, 9);
      pose(hub, ...middle);
      hub.spin = t * 0.35;
      spots.forEach(([x, y, z], k) => {
        const seen = path.indexOf(k);
        let goal = 0.05;
        if (step === 0 && seen >= 0 && k !== bad) goal = traced > seen + 0.9 ? 0.75 : 0.05;
        if (step === 1 && k === bad) goal = since > 2.4 ? 0.95 : 0.05;
        if (step === 2) goal = measured > 0.5 || height > y - 20 ? 0.9 : 0.08;
        lights[k] = follow(lights[k], goal, dt, 6);
        const bob = Math.sin(t * 0.8 + k * 1.9) * 7;
        pose(cores[k], x, y + bob, z);
        cores[k].spin = t * (k % 2 ? 0.4 : -0.35) + k;
        cores[k].light = lights[k];
        pose(halos[k], x, y + bob, z, k, 0.32 * Math.sin(t * 0.5 + k), 0.3 * Math.cos(t * 0.43 + k * 2));
        halos[k].spin = t * (k % 2 ? -0.5 : 0.6);
        halos[k].light = lights[k] * 0.55;
      });
      pose(gate, 0, height, 0);
      gate.spin = t * 0.16;
      gate.light = 0.04 + 0.8 * Math.min(gateAt * 6, 1);
      const [x, y, z] = spots[bad];
      tests.forEach((part, side) => {
        const off = (side ? 1 : -1) * between(250, 86, closed);
        pose(part, x + off * 0.86, y, z + off * 0.5 + 14, side ? -1.05 : 1.75, 0, 0, smooth(0.02, 0.3, closed));
        part.light = 0.55 * smooth(0.7, 1, closed) * (step === 1 && since > 2.4 ? 1.7 : 0.6);
      });
      // The run itself, from the coordinator to the agent that fails.
      const leg = Math.min(Math.floor(traced), 2);
      const from = leg ? spots[path[leg - 1]] : middle;
      const to = spots[path[leg]];
      const p = smooth(0, 1, Math.min(traced, 2.999) - leg);
      pose(run, between(from[0], to[0], p), between(from[1], to[1], p) + 34 + Math.sin(p * Math.PI) * 40, between(from[2], to[2], p) + 60, 0, 0, 0, step === 0 && traced < 3.3 ? smooth(0, 0.2, traced) : 0);
    },
    beams(add, step, since) {
      const hop = (a, b, light, flow) => add(a.m[9], a.m[10], a.m[11], b.m[9], b.m[10], b.m[11], light, flow);
      cores.forEach((core, k) => {
        hop(hub, core, 0.2 + lights[k] * 0.45, step === 2 ? 0.9 : 0.35);
        hop(core, cores[(k + 1) % 6], 0.13, 0.2);
      });
      if (step > 1) return;
      const traced = step ? 3 : since * 0.95;
      [hub, ...path.map((k) => cores[k])].forEach((part, k, all) => {
        if (k) hop(all[k - 1], part, smooth(k - 1, k, traced) * (step ? 0.35 : 0.95), 1.3);
      });
    },
  };
}

// Regulations come down in a spiral and pile up as training data.
function regulations() {
  const count = 16;
  const pages = some(count, () => sheet(132, 6, 0.56, { paper: 0.02 }));
  const pile = some(8, () => sheet(216, 6, 0.74, { paper: 0.02 }));
  return {
    parts: [...pages, ...pile],
    move(t) {
      const beat = mod(t * 0.055 * count, 1); // one more page lands
      pages.forEach((page, k) => {
        const way = mod(k / count + t * 0.055, 1);
        const a = way * TAU * 1.9 + t * 0.12;
        const far = between(336, 0, smooth(0.45, 0.97, way));
        const down = smooth(0.78, 0.98, way);
        const y = between(TABLE + 560, TABLE + 235, way) - down * 40;
        pose(page, far * Math.sin(a), y, far * Math.cos(a), between(a, Math.round(a / TAU) * TAU, down), between(0.1, FLAT, down), 0, smooth(0, 0.09, way) * between(1, 1.5, down) * (1 - smooth(0.985, 1, way)));
        page.light = 0.9 * bump((way - 0.92) / 0.16);
        page.paper = 0.02 + 0.5 * bump((way - 0.92) / 0.16);
      });
      pile.forEach((part, k) => {
        pose(part, (noise(k, 62) - 0.5) * 18, TABLE + 18 + k * 21, (noise(k, 63) - 0.5) * 18, (noise(k, 64) - 0.5) * 0.24, FLAT);
        part.light = k === 7 ? 0.16 + 0.6 * bump(beat * 2.2) : 0.02;
      });
    },
  };
}

// The model, a stack of layers, and the small adapters that LoRA slides in between.
function adapters() {
  const count = 9;
  const layers = some(count, () => sheet(330, 6, 0.86, { paper: 0.02 }));
  const cards = some(count - 1, () => sheet(118, 4, 0.7, { paper: 0.9 }));
  let time = 0;
  layers.forEach((layer, k) => {
    layer.each = (o) => {
      o.glow = 0.55 * bump((k - mod(time * 5, 17)) / 1.5);
    };
  });
  return {
    parts: [...layers, ...cards],
    move(t, dt, step, since) {
      time = t;
      layers.forEach((part, k) => pose(part, 0, TABLE + 30 + k * 54, 0, 0.12, FLAT));
      cards.forEach((part, k) => {
        const inside = smooth(0.7 + k * 0.2, 1.7 + k * 0.2, since);
        const side = k % 2 ? 1 : -1;
        pose(part, side * between(370, 150, inside), TABLE + 57 + k * 54, 24, 0.12, FLAT, 0, smooth(0.35 + k * 0.2, 0.9 + k * 0.2, since));
        part.light = 0.95;
      });
    },
  };
}

// An official document, written line by line and stamped; finished ones stand behind it.
function documents() {
  const rows = 14;
  const pages = some(5, () => sheet(330, rows, 0.94, { paper: 0.02 }));
  const seal = [66, 54, 22].map((wide, k) => slab(wide, wide, wide / 10.4, { light: k % 2 ? 0.86 : 0 }));
  const stamp = slab(70, 70, 6.6, { light: 0.05 });
  let written = 0;
  pages[0].each = (o, x, y, r) => {
    const age = written - r - (x / 330 + 0.5);
    if (age < 0) hide(o);
    else o.glow = 0.86;
  };
  return {
    parts: [...pages, ...seal, stamp],
    move(t, dt, step, since) {
      written = Math.max(since - 0.7, 0) * 5.8;
      pages.forEach((part, k) => {
        const side = k % 2 ? 1 : -1;
        const back = Math.ceil(k / 2);
        pose(part, side * back * 150, TABLE + 262 + back * 6, 122 - back * 140, side * back * -0.2 + Math.sin(t * 0.5 + k) * 0.03, -0.05);
      });
      pages[0].paper = between(0.3, 0.84, smooth(0.4, 1.2, since));
      // The stamp comes down on it, and its mark stays; that is as thick as it is round,
      // so most of it is inside the page.
      const pressed = smooth(3.2, 3.55, since) - smooth(3.7, 4.2, since);
      pose(stamp, 112, TABLE + 92, between(320, 146, pressed), 0, -0.05, 0, smooth(2.8, 3.1, since) * (1 - smooth(3.9, 4.3, since)));
      seal.forEach((part, k) => pose(part, 112, TABLE + 92, 134 + k * 1.2 - part.bulk * 2.5, 0, -0.05, 0, since > 3.55 ? 1 : 0));
    },
  };
}

// A pile of PDFs, read by a light that runs through all of them; passages rise from it.
function parsing() {
  const pages = some(5, () => sheet(330, 7, 0.86, { paper: 0.02 }));
  const count = 22;
  const passages = some(count, () => sheet(116, 2, 0.62));
  let beam = 0;
  for (const page of pages) {
    page.each = (o, x) => {
      o.glow = 0.95 * bump((x - beam) / 46);
    };
  }
  return {
    parts: [...pages, ...passages],
    move(t) {
      beam = Math.sin(t * 1.1) * 190;
      pages.forEach((part, k) => pose(part, 0, TABLE + 26 + k * 56, 0, (k - 2) * 0.05, FLAT));
      passages.forEach((part, k) => {
        const way = mod(noise(k, 65) + t * 0.13, 1);
        const a = noise(k, 66) * TAU + t * 0.1;
        const far = between(120, 300, way) * (0.55 + 0.45 * noise(k, 67));
        const rise = smooth(0, 0.35, way);
        pose(part, far * Math.sin(a), TABLE + 40 + (k % 5) * 56 + way * 330, far * Math.cos(a), a * (1 - rise) * 0.1, between(FLAT, -0.12, rise), 0, smooth(0, 0.12, way) * (1 - smooth(0.86, 1, way)));
        part.light = 0.85 * (1 - smooth(0.1, 0.65, way));
      });
    },
    beams(add) {
      // The sheet of light, as three upright lines.
      const [bottom, top] = [pages[0].m, pages[4].m];
      for (const z of [-95, 0, 95]) {
        const end = (m, up) => [9, 10, 11].map((k) => m[k] + m[k - 9] * beam - m[k - 6] * z + m[k - 3] * up);
        add(...end(bottom, 4), ...end(top, 70), 0.5, 1.2);
      }
    },
  };
}

// Keyword scores on the left, a cloud of vectors on the right, one ranking in between.
function searching() {
  const heights = [5, 8, 4, 10, 6, 7];
  const cards = some(6, () => sheet(232, 2, 0.74, { paper: 0.02 }));
  const bars = heights.map((rows) => sheet(42, rows, 0.78, { plain: true }));
  const cloud = ball(150, 220, 0.42);
  const orbit = ring(92, 1, 0.5, { light: 0.55 });
  let time = 0;
  bars.forEach((bar, k) => {
    bar.each = (o, x, y, r) => {
      o.w = 42;
      o.glow = heights[k] > 6 ? 0.9 * Math.exp(-r * 0.6) : 0.05;
    };
  });
  // The cloud: every tile at its own distance; those near the question are lit.
  cloud.each = (o, x, y, r, i) => {
    const { m } = cloud;
    const far = 0.25 + 0.85 * Math.cbrt(noise(i, 68)) + 0.03 * Math.sin(time + i);
    o.x = m[9] + (o.x - m[9]) * far; o.y = m[10] + (o.y - m[10]) * far; o.z = m[11] + (o.z - m[11]) * far;
    o.tx = 1; o.ty = 0; o.tz = 0; o.nx = 0; o.ny = 0; o.nz = 1;
    o.glow = far < 0.66 ? 0.9 : 0.05;
  };
  // Two rankings take turns until they agree on one.
  const order = [[3, 0, 4, 1, 5, 2], [1, 3, 0, 5, 2, 4], [0, 1, 2, 3, 4, 5]];
  return {
    parts: [...cards, ...bars, cloud, orbit],
    move(t, dt, step, since) {
      time = t;
      bars.forEach((part, k) => {
        const whole = heights[k] * LINE * 0.78;
        const tall = whole * between(0.25, 1, smooth(0.2 + k * 0.1, 1.2 + k * 0.1, since));
        pose(part, -384 + k * 48, TABLE + 14 + tall / 2, 60 - Math.abs(k - 2.5) * 16, 0.32, 0, 0, tall / whole);
      });
      pose(cloud, 268, TABLE + 262, 0);
      cloud.spin = t * 0.18;
      pose(orbit, 268, TABLE + 262, 0, 0, 0.5 + Math.sin(t * 0.7) * 0.2, 0.3);
      orbit.spin = t * 0.9;
      const phase = Math.min(since / 1.3, 1.999);
      const p = smooth(0.35, 0.8, phase % 1);
      cards.forEach((part, k) => {
        const place = between(order[Math.floor(phase)][k], order[Math.floor(phase) + 1][k], p);
        pose(part, -12, TABLE + 474 - place * 78, 136 - place * 8 + Math.sin(p * Math.PI) * (k % 2 ? 60 : -34), -0.05, -0.05);
        part.light = follow(part.light, place < 0.5 ? 0.95 : place < 1.5 ? 0.3 : place < 2.5 ? 0.14 : 0.03, dt, 6);
        part.paper = part.light * 0.8;
      });
    },
    beams(add) {
      const top = cards.reduce((a, b) => (a.m[10] > b.m[10] ? a : b));
      const [x, y, z] = top.m.subarray(9);
      for (const k of [1, 3, 5]) {
        const { m, size } = bars[k];
        const tall = heights[k] * 13.6 * size;
        add(m[9] + m[3] * tall, m[10] + m[4] * tall, m[11] + m[5] * tall, x - 128, y, z, 0.55, 1);
      }
      for (const k of [0, 1, 2]) {
        const a = k * 2.1 + time * 0.2;
        const { m } = cloud;
        add(m[9] + Math.sin(a) * 60, m[10] + Math.cos(a) * 60, m[11] + 40, x + 122, y, z, 0.55, 1);
      }
    },
  };
}

// Pages of three PDFs side by side: the same line in each of them, and one that differs.
function comparing() {
  const lines = some(3, () => sheet(256, 1, 1.08, { light: 0.92 }));
  const pages = some(3, () => sheet(236, 12, 0.8, { paper: 0.02 }));
  const behind = some(3, () => sheet(236, 12, 0.8, { paper: 0.01 }));
  let time = 0;
  for (const page of pages) {
    page.each = (o, x, y, r) => {
      if (r === 5) hide(o);
      else o.glow = 0.04 + 0.4 * bump((r - mod(time * 2.6, 15)) / 1.3);
    };
  }
  return {
    parts: [...lines, ...pages, ...behind],
    move(t, dt, step, since) {
      time = t;
      const out = smooth(0.8, 1.6, since);
      const wrong = smooth(2, 2.7, since);
      pages.forEach((part, k) => {
        const side = k - 1;
        const x = side * 300;
        const z = 24 + Math.abs(side) * 74;
        const yaw = side * -0.42;
        const y = TABLE + 216;
        pose(part, x, y, z, yaw, -0.03);
        pose(behind[k], x - side * 26 + 16, y + 14, z - 70, yaw, -0.03);
        const odd = k === 2 ? wrong : 0;
        const forth = 6 + out * 34 + odd * (62 + Math.sin(t * 3) * 7);
        pose(lines[k], x + Math.sin(yaw) * forth, y + LINE * 0.4 - odd * 26, z + Math.cos(yaw) * forth, yaw, -0.03, odd * -0.09, 1);
        lines[k].light = odd ? 0.5 + 0.45 * Math.abs(Math.sin(t * 3)) : 0.35 + 0.6 * out;
      });
    },
    beams(add, step, since) {
      const [a, b, c] = lines.map(({ m }) => m);
      const end = (m, side) => [9, 10, 11].map((k) => m[k] + m[k - 9] * side * 128);
      add(...end(a, 1), ...end(b, -1), smooth(1.4, 1.9, since) * 0.95, 0.9);
      add(...end(b, 1), ...end(c, -1), smooth(1.6, 2.1, since) * (0.5 + 0.45 * Math.sin(since * 9)), 0.9);
    },
  };
}

// A question goes to a row of files; the right one comes up, and is used again.
function asking() {
  const found = 3;
  const question = sheet(276, 3, 1, { light: 0.95, paper: 0.9 });
  const files = some(7, () => sheet(306, 8, 0.82, { paper: 0.02 }));
  const again = ring(236, 1, 0.8);
  let part = 0; // how far the files are parted
  let typed = 0;
  let time = 0;
  files[found].each = (o, x, y, r) => {
    o.glow = r > 1 && r < 5 ? Math.max(part, 0) * 0.94 : 0.04;
  };
  again.each = (o, a) => {
    o.glow = 0.95 * bump((mod(a - time * 2.2, TAU) - Math.PI) / 0.7);
  };
  question.each = (o, x, y, r) => {
    if (typed < r + x / 276 + 0.5) hide(o);
  };
  let sought = 0;
  files.forEach((file, k) => {
    if (k !== found)
      file.each = (o) => {
        o.glow = 0.03 + 0.45 * bump((k - sought) / 1.1);
      };
  });
  return {
    parts: [question, files[found], ...files.filter((_, k) => k !== found), again],
    move(t, dt, step, since) {
      time = t;
      typed = step ? 9 : Math.max(since - 0.4, 0) * 2.8;
      sought = step ? -9 : mod((since - 1.4) * 4, 11) - 2;
      part = follow(part, step ? 1 : 0, dt, 4.5);
      files.forEach((file, k) => {
        const gap = Math.sign(k - found) * part * 46;
        const mine = k === found ? part : 0;
        pose(file, 60 * (1 - mine) + (k - 3) * 8 * (1 - mine), TABLE + 136 + mine * 214 + Math.sin(t * 1.2) * 5 * mine, 132 - k * 58 - gap + mine * 60, -0.14 * (1 - mine), between(-0.16, -0.03, mine));
      });
      pose(question, between(-190, -272, part), TABLE + between(430, 500, part) + Math.sin(t * 1.1) * 6, between(200, -40, part), between(0.18, 0.3, part), -0.05, 0, between(1, 0.66, part));
      pose(again, 0, TABLE + 350, 132 - found * 58 + 60, 0, 0.42, -0.24, smooth(0.3, 1, part));
      again.spin = t * -0.3;
    },
    beams(add, step, since) {
      const { m } = question;
      const target = files[step ? found : Math.min(Math.max(Math.round(sought), 0), 6)].m;
      add(m[9], m[10] - 56, m[11], target[9], target[10] + (step ? 60 : 118), target[11] + 6, step ? 0.55 : 0.9 * smooth(1.3, 1.7, since), 1.4);
    },
  };
}

// The conversation: every turn stands before the ones it remembers.
function answering() {
  const count = 8;
  const turns = some(count, (k) => sheet(k % 2 ? 330 : 262, k % 2 ? 4 : 3, 0.96, { paper: 0 }));
  let front = 0; // which of them is being written
  let typed = 0;
  let shift = 0;
  turns.forEach((turn, k) => {
    turn.each = (o, x, y, r) => {
      if (k === front && typed < r + x / turn.wide + 0.5) hide(o);
    };
  });
  return {
    parts: turns,
    move(t, dt, step, since) {
      const beat = Math.max(since - 0.3, 0) / 1.75;
      const whole = Math.floor(beat);
      shift = whole + smooth(0, 0.42, beat - whole);
      front = mod(whole, count);
      typed = (beat - whole - 0.24) * 9;
      turns.forEach((part, k) => {
        const back = mod(shift - k - 1 + 0.0001, count); // 0 is the newest
        const mine = k % 2 ? -1 : 1; // the reader's own turns are on the right
        const away = smooth(count - 2.6, count - 1.6, back);
        const fresh = k === front ? smooth(0, 0.42, beat - whole) : 1;
        const place = k === front ? 0 : back;
        pose(part, mine * (104 + place * 13), TABLE + 100 + place * 76, 226 - place * 112, mine * -0.2, -0.06, 0, fresh * (1 - away));
        part.light = k % 2 ? 0.05 : 0.94 * Math.exp(-place * 0.24);
        part.paper = k % 2 ? 0.03 : part.light * 0.95;
      });
    },
    beams(add) {
      const sorted = [...turns].filter((part) => part.size > 0.4).sort((a, b) => b.m[11] - a.m[11]);
      sorted.forEach((part, k) => {
        const next = sorted[k + 1];
        if (next) add(next.m[9], next.m[10], next.m[11] - 14, part.m[9], part.m[10], part.m[11] - 14, 0.85 / (1 + k * 0.35), 1.1);
      });
    },
  };
}

// A customer writes on the phone, the agent looks the products up and places the order.
function ordering() {
  const [wide, tall] = [232, 470];
  const phone = [slab(wide + 18, tall + 18, 2.2, { light: 0.1 }), slab(wide, tall, 1.9, { light: 0.015 })];
  const bar = some(2, (k) => slab(k ? 150 : 74, k ? 26 : 9, k ? 0.8 : 0.3, { light: k ? 0.12 : 0.3 }));
  const chat = some(6, (k) => sheet(k % 2 ? 148 : 122, 2, 0.66, { paper: k % 2 ? 0.05 : 0.9 }));
  const count = 7;
  const sides = [0, 1, 2, 3].map((k) => (k * Math.PI) / 2);
  const boxes = some(count, () => some(5, () => sheet(84, 3, 0.8)));
  const slip = sheet(206, 9, 0.84, { paper: 0.02 });
  const chosen = [0, 3, 5];
  let [shown, placed] = [0, 0];
  let ticked = 0;
  slip.each = (o, x, y, r) => {
    o.glow = r === 0 ? 0.94 : r > 1 && ticked > r - 1.4 ? 0.7 : 0.03;
  };
  return {
    parts: [slip, ...phone, ...bar, ...chat, ...boxes.flat()],
    move(t, dt, step, since) {
      shown = follow(shown, step === 1 ? 1 : 0, dt, 4);
      placed = follow(placed, step === 2 ? 1 : 0, dt, 4);
      const aside = Math.max(shown, placed);
      const [px, py, pz] = [between(0, -226, aside), TABLE + 262 + Math.sin(t * 0.9) * 5, between(150, 60, aside)];
      const yaw = between(Math.sin(t * 0.55) * 0.24, 0.5, aside);
      const on = (part, x, y, z, size = 1) =>
        pose(part, px + x * Math.cos(yaw) + z * Math.sin(yaw), py + y, pz - x * Math.sin(yaw) + z * Math.cos(yaw), yaw, -0.02, 0, size);
      on(phone[0], 0, 0, -9);
      on(phone[1], 0, 0, 0);
      on(bar[0], 0, tall / 2 - 16, 6);
      on(bar[1], 0, 26 - tall / 2, 7);
      chat.forEach((part, k) => {
        const high = mod(k / 6 + t * 0.085, 1);
        on(part, k % 2 ? -30 : 40, (high - 0.46) * 372, 14, smooth(0, 0.1, high) * (1 - smooth(0.9, 0.99, high)));
        part.light = k % 2 ? 0.1 : 0.94;
      });
      boxes.forEach((box, k) => {
        const a = (k / count) * TAU + t * between(0.16, 0.5, shown);
        const mine = chosen.indexOf(k);
        // On the table round the phone, then up in front of it, then stacked or gone.
        let x = between(326 * Math.sin(a), 124 + 210 * Math.sin(a), shown);
        let y = between(TABLE + 46, TABLE + 262, shown);
        let z = between(326 * Math.cos(a), 210 * Math.cos(a) - 10, shown);
        let size = between(0.86, 1.02, shown);
        let turn = a;
        const drop = mine < 0 ? 0 : smooth(0.35 + mine * 0.55, 1.05 + mine * 0.55, since);
        if (placed > 0.001) {
          const goal = mine < 0 ? [x, TABLE + 46, z, 0] : [70, TABLE + 46 + mine * 92 + (1 - drop) * 260, 170, 1.08];
          x = between(x, goal[0], placed); y = between(y, goal[1], placed); z = between(z, goal[2], placed);
          size = between(size, goal[3], placed);
          turn = between(turn % TAU, -0.36, placed);
        }
        const facing = shown * bump((mod(a + Math.PI, TAU) - Math.PI) / 0.62);
        box.forEach((side, s) => {
          const half = 43 * size;
          const b = turn + (sides[s] ?? 0);
          if (s < 4) pose(side, x + half * Math.sin(b), y, z + half * Math.cos(b), b, 0, 0, size);
          else pose(side, x, y + half, z, turn, FLAT, 0, size);
          side.light = Math.max(facing * 0.95, mine >= 0 ? placed * drop * 0.24 : 0.03);
        });
      });
      ticked = Math.max(since - 1.5, 0) * 3.4;
      const slid = smooth(0.4, 1.5, since) * placed;
      pose(slip, between(-150, 280, slid), TABLE + 240, between(60, 30, slid), between(0.5, -0.36, slid), -0.04, 0, smooth(0.02, 0.3, slid));
    },
    beams(add, step) {
      if (step !== 1) return;
      const front = boxes.reduce((a, b) => (a[4].m[11] > b[4].m[11] ? a : b))[4].m;
      const { m } = phone[1];
      for (const k of [-1, 0, 1]) add(m[9] + 60, m[10] + k * 90, m[11] + 20, front[9], front[10] - 42, front[11] + 20, 0.65, 1.4);
    },
  };
}

// Requirements, specifications and references, dropped on the table as they come.
function collecting() {
  const papers = some(11, (k) => sheet(180 + noise(k, 71) * 90, 6 + Math.round(noise(k, 72) * 2), 0.76, { paper: 0.02 }));
  return {
    parts: papers,
    move(t, dt, step, since) {
      papers.forEach((part, k) => {
        const fall = smooth(0.1 + k * 0.2, 0.9 + k * 0.2, since);
        const a = noise(k, 73) * TAU;
        const far = 150 * Math.sqrt(noise(k, 74));
        const lift = (1 - fall) * (380 + k * 14);
        const land = fall < 1 ? bump((fall - 0.93) / 0.3) : Math.exp(-(since - 0.9 - k * 0.2) * 2);
        pose(part, far * Math.sin(a) * 1.25, TABLE + 20 + k * 24 + lift + Math.sin(t * 0.8 + k) * 3, far * Math.cos(a), (noise(k, 75) - 0.5) * 1.5 + (1 - fall) * 1.4, FLAT + (noise(k, 76) - 0.5) * 0.22 + (1 - fall) * 0.9, 0, smooth(0, 0.25, fall + 0.02));
        part.light = 0.04 + 0.8 * land;
        part.paper = 0.02 + 0.5 * land;
      });
    },
  };
}

// A deck of slides that comes round, title first.
function presenting() {
  const count = 7;
  const slides = some(count, () => sheet(304, 6, 0.98, { paper: 0.02 }));
  const tall = [4, 2, 3, 1, 4, 3];
  slides.forEach((slide, k) => {
    slide.each = (o, x, y, r) => {
      if (r === 0) return;
      // Text on the left of a slide, a chart on the right of every other one.
      const column = Math.floor((x - 6) / 26);
      if (k % 2 && x > 6) {
        o.plain = true;
        o.glow = 6 - r <= tall[(column + k) % 6] ? 0.2 + slide.light * 0.5 : 0.01;
      } else o.glow = 0.04;
    };
  });
  return {
    parts: slides,
    move(t) {
      slides.forEach((part, k) => {
        const a = (k / count) * TAU + t * 0.34;
        const front = smooth(0.35, 1, Math.cos(a));
        pose(part, 366 * Math.sin(a), TABLE + 170 + front * 56, 310 * Math.cos(a) - 40 + front * 70, a - Math.sin(a) * 0.35, -0.02, 0, between(0.82, 1.14, front));
        part.light = between(0.14, 0.95, front);
      });
    },
  };
}

/* ------------------------------------------------------------------ telling them */

// From one tile to another: `p` runs from 0 to 1, and `wild` is how far it may stray.
function blend(o, a, b, p, i, wild) {
  // What is not in one of the sets grows or shrinks where it is in the other.
  const [spot, missing] = a.h ? [a, b] : [b, a];
  if (!missing.h) for (const key of ["x", "y", "z", "tx", "ty", "tz", "nx", "ny", "nz", "bulk"]) missing[key] = spot[key];
  const e = inOut(p);
  const swing = Math.sin(p * Math.PI) * wild;
  o.x = between(a.x, b.x, e) + (noise(i, 81) - 0.5) * 190 * swing;
  o.y = between(a.y, b.y, e) + (0.2 + noise(i, 82)) * 110 * swing;
  o.z = between(a.z, b.z, e) + (noise(i, 83) - 0.3) * 240 * swing;
  o.w = between(a.w, b.w, e);
  o.h = between(a.h, b.h, e);
  o.bulk = a.bulk || b.bulk ? between(a.bulk || a.h / TILE, b.bulk || b.h / TILE, e) : 0;
  o.glow = Math.max(between(a.glow, b.glow, e), i % 11 ? 0 : swing * 0.85);
  o.plain = p < 0.5 ? a.plain : b.plain;
  const spin = (noise(i, 84) - 0.5) * 2.4 * swing;
  let [nx, ny, nz] = [between(a.nx, b.nx, e) + spin, between(a.ny, b.ny, e) + 1e-3, between(a.nz, b.nz, e) - spin * 0.4];
  let long = Math.hypot(nx, ny, nz) || 1;
  nx /= long; ny /= long; nz /= long;
  let [tx, ty, tz] = [between(a.tx, b.tx, e) + 1e-3, between(a.ty, b.ty, e), between(a.tz, b.tz, e) + spin * 0.3];
  const lean = tx * nx + ty * ny + tz * nz;
  tx -= lean * nx; ty -= lean * ny; tz -= lean * nz;
  long = Math.hypot(tx, ty, tz) || 1;
  o.tx = tx / long; o.ty = ty / long; o.tz = tz / long;
  o.nx = nx; o.ny = ny; o.nz = nz;
}

// `first` is the token its words start with; `told` has the parts for each step, which
// can be the same ones for several of them.
function createStory(widths, first, told) {
  const steps = told.length;
  const acts = [...new Set(told)];
  const table = createTable(widths, first);
  const sets = acts.map(({ parts }) => createSet(widths, first, widths.length - table.space, parts));
  const actOf = (step) => acts.indexOf(told[step]);
  const begun = new Float64Array(steps); // when each step was last lit
  const late = Float32Array.from(widths, (_, i) => noise(i, 80) * LAG);
  const turn = createTurn();
  const lamps = []; // what is lit and stands on the table: where it is, and how brightly
  const [a, b] = [createTile(), createTile()];
  let time = -9;
  let last = 0; // the latest value of `lit`,
  let now = 0; // the step it stands for
  let before = 0; // and the one before that
  let goal = 0;
  let open = 0;
  let speed = 0;
  let fresh = false; // the tiles have just been sent here
  let lights = 0; // how bright the lines between the parts are
  let dusk = 0; // how dark the table is

  function setUp(act, t, dt, step) {
    const { parts } = acts[act];
    for (const part of parts) part.up = Math.max(Math.min(open * 1.45 - part.order * 0.45, Math.max(open, 1)), 0);
    acts[act].move(t, dt, step, Math.max(t - begun[step], 0));
    for (const part of parts) part.awake = 0.1 + 0.9 * Math.min(part.up, 1); // folded, it is hardly lit
    sets[act].turn(turn.m);
  }

  return {
    width: 1000,
    height: 800,
    rests: true, // a copy of it stays while the tiles are elsewhere
    turns: true, // by dragging
    lit: 0, // the step to show; it may count on past the last one, to begin one again
    open: 0, // how far the project is unfolded
    still: false, // whether this is a picture of something at rest
    lift: 0,
    arrive() {
      fresh = true;
    },
    begin(t) {
      const passed = t - time;
      const lit = Math.max(this.lit, 0);
      const step = lit % steps;
      const same = lit === last && this.open === goal && passed >= 0 && passed < 0.3;
      const here = this.still ? same : passed >= 0 && passed < 0.3; // or it was out of sight
      const dt = here ? passed : -1;
      time = t;
      if (here) {
        if (this.open > 0.5 && goal < 0.5) fresh = true;
        goal = this.open;
        // It unfolds like a pop-up book, a little too far and back.
        for (let left = dt; left > 0; left -= 0.017) {
          const by = Math.min(left, 0.017);
          speed += ((goal - open) * 58 - speed * 11) * by;
          open += speed * by;
        }
      } else {
        open = goal = this.open;
        speed = 0;
      }
      if (!here) {
        now = before = step;
        begun[step] = this.still ? t - STEP * 0.74 : t;
      } else if (lit !== last) {
        const start = Math.max(t, begun[now]); // not before the model has unfolded
        before = now;
        now = step;
        begun[step] = start;
      }
      last = lit;
      if (fresh && !this.still) begun[now] = t + LEAD;
      fresh = false;
      const since = Math.max(t - begun[now], 0);
      const shut = 1 - Math.min(Math.max(open, 0), 1);
      this.width = between(1000, 820, shut);
      this.height = between(800, 470, shut);
      turn.set(TILT + shut * 0.26 + view.pitch, Math.sin(t * 0.26) * 0.16 * (1 - shut) + view.yaw);
      // Folded, the table is all there is, so it moves to the middle of its room.
      this.lift = between(26, -TABLE * 0.8, shut);
      table.move(t, open, since, (now + Math.min(since / STEP, 1)) / steps);
      table.turn(turn.m);
      const [act, old] = [actOf(now), actOf(before)];
      if (old !== act && since < FLY + LAG) setUp(old, t, dt, before);
      setUp(act, t, dt, now);
      lamps.length = 0;
      for (const { m, light, awake, size, wide, rows } of sets[act].parts) {
        const bright = light * awake * size;
        if (bright > 0.12 && lamps.length < 24) lamps.push([m[9], m[10], m[11], bright * (wide ? Math.min((wide * (rows ?? 9)) / 900, 1) : 0.8)]);
      }
      lights = act === old ? 1 : smooth(0.5, 1.3, since);
      lights *= smooth(0.8, 1, open);
      dusk = smooth(0.3, 1, open) * 0.5;
    },
    place(i, o) {
      if (table.has(i)) {
        table.place(i, o);
        // The table catches the light of what stands on it, and is dark elsewhere.
        if (o.h && o.glow < 0.5) {
          let more = 0;
          for (const [x, y, z, power] of lamps) {
            const far = ((o.x - x) ** 2 + ((o.y - y) * 0.7) ** 2 + (o.z - z) ** 2) / 62500;
            if (far < 1) more += power * (1 - far) ** 2;
          }
          o.glow = Math.min(o.glow + more * 0.3, Math.max(o.glow, 0.42));
          o.fade = dusk * (1 - Math.min(more * 1.3 + o.glow, 1));
        }
      } else {
        const [act, old] = [actOf(now), actOf(before)];
        const p = old === act ? 1 : (time - begun[now] - late[i]) / FLY;
        if (p >= 1) sets[act].place(i, o);
        else if (p <= 0) sets[old].place(i, o);
        else {
          sets[old].place(i, a);
          sets[act].place(i, b);
          blend(o, a, b, p, i, between(0.25, 1, Math.min(open, 1)));
        }
      }
      o.y += this.lift;
    },
    // The lines of light between the parts: both ends, brightness, and how fast it runs.
    beams(add) {
      if (lights < 0.01) return;
      const { lift } = this;
      acts[actOf(now)].beams?.(
        (ax, ay, az, bx, by, bz, light, flow) => light > 0.01 && add(ax, ay + lift, az, bx, by + lift, bz, light * lights, flow),
        now,
        Math.max(time - begun[now], 0),
      );
    },
    used: () => [table.used, ...sets.map(({ used }) => used)],
  };
}

// The first token of a piece of the CV that starts with these words.
function startOf(words) {
  let text = "";
  const owners = [];
  tokens.forEach((token, i) => {
    for (const letter of token.replace(/\s/g, "")) {
      text += letter;
      owners.push(i);
    }
  });
  return owners[text.indexOf(words.replace(/\s/g, ""))] ?? 0;
}

export function createStories(widths) {
  const tell = (words, ...told) => createStory(widths, startOf(words), told);
  const [team, ask, shop] = [agents(), asking(), ordering()];
  return {
    agents: tell("Enterprise no-code AI agent platform", team, team, team),
    writer: tell("NTTEA", regulations(), adapters(), documents()),
    checker: tell("Rakuyaku", parsing(), searching(), comparing()),
    answers: tell("QA Assist", ask, ask, answering()),
    orders: tell("Linebot Meisei", shop, shop, shop),
    // The CV leaves this project out, so its slides show the skills.
    slides: tell("Skills", collecting(), presenting()),
  };
}
