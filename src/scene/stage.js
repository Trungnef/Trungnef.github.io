// Runs the 3D layer: the CV's tokens, flying from one form to the next as the
// reader moves down the page.
//
// HTML owns the layout. Every element with a data-form is the room for that form,
// and the room nearest to where people read gets the tiles. The canvas lies behind
// the text. It scrolls with the page and is moved back under the viewport on every
// frame, so a form stays in its room even when the browser scrolls first.
//
// Projects are close to each other, so several of them can be on the screen. Where the
// tiles are not, a dim copy of the form waits for them.
import { createForms } from "./forms";
import { TILE, createTile, noise, smooth, view as turned } from "./kit";
import { MOST_BEAMS } from "./light";
import { EYE, STRIDE, createTiles, isSoftware } from "./tiles";

const FOCUS = 0.56; // where people read, as a share of the viewport from its top
const FLIGHT = 1.15; // seconds from one form to the next
const QUEUE = 0.55; // seconds between the first tile and the last one leaving
const REACH = 150; // how far the pointer pushes tiles away
const NEAR = 60; // nearest and furthest that is drawn
const FAR = 5200;
const WIDEST = 1700; // on wider screens the whole scene grows instead of the view
const STILL_AT = 21; // the moment in the life of every form that still pictures show
const DIM = 0.66; // how far a form fades into the dark while the tiles are elsewhere
const SWING = 0.62; // how far a form turns on its way up the screen, in radians
const NOD = 0.2; // and how far it tips over

const clamp = (value, low, high) => Math.min(Math.max(value, low), high);
const wrapped = (value, size) => ((value % size) + size) % size;
const inOut = (x) => (x < 0.5 ? 4 * x * x * x : 1 - (2 - 2 * x) ** 3 / 2);
const out = (x) => 1 - (1 - x) ** 3;
const bump = (distance) => (distance < 1 ? (1 - distance * distance) ** 2 : 0);

// The shortest time between two frames here, in milliseconds: about 33 on devices
// that are saving power, 17 or less on others. Longer ones only mean that the page
// is out of sight for now.
const measureBeat = () =>
  new Promise((resolve) => {
    let shortest = Infinity;
    let before = 0;
    let left = 8;
    const next = (now) => {
      if (before) shortest = Math.min(shortest, now - before);
      before = now;
      if (left--) requestAnimationFrame(next);
      else resolve(Math.min(shortest, 34));
    };
    requestAnimationFrame(next);
  });

// Resolves to { stop, setMotion, software }, or null where WebGL is not available.
// Nothing is drawn until setMotion says whether things may move. After an error it
// stops, takes its picture off the page and tells `onError`.
export async function createStage(host, onError) {
  const software = isSoftware();
  if (software === null) return null;
  const font = document.fonts.load('500 16px "Mona Sans Variable"', "Trung").catch(() => {});
  const [beat] = await Promise.all([measureBeat(), font]);
  if (!host.isConnected) return null;

  const page = document.documentElement;
  const canvas = document.createElement("canvas");
  const copies = software ? 3 : 5; // of the CV, for forms the tiles are not in; a high screen shows many
  const tiles = createTiles(canvas, { software, extra: software ? 110 : 190, copies });
  if (!tiles) return null;
  host.append(canvas);

  const { count, own, widths, inks, data } = tiles;
  const forms = createForms(widths.subarray(0, own), tiles);
  const rooms = [...document.querySelectorAll("[data-form]")].map((element) => ({
    element,
    form: forms[element.dataset.form],
    x: 0,
    y: 0,
    wide: 1,
    tall: 1,
    scale: 1,
    spin: 0, // how far the reader has turned it,
    nod: 0, // tipped it over
    whirl: 0, // and how fast it still turns
    left: new Float64Array(own).fill(-9), // when each tile left
  }));

  // The large titles are slabs as well; the page draws them, so it has to know from
  // which side they are seen.
  const titles = [...document.querySelectorAll("main :is(h1, h2)")].map((element) => ({ element, x: 0, y: 0, lean: [9, 9] }));

  /* --------------------------------------------------------------------- layout */

  const touch = matchMedia("(pointer: coarse)").matches;
  const bleed = touch ? 120 : 60;
  const size = { width: 0, height: 0 }; // of the viewport, in CSS pixels
  const view = { width: 0, height: 0 }; // the same in units of the scene
  let unit = 1; // CSS pixels in one of those units
  let end = count; // the tiles in use: fewer float around on a small screen
  let ratio = 0;
  let scroll = 0; // in units

  function resize(nextRatio) {
    const width = host.clientWidth;
    // Phones resize the viewport whenever their address bar slides away; the
    // bleed covers that, so only real changes reallocate the canvas.
    const height =
      touch && width === size.width && Math.abs(window.innerHeight - size.height) < 120 ? size.height : window.innerHeight;
    if (width === size.width && height === size.height && nextRatio === ratio) return;
    ratio = nextRatio;
    unit = Math.max(width / WIDEST, 1);
    Object.assign(size, { width, height });
    Object.assign(view, { width: width / unit, height: height / unit });
    end = own + Math.round((count - own) * clamp((width * height) / 1.1e6, 0.3, 1));
    canvas.width = Math.round(width * ratio);
    canvas.height = Math.round((height + bleed * 2) * ratio);
    canvas.style.width = `${width}px`;
    canvas.style.height = `${height + bleed * 2}px`;
  }

  // Where the rooms are: 0 is the middle of the page's width and its very top, up is positive.
  function measure() {
    scroll = window.scrollY / unit;
    for (const room of rooms) {
      const { form, element } = room;
      const r = element.getBoundingClientRect();
      const [width, height] = [r.width / unit, r.height / unit];
      const block = (element.closest(".scenic") ?? element).getBoundingClientRect(); // with its text
      room.middle = -((block.top + block.height / 2) / unit + scroll);
      room.x = r.left / unit + width / 2 - view.width / 2;
      room.y = -(r.top / unit + scroll + height / 2);
      Object.assign(room, { wide: width, tall: height });
      form.resize?.(width, height);
    }
    for (const title of titles) {
      const r = title.element.getBoundingClientRect();
      title.x = (r.left + r.width / 2) / unit - view.width / 2;
      title.y = -((r.top + r.height / 2) / unit + scroll);
    }
  }

  // Shows more of that side of each title that faces the eye.
  function leanTitles() {
    for (const title of titles) {
      const y = title.y + scroll + view.height / 2;
      if (Math.abs(y) > view.height * 0.7) continue;
      const lean = [(eye[0] - title.x) / (view.width * 0.5), (y - eye[1]) / (view.height * 0.5)].map((v) => clamp(v, -1, 1));
      if (Math.hypot(lean[0] - title.lean[0], lean[1] - title.lean[1]) < 0.015) continue;
      title.lean = lean;
      title.element.style.setProperty("--lean-x", lean[0].toFixed(3));
      title.element.style.setProperty("--lean-y", lean[1].toFixed(3));
    }
  }

  /* --------------------------------------------------------------------- motion */

  const pointer = { x: 0, y: 0, force: 0, on: false };
  const eye = [0, 0, EYE]; // stands before the active room and moves with the pointer, for depth
  const matrix = new Float32Array(16);
  const ripples = [];
  const tile = createTile();

  const where = new Int8Array(own).fill(-1); // the room a tile is in; -1 on its way
  const leaves = new Float64Array(own); // when it sets off for the active room
  const again = new Uint8Array(own); // 1: it was still flying when it was sent on, 2: it is new
  const from = new Float32Array(own * STRIDE);
  const beams = new Float32Array(MOST_BEAMS * 8); // the lines of light in this picture
  let lines = 0; // how many of those there are
  const shown = new Int8Array(copies).fill(-1); // the room each copy is in
  let odd = false;
  let active = -1;
  let arrived = 0; // when the tiles set off for it
  let asked = null; // the project that has just been opened, and where the page was then
  let held = null; // the room the reader is turning
  let motion = false;
  let pace = 0; // eases between standing still and running
  let time = STILL_AT; // runs the forms
  let clock = 0; // runs the flights

  function write(at, o, scale, x, y, ink, dim = 0) {
    data[at] = x + o.x * scale;
    data[at + 1] = y + o.y * scale;
    data[at + 2] = o.z * scale;
    data[at + 3] = o.glow;
    data[at + 4] = o.tx; data[at + 5] = o.ty; data[at + 6] = o.tz;
    data[at + 7] = o.w * scale;
    data[at + 8] = o.nx; data[at + 9] = o.ny; data[at + 10] = o.nz;
    data[at + 11] = o.h * scale;
    data[at + 12] = o.plain ? 0 : ink;
    data[at + 13] = 1 - (1 - o.fade) * (1 - dim);
    data[at + 14] = (o.bulk || o.h / TILE) * scale;
  }

  function putInRoom(i, room) {
    tile.plain = false;
    tile.fade = tile.bulk = 0;
    room.form.place(i, tile);
    // A form's spare tiles wait at its heart, too small to see.
    if (!tile.h) tile.x = tile.y = tile.z = tile.w = tile.glow = 0;
    write(i * STRIDE, tile, room.scale, room.x, room.y, inks[i]);
  }

  // The dim copy of a form, without the tiles that are there themselves. Those that are
  // about to land shrink it away; it fades in behind those that leave.
  function putCopy(copy, r) {
    const room = rooms[r];
    const base = count + copy * own;
    shown[copy] = r;
    for (let i = 0; i < own; i++) {
      const at = (base + i) * STRIDE;
      data[at + 11] = 0;
      if (where[i] === r) continue;
      const size = r === active ? 1 - smooth(again[i] ? 0.6 : 0.72, 0.97, (clock - leaves[i]) / FLIGHT) : 1;
      if (size < 0.02) continue;
      tile.plain = false;
      tile.fade = tile.bulk = 0;
      room.form.place(i, tile);
      if (!tile.h) continue;
      tile.w *= size;
      tile.h *= size;
      write(at, tile, room.scale, room.x, room.y, inks[i], DIM * smooth(0, 0.7, clock - room.left[i]));
    }
  }

  function fly(i, room) {
    const at = i * STRIDE;
    if (where[i] >= 0) {
      from.set(data.subarray(at, at + STRIDE), at);
      rooms[where[i]].left[i] = clock;
      where[i] = -1;
    }
    const age = (clock - leaves[i]) / FLIGHT;
    putInRoom(i, room);
    if (age >= 1) {
      where[i] = active;
      again[i] = 0;
      return;
    }
    // From too far away to see, it comes in over the edge of the screen instead.
    const gap = from[at + 1] - data[at + 1];
    const most = view.height * 1.25;
    if (Math.abs(gap) > most) {
      from[at] = (noise(i, 21) - 0.5) * view.width * 1.5;
      from[at + 1] = data[at + 1] + Math.sign(gap) * most * (0.75 + noise(i, 22) * 0.25);
      from[at + 2] = -500 + noise(i, 23) * 700;
    }
    const p = again[i] ? out(age) : inOut(age);
    for (let k = 0; k < STRIDE; k++) data[at + k] = from[at + k] + (data[at + k] - from[at + k]) * p;
    // It swings out towards the reader on the way and turns over once.
    const swing = Math.sin(p * Math.PI);
    data[at] += (noise(i, 24) - 0.5) * 240 * swing;
    data[at + 1] += (noise(i, 25) - 0.5) * 160 * swing;
    data[at + 2] += (60 + noise(i, 26) * 330) * swing;
    // Some light up, but not while the page opens and people read who this is.
    if (again[i] === 2) data[at + 3] *= p;
    else if (i % 9 === 0) data[at + 3] = Math.max(data[at + 3], swing * 0.9);
    straighten(at, swing * (noise(i, 27) - 0.5) * 2);
  }

  // Makes the two directions of a tile perpendicular again, after turning it by `spin`.
  function straighten(at, spin) {
    let [nx, ny, nz] = [data[at + 8] + spin, data[at + 9] - spin, data[at + 10] + 1e-3];
    let size = Math.hypot(nx, ny, nz) || 1;
    nx /= size; ny /= size; nz /= size;
    let [tx, ty, tz] = [data[at + 4] + 1e-3, data[at + 5], data[at + 6]];
    const lean = tx * nx + ty * ny + tz * nz;
    tx -= lean * nx; ty -= lean * ny; tz -= lean * nz;
    size = Math.hypot(tx, ty, tz) || 1;
    data[at + 4] = tx / size; data[at + 5] = ty / size; data[at + 6] = tz / size;
    data[at + 8] = nx; data[at + 9] = ny; data[at + 10] = nz;
  }

  // Loose tokens that float far behind the text, all the way down the page. A few
  // are lit; those stay furthest back, where they are too small to disturb the text.
  function drift(i) {
    const lit = i % 26 === 0;
    const z = lit ? -1900 - noise(i, 31) * 900 : -900 - noise(i, 31) * 1700;
    const room = ((EYE - z) / EYE) * 1.25;
    const tall = view.height * room;
    const middle = -(scroll + view.height / 2);
    const turn = noise(i, 32) * 6.283 + time * (0.1 + noise(i, 33) * 0.12);
    const yaw = Math.sin(turn) * 1.1;
    const nod = Math.cos(turn * 0.8) * 0.5;
    tile.x = (noise(i, 34) - 0.5) * view.width * room;
    tile.y = middle + wrapped(noise(i, 35) * tall + time * (7 + noise(i, 36) * 9) - middle, tall) - tall / 2;
    tile.z = z;
    tile.tx = Math.cos(yaw); tile.ty = 0; tile.tz = -Math.sin(yaw);
    tile.nx = Math.sin(yaw) * Math.cos(nod); tile.ny = Math.sin(nod); tile.nz = Math.cos(yaw) * Math.cos(nod);
    // They shrink away before they get behind the menu.
    const above = ((tile.y - middle) * EYE) / (EYE - z) - view.height / 2;
    const size = clamp((-90 - above) / 60, 0, 1);
    tile.w = widths[i] * size;
    tile.h = TILE * size;
    tile.glow = lit ? 0.6 : 0;
    tile.plain = false;
    tile.fade = lit ? 0 : 0.3;
    tile.bulk = 0;
    write(i * STRIDE, tile, 1, 0, 0, 0.12);
  }

  // The pointer pushes tiles aside and lights them; a click sends a ring of light out.
  function disturb(at) {
    const near = EYE / (EYE - data[at + 2]);
    const x = eye[0] + (data[at] - eye[0]) * near - pointer.x;
    const y = eye[1] + (data[at + 1] + scroll + view.height / 2 - eye[1]) * near - pointer.y;
    let force = pointer.force * bump(Math.hypot(x, y) / REACH);
    for (const ripple of ripples) {
      const far = Math.hypot(x + pointer.x - ripple.x, y + pointer.y - ripple.y);
      force += (1 - ripple.age) * bump(Math.abs(far - ripple.age * 900) / 110);
    }
    force *= Math.min((44 / Math.max(data[at + 11], 1)) ** 2, 1); // a whole page is too heavy
    if (force < 0.004) return;
    const push = force * 34;
    data[at] += data[at + 8] * push;
    data[at + 1] += data[at + 9] * push;
    data[at + 2] += data[at + 10] * push;
    data[at + 3] = Math.min(data[at + 3] + force * 0.85, 1);
  }

  const isOpen = ({ element }) => element.dataset.open === "yes";
  const onScreen = ({ y, tall }, margin) => Math.abs(y + scroll + view.height / 2) < (view.height + tall) / 2 + margin;

  // Sends the tiles on when the reader has reached another room or opened a project.
  function assign() {
    const focus = -(scroll + view.height * FOCUS);
    if (asked && (Math.abs(asked.scroll - scroll) > view.height * 0.5 || !isOpen(asked.room) || !onScreen(asked.room, 0))) asked = null;
    const away = (room, r) =>
      room === asked?.room ? -1 : Math.max(Math.abs(room.middle - focus) - (r === active ? 60 : 0) - (isOpen(room) ? 70 : 0), 0);
    const next = rooms.reduce((best, room, r) => (away(room, r) < away(rooms[best], best) ? r : best), 0);
    if (next === active) return;
    const first = active < 0;
    active = next;
    arrived = clock;
    rooms[active].form.arrive?.();
    rooms.forEach(({ element }, r) => element.toggleAttribute("data-here", r === active)); // its light goes on
    for (let i = 0; i < own; i++) {
      const at = i * STRIDE;
      const queue = QUEUE * ((i % 420) / 420) * (0.8 + noise(i, 20) * 0.4);
      if (first) {
        // On arrival they come out of the dark.
        from.set([(noise(i, 1) - 0.5) * view.width * 3, -(scroll + view.height / 2) + (noise(i, 2) - 0.5) * view.height * 3, -3400 - noise(i, 3) * 900, 0], at);
        from.set([1, 0, 0, widths[i], 0, 0, 1, TILE, inks[i], 0, 1], at + 4);
        leaves[i] = clock + queue * 1.4;
        again[i] = 2;
      } else if (where[i] < 0) {
        from.set(data.subarray(at, at + STRIDE), at);
        leaves[i] = clock;
        again[i] = 1;
      } else {
        leaves[i] = clock + queue;
      }
    }
  }

  /* -------------------------------------------------------------------- drawing */

  // Looks at the page as if through a window: moving the eye leaves the page where
  // it is and shifts what lies behind or in front of it.
  function look() {
    const across = view.width / 2;
    const down = view.height / 2 + bleed / unit;
    const deep = (FAR + NEAR) / (NEAR - FAR);
    matrix.set([EYE / across, 0, 0, 0]);
    matrix.set([0, EYE / down, 0, 0], 4);
    matrix.set([-eye[0] / across, -eye[1] / down, deep, -1], 8);
    matrix.set([0, ((scroll + view.height / 2) * EYE) / down, (2 * FAR * NEAR) / (NEAR - FAR) - deep * EYE, EYE], 12);
  }

  // The part of the scene where shadows fall: around one room.
  const around = ({ x, y, scale }) => [x, y, 0, 640 * scale];

  function draw() {
    canvas.style.transform = `translate3d(0, ${scroll * unit - bleed}px, 0)`;
    look();
    tiles.clear();
    const lookAt = [eye[0], eye[1] - scroll - view.height / 2, EYE];
    for (let i = own; i < end; i++) drift(i);
    lines = 0;
    if (pace > 0 || motion) {
      const room = rooms[active];
      let used = 1 << active;
      let away = false; // whether some tiles have not landed yet
      for (const r of where) {
        if (r >= 0) used |= 1 << r;
        away ||= r !== active;
      }
      // A copy that only waits is brought up to date in every other picture.
      const waiting = [];
      odd = !odd;
      rooms.forEach((other, r) => {
        const copied = other.form.rests && waiting.length < copies && (r !== active || away) && onScreen(other, 120);
        const needed = used & (1 << r);
        const fresh = needed || shown[waiting.length] !== r || odd === Boolean(waiting.length % 2);
        if (needed || (copied && fresh)) begin(other);
        if (copied) waiting.push(fresh ? r : -1);
      });
      for (let i = 0; i < own; i++) {
        if (where[i] === active) putInRoom(i, room);
        else if (clock >= leaves[i]) fly(i, room);
        else if (where[i] >= 0) putInRoom(i, rooms[where[i]]);
        else data.set(from.subarray(i * STRIDE, (i + 1) * STRIDE), i * STRIDE);
        if (pointer.force > 0.01 || ripples.length) disturb(i * STRIDE);
      }
      waiting.forEach((r, copy) => r >= 0 && putCopy(copy, r));
      const here = smooth(FLIGHT, FLIGHT + QUEUE + 0.4, clock - arrived);
      connect(room, here);
      tiles.draw(matrix, lookAt, [[own, end], [0, own], [count, count + waiting.length * own]], around(room), here * 0.85);
      tiles.beams(matrix, lookAt, time, beams, lines);
      tiles.finish();
      return;
    }
    // At rest every room shows its own form at once. Moving on starts from there.
    where.fill(active);
    again.fill(0);
    tiles.draw(matrix, lookAt, [[own, end]]);
    const before = eye[0];
    for (const room of rooms) {
      if (!onScreen(room, 200)) continue;
      eye[0] = lookAt[0] = room.form.turns ? room.x : 0;
      look();
      begin(room, true);
      for (let i = 0; i < own; i++) putInRoom(i, room);
      tiles.draw(matrix, lookAt, [[0, own]], around(room), 0.85);
      lines = 0;
      connect(room, 1);
      tiles.beams(matrix, lookAt, time, beams, lines);
    }
    eye[0] = before;
    tiles.finish();
  }

  // Gets a form ready for this picture: what the page asks of it and how it is turned.
  function begin(room, still = false) {
    const { form, element, x } = room;
    form.lit = Number(element.dataset.lit ?? -1);
    form.open = element.dataset.open === "yes" ? 1 : element.dataset.open === "ajar" ? 0.16 : 0;
    form.still = still;
    form.lean = (x - eye[0]) / EYE;
    const off = still ? 0 : clamp((room.y + scroll + view.height / 2) / view.height, -0.8, 0.8);
    turned.yaw = room.spin + off * SWING;
    turned.pitch = room.nod + off * NOD;
    form.begin(time);
    room.scale = form.width ? Math.min(room.wide / form.width, room.tall / form.height) : 1;
  }

  // The lines of light between the parts of a form.
  function connect({ form, scale, x, y }, strength) {
    if (strength < 0.01) return;
    form.beams?.((ax, ay, az, bx, by, bz, light, flow) => {
      if (lines === MOST_BEAMS) return;
      beams.set([x + ax * scale, y + ay * scale, az * scale, light * strength, x + bx * scale, y + by * scale, bz * scale, flow], lines++ * 8);
    });
  }

  /* ----------------------------------------------------------------- frame loop */

  // Pixels drawn for one CSS pixel. On the processor there are fewer of them while
  // things move, and `effort` lowers their number further where that is too slow.
  const sharp = () => (software ? 2 : Math.min(window.devicePixelRatio, 2));
  const full = () => (software ? 1.25 : sharp());
  const quick = () => full() * effort;
  const least = () => Math.min((software ? 0.6 : 0.8) / full(), 1);
  let effort = 1;
  let late = Math.max(software ? 46 : 24, beat * 1.4); // a frame that took too long
  let mean = beat; // how long frames take
  let before = 0; // and took at full effort
  let calm = 0; // frames on time, one after another
  let patience = 300; // how many of them it takes to try more pixels again
  let frameId = 0;
  let last = 0;
  let slow = 0;
  let moved = 0; // when the page last scrolled
  let stale = false; // the layout changed
  let live = true;
  let touched = performance.now(); // when the reader last did something
  let asleep = false; // because nobody has, for a while

  function frame(now) {
    frameId = 0;
    if (!live || document.hidden) return;
    try {
      step(now);
    } catch (error) {
      stop();
      onError(error);
    }
  }

  function step(now) {
    const scrolled = window.scrollY / unit !== scroll;
    // On the processor, every other frame is enough for things that only float.
    if (software && last && !scrolled && !stale && now - last < 30) return void wake();
    const since = last ? now - last : 16;
    const dt = Math.min(since, 60) / 1000;
    last = now;

    // To spare the battery and the processor, it comes to rest when nobody is using it.
    const running = motion && !((software || touch) && now - touched > 60000);
    pace = clamp(pace + (running ? dt : -dt) * 1.6, 0, 1);
    // The page tells no story while its model does not move.
    if (asleep !== (motion && !running)) {
      asleep = !asleep;
      rooms[active]?.element.toggleAttribute("data-here", !asleep);
      if (!asleep) rooms[active]?.form.arrive?.(); // then it starts again
    }
    time += dt * pace;
    // Where frames are slow, forms move slower, but tiles still arrive on time.
    clock += (Math.min(since, 250) / 1000) * Math.max(pace, 0.25);

    if (stale) {
      stale = false;
      resize(motion ? quick() : sharp());
      measure();
    }
    scroll = window.scrollY / unit;
    if (scrolled) moved = now;
    assign();

    const follow = pace > 0 ? 1 - Math.exp(-dt * 5) : 0;
    // Models are small and easily disturbed, and they stay whole while they are turned.
    const gentle = rooms[active].form.rests ? 0.4 : 1;
    pointer.force += ((pointer.on && !held ? gentle : 0) - pointer.force) * follow;
    const { form, x } = rooms[active];
    const front = form.turns ? x : 0;
    eye[0] += (front + (pointer.on ? (pointer.x - front) * 0.2 : Math.sin(time * 0.31) * 26) - eye[0]) * follow * 0.6;
    eye[1] += ((pointer.on ? pointer.y * 0.2 : Math.cos(time * 0.27) * 18) - eye[1]) * follow * 0.6;
    for (const ripple of ripples) ripple.age += dt / 1.1;
    while (ripples.length && ripples[0].age >= 1) ripples.shift();
    for (const room of rooms) settle(room, dt);
    if (running) leanTitles();

    if (pace > 0 || motion) {
      tune(since);
      draw();
      if (pace > 0 || running) return void wake();
    }
    last = 0;
    // Everything has stopped, so it is drawn sharply; on the processor that takes too
    // long for every step of a scroll.
    const passing = software && now - moved < 120;
    if (!passing || scrolled) {
      resize(passing ? quick() : sharp());
      draw();
    }
    if (passing) wake();
  }

  // A form that has been let go turns on for a while and then comes back to its front.
  function settle(room, dt) {
    if (room === held || !(room.spin || room.nod || room.whirl)) return;
    room.spin = wrapped(room.spin + room.whirl * dt + Math.PI, Math.PI * 2) - Math.PI;
    room.whirl *= Math.exp(-dt * 1.7);
    const back = pace * (1 - smooth(0.05, 0.5, Math.abs(room.whirl)));
    room.spin -= room.spin * (1 - Math.exp(-dt * 0.7 * back));
    room.nod -= room.nod * (1 - Math.exp(-dt * 0.9 * back));
    if (Math.abs(room.whirl) < 1e-3 && Math.abs(room.spin) < 1e-3 && Math.abs(room.nod) < 1e-3) room.whirl = room.spin = room.nod = 0;
  }

  // Trades resolution for speed when frames keep arriving late, and gives it back once
  // they are on time. Where fewer pixels do not help, as on a phone that has begun to
  // save power, it goes back to all of them and accepts the pace.
  function tune(since) {
    const overdue = since > late;
    slow = overdue ? slow + 1 : Math.max(slow - 0.5, 0);
    calm = overdue ? 0 : calm + 1;
    mean += (Math.min(since, 100) - mean) * 0.12;
    if (slow > 14) {
      slow = 0;
      if (effort === 1) before = mean;
      if (tiles.rich && effort < 0.7) {
        tiles.rich = false; // shadows and glow go before the picture gets blurred
      } else if (effort > least()) {
        effort = Math.max(effort * 0.82, least());
      } else if (mean > before * 0.85) {
        effort = 1;
        late = mean * 1.4;
      }
    } else if (effort < 1 && calm > patience) {
      effort = Math.min(effort / 0.82, 1);
      patience *= 2;
      calm = 0;
    }
    resize(quick());
  }

  function wake() {
    if (!frameId && live) frameId = requestAnimationFrame(frame);
  }

  // The reader did something.
  function stir() {
    touched = performance.now();
    wake();
  }

  function refresh() {
    stale = true;
    wake();
  }

  function setMotion(on) {
    if (active < 0 && on) pace = 1;
    motion = on;
    stir();
  }

  /* --------------------------------------------------------------------- events */

  const spotOf = ({ clientX, clientY }) => ({ x: clientX / unit - view.width / 2, y: view.height / 2 - clientY / unit });

  function onPointerMove(event) {
    if (event.pointerType === "touch") return;
    Object.assign(pointer, spotOf(event), { on: true });
    if (motion) stir();
  }

  function onPointerDown(event) {
    if (!motion) return;
    ripples.push({ ...spotOf(event), age: 0 });
    if (ripples.length > 3) ripples.shift();
    stir();
  }

  function onPointerLeave() {
    pointer.on = false;
  }

  // Dragging a form sideways turns it. On a touch screen, up and down still scrolls.
  function grab(room, event) {
    if (!room.form.turns || event.button) return;
    let { clientX, clientY, timeStamp } = event;
    held = room;
    room.whirl = 0;
    const drop = new AbortController();
    const move = (next) => {
      if (next.pointerId !== event.pointerId) return;
      const [across, down] = [next.clientX - clientX, next.clientY - clientY];
      const took = Math.max(next.timeStamp - timeStamp, 1) / 1000;
      ({ clientX, clientY, timeStamp } = next);
      room.spin += across * 0.0062;
      if (next.pointerType !== "touch") room.nod = clamp(room.nod + down * 0.003, -0.3, 0.7);
      room.whirl += (clamp((across * 0.0062) / took, -5, 5) - room.whirl) * 0.4;
      room.element.toggleAttribute("data-held", true);
      page.toggleAttribute("data-turned", true); // the page need not explain it any more
      stir();
    };
    const end = (next) => {
      if (next.pointerId !== event.pointerId) return;
      drop.abort();
      held = null;
      if (!motion || next.timeStamp - timeStamp > 90) room.whirl = 0;
      room.element.removeAttribute("data-held");
      stir();
    };
    const options = { passive: true, signal: AbortSignal.any?.([drop.signal, listeners.signal]) ?? drop.signal };
    window.addEventListener("pointermove", move, options);
    window.addEventListener("pointerup", end, options);
    window.addEventListener("pointercancel", end, options);
  }

  function onContextLost(event) {
    event.preventDefault();
    live = false;
    cancelAnimationFrame(frameId);
    frameId = 0;
  }

  function onContextRestored() {
    tiles.build();
    live = true;
    refresh();
  }

  const resized = new ResizeObserver(refresh);
  // Skills and steps light up in turn by themselves, so that does not count as the
  // reader's doing. Opening a project does, and brings the tiles there.
  const relit = new MutationObserver((changes) => {
    for (const { target, attributeName } of changes) {
      const room = rooms.find(({ element }) => element === target);
      if (attributeName === "data-open") {
        if (isOpen(room) && active >= 0) asked = { room, scroll };
        stir();
      } else if (!motion || room === rooms[active]) wake();
    }
  });
  const listeners = new AbortController();
  const on = (target, type, handler, passive = true) => target.addEventListener(type, handler, { passive, signal: listeners.signal });

  function stop() {
    live = false;
    cancelAnimationFrame(frameId);
    resized.disconnect();
    relit.disconnect();
    listeners.abort();
    tiles.dispose();
    canvas.remove();
  }

  resize(quick());
  measure();
  resized.observe(host);
  for (const room of rooms) {
    relit.observe(room.element, { attributeFilter: ["data-lit", "data-open"] });
    resized.observe(room.element);
    on(room.element, "pointerdown", (event) => grab(room, event));
  }
  on(window, "resize", refresh);
  on(window, "scroll", stir);
  on(window, "keydown", () => motion && stir());
  on(window, "pointermove", onPointerMove);
  on(window, "pointerdown", onPointerDown);
  on(page, "pointerleave", onPointerLeave);
  on(document, "visibilitychange", stir);
  on(canvas, "webglcontextlost", onContextLost, false);
  on(canvas, "webglcontextrestored", onContextRestored);
  return { stop, setMotion, software };
}
