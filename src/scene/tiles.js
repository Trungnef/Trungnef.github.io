// Draws the tiles: one slab for every token of the CV.
//
// All of them are a single mesh whose vertices look up their tile in a small
// texture. Renderers that run on the processor pay dearly for every separate
// object or instance, and this way there are none. A graphics card also gets
// polished tiles that mirror a studio, soft shadows, and a glow around what is lit.
import { createProgram } from "./gl";
import { noise } from "./kit";
import { createBeams, createGlow } from "./light";
import { keys, skills, tokens, words } from "./tokens.json";

export const EYE = 1300; // from the reader's eye to the page, in CSS pixels
// A tile is described by: the middle (3 numbers), how brightly it is lit, the way
// its text runs (3), its width, the way it faces (3), its height, how white its text
// is, how far it has faded into the dark, and the scale of its text, edges and corners.
export const STRIDE = 15;
const PACKED = 20; // those, a number of its own, and from 16 on where its text is on the atlas
const COLUMNS = 8; // tiles beside each other in the texture that describes them
const SHADE = 1024; // pixels of the shadow map, each way

const FONT = '500 16px "Mona Sans Variable", sans-serif';
const PADDING = 9; // beside the text on a tile
const ROW = 22; // height of a line of text on the atlas
const SOFTWARE = /swiftshader|basic render|llvmpipe|software|warp/i;

// The slab: a back and a front, whose corners the shader rounds, and the wall
// between them with its corners cut. A point is a side of the tile (x, y), the way
// out of the rounded corner (x, y), and 1 for the front, -1 for the back or 0 for
// the wall, then the end of the wall it is on.
const SQUARE = [[1, 1], [-1, 1], [-1, -1], [1, -1]];
const OUTLINE = SQUARE.flatMap(([x, y]) => (x * y > 0 ? [[x, y, x, 0], [x, y, 0, y]] : [[x, y, 0, y], [x, y, x, 0]]));
const POINTS = [
  ...SQUARE.map(([x, y]) => [x, y, x, y, -1, -1]),
  ...OUTLINE.map((point) => [...point, 0, 1]),
  ...OUTLINE.map((point) => [...point, 0, -1]),
  ...SQUARE.map(([x, y]) => [x, y, x, y, 1, 1]),
];
const WALL = OUTLINE.flatMap((_, i) => {
  const j = (i + 1) % OUTLINE.length;
  return [12 + i, 12 + j, 4 + j, 12 + i, 4 + j, 4 + i];
});
// What there is to see of a tile: one of its sides, and its wall unless it is far off.
const FRONT = 1;
const WALLED = 2;
const FACES = [
  [0, 2, 1, 0, 3, 2],
  [20, 21, 22, 20, 22, 23],
];
FACES.push([...FACES[0], ...WALL], [...WALL, ...FACES[1]]);

const glsl = (rows) => rows.map((row) => `vec${row.length}(${row.map((v) => v.toFixed(1)).join(", ")})`).join(", ");

// The lights: a large one overhead on the left and a strip on the right.
const LIGHTS = `
const vec3 LAMP = normalize(vec3(-0.42, 0.78, 0.46));
const vec3 STRIP = normalize(vec3(0.86, 0.22, -0.32));`;

// Where a corner of a tile is. With DEPTH it is seen from the lamp, for the shadows.
const vertex = (options) => `#version 300 es
${options}
precision highp float;
precision highp sampler2D;
uniform mat4 uView;
uniform vec3 uEye;
uniform sampler2D uTiles;
uniform int uFirst;
#ifndef DEPTH
out vec2 vAt;
flat out vec2 vHalf;
flat out vec4 vText;
flat out vec4 vMark; // front, ink, light, dark
#ifdef FINE
uniform mat4 uLamp;
out vec3 vWorld;
out vec3 vNormal;
out vec3 vShade;
#else
out vec3 vLook; // brightness, shine, fog
#endif
#endif

const vec4 CORNER[24] = vec4[24](${glsl(POINTS.map((point) => point.slice(0, 4)))});
const vec2 SIDE[24] = vec2[24](${glsl(POINTS.map((point) => point.slice(4)))});
const float ROUND = 5.0;
const float DEEP = 5.0;
${LIGHTS}

void main() {
  int tile = uFirst + gl_VertexID / 24;
  ivec2 row = ivec2(tile % ${COLUMNS} * ${PACKED / 4}, tile / ${COLUMNS});
  vec4 corner = CORNER[gl_VertexID % 24];
  vec2 side = SIDE[gl_VertexID % 24];
  vec4 spot = texelFetch(uTiles, row, 0);
  vec4 along = texelFetch(uTiles, row + ivec2(1, 0), 0);
  vec4 face = texelFetch(uTiles, row + ivec2(2, 0), 0);

  vec4 more = texelFetch(uTiles, row + ivec2(3, 0), 0);

  float s = more.z;
  vec2 size = vec2(along.w, face.w) / s * 0.5;
  vec3 up = cross(face.xyz, along.xyz);
  vec2 at = corner.xy * (size - ROUND) + corner.zw * ROUND;
  vec3 world = spot.xyz + (along.xyz * at.x + up * at.y + face.xyz * side.y * DEEP * 0.5) * s;
  gl_Position = uView * vec4(world, 1.0);
#ifndef DEPTH
  vec3 normal = side.x == 0.0 ? along.xyz * corner.z + up * corner.w : face.xyz * side.x;
#ifdef FINE
  // No two tiles lie quite level, so each of them catches the light at its own moment.
  float own = fract(more.w * 7.31);
  vWorld = world;
  vNormal = normalize(normal + (along.xyz * (more.w - 0.5) + up * (own - 0.5)) * 0.11);
  vShade = (uLamp * vec4(world + normal * 3.0 * s, 1.0)).xyz * 0.5 + 0.5;
#else
  vec3 look = uEye - world;
  float far = length(look);
  look /= far;
  vec3 bounce = reflect(-look, normal);
  float key = max(dot(normal, LAMP), 0.0);
  float shine = smoothstep(0.35, 1.0, dot(bounce, LAMP)) + 0.55 * smoothstep(0.72, 1.0, dot(bounce, STRIP));
  vLook = vec3(0.5 + 0.62 * key + 0.12 * normal.y, shine, smoothstep(${(EYE + 120).toFixed(1)}, ${(EYE + 2300).toFixed(1)}, far));
#endif
  vAt = at;
  vHalf = size;
  vText = texelFetch(uTiles, row + ivec2(4, 0), 0);
  vMark = vec4(side.x, more.x, spot.w, more.y);
#endif
}`;

const fragment = (options) => `#version 300 es
${options}
precision highp float;
uniform sampler2D uAtlas;
uniform vec2 uAtlasSize;
in vec2 vAt;
flat in vec2 vHalf;
flat in vec4 vText;
flat in vec4 vMark;
out vec4 color;

const vec3 GRAPHITE = vec3(0.190, 0.200, 0.218);
const vec3 WHITE = vec3(0.955, 0.962, 0.975);
const vec3 DISTANCE = vec3(0.078, 0.083, 0.092);
${LIGHTS}

#ifdef FINE
precision highp sampler2DShadow;
uniform vec3 uEye;
uniform sampler2DShadow uShade;
uniform float uShadow; // how dark the shadows are
in vec3 vWorld;
in vec3 vNormal;
in vec3 vShade;

// How much of the lamp reaches this spot.
float lit(float facing) {
  if (uShadow == 0.0 || any(greaterThan(abs(vShade - 0.5), vec3(0.496)))) return 1.0;
  const vec2 SPOTS[8] = vec2[8](vec2(-0.7, -0.3), vec2(0.6, -0.7), vec2(0.2, 0.8), vec2(-0.4, 0.5), vec2(0.9, 0.2), vec2(-0.1, -0.9), vec2(-1.0, 0.1), vec2(0.1, 0.1));
  // Seen at a slant, a surface would throw shadows on itself, so it is held a little nearer.
  float near = vShade.z - 0.0012 - 0.0021 * min(sqrt(1.0 - facing * facing) / max(facing, 0.05), 6.0);
  float sum = 0.0;
  for (int i = 0; i < 8; i++) sum += texture(uShade, vec3(vShade.xy + SPOTS[i] * ${(3.4 / SHADE).toFixed(6)}, near));
  return 1.0 - uShadow * (1.0 - sum / 8.0);
}

// What a polished tile mirrors, looking the way of \`r\`: a softbox overhead, a wide
// pale wall behind the table and a strip of light on the right.
float studio(vec3 r) {
  vec2 top = r.xz / max(r.y, 1e-3);
  float box = step(0.0, r.y) * (1.0 - smoothstep(0.35, 0.95, abs(top.x + 0.45))) * (1.0 - smoothstep(0.2, 0.75, abs(top.y - 0.5)));
  float wall = smoothstep(0.12, 0.95, r.y) * smoothstep(0.35, -0.75, r.z) * (1.0 - 0.55 * smoothstep(0.0, 0.9, abs(r.x + 0.2)));
  vec2 side = r.yz / max(r.x, 1e-3);
  float strip = step(0.0, r.x) * (1.0 - smoothstep(0.4, 1.3, abs(side.x - 0.1))) * (1.0 - smoothstep(0.08, 0.3, abs(side.y + 0.2)));
  return box + 0.5 * wall + 0.8 * strip;
}
#else
in vec3 vLook;
#endif

void main() {
  float light = vMark.z;
#ifdef FINE
  vec3 look = uEye - vWorld;
  float far = length(look);
  look /= far;
  vec3 normal = normalize(vNormal);
  float facing = max(dot(normal, LAMP), 0.0);
  float lamp = lit(facing);
  float key = facing * lamp;
  float edge = pow(1.0 - clamp(dot(look, normal), 0.0, 1.0), 4.0);
  float mirror = studio(reflect(-look, normal)) * mix(0.62, 1.0, lamp);
  vec3 body = GRAPHITE * (0.46 + 0.95 * key + 0.1 * normal.y + 0.16 * max(normal.z, 0.0)) + mirror * (0.12 + 0.6 * edge) * vec3(0.96, 0.98, 1.0);
  float fog = smoothstep(${(EYE + 160).toFixed(1)}, ${(EYE + 2300).toFixed(1)}, far);
#else
  vec3 body = GRAPHITE * vLook.x + 0.15 * vLook.y;
  float fog = vLook.z;
#endif
  body = mix(body, WHITE, light);
  float cover = 1.0;
  if (vMark.x == 0.0) {
    body *= mix(0.55, 0.72, light);
  } else {
    // Rounded corners with smooth edges, from the distance to the outline.
    vec2 q = abs(vAt) - vHalf + 5.0;
    float inside = 5.0 - length(max(q, 0.0)) - min(max(q.x, q.y), 0.0);
    cover = clamp(inside / fwidth(inside), 0.0, 1.0);
    if (cover < 0.02) discard;
    if (vMark.x < 0.0) {
      body *= mix(0.62, 0.72, light);
    } else {
      // The upper rim catches the light; the text is white on graphite, black on white.
      float rim = 1.0 - smoothstep(0.5, 2.0, inside);
      body += rim * (0.04 + 0.14 * smoothstep(-0.2, 1.0, vAt.y / vHalf.y)) * (1.0 - light);
      vec2 uv = clamp(vec2(vAt.x, -vAt.y) + vText.zw * 0.5, vec2(0.0), vText.zw);
      float ink = texture(uAtlas, (vText.xy + uv) / uAtlasSize).r * step(0.01, vMark.y);
      vec3 print = mix(vec3(0.66 + 0.34 * vMark.y), vec3(0.06), smoothstep(0.36, 0.5, light));
      body = mix(body, print, ink * mix(0.45 + 0.55 * vMark.y, 1.0, light));
    }
  }
  body = mix(body, DISTANCE, fog * (1.0 - 0.35 * light));
  color = vec4(mix(body, DISTANCE, vMark.w) * cover, cover);
}`;

const NOTHING = `#version 300 es
precision mediump float;
void main() {}`;

// Whether WebGL runs on the processor here; null when there is no WebGL at all.
export function isSoftware() {
  const gl = document.createElement("canvas").getContext("webgl2");
  if (!gl) return null;
  const info = gl.getExtension("WEBGL_debug_renderer_info");
  const name = gl.getParameter(info ? info.UNMASKED_RENDERER_WEBGL : gl.RENDERER);
  gl.getExtension("WEBGL_lose_context")?.loseContext();
  return SOFTWARE.test(String(name));
}

// Every different token, written once on a sheet that all tiles share.
function writeAtlas(texts, sharpness) {
  const sheet = document.createElement("canvas");
  const pen = sheet.getContext("2d");
  const width = 2048 / sharpness;
  const spots = new Map();
  let x = 2;
  let y = 2;
  pen.font = FONT;
  for (const text of new Set(texts)) {
    const wide = Math.ceil(pen.measureText(text).width) + 2;
    if (x + wide + 2 > width) {
      x = 2;
      y += ROW + 2;
    }
    spots.set(text, [x, y, wide, ROW]);
    x += wide + 2;
  }
  sheet.width = 2048;
  sheet.height = Math.ceil((y + ROW + 2) * sharpness);
  pen.fillRect(0, 0, sheet.width, sheet.height); // black: only then is red how much ink there is
  pen.scale(sharpness, sharpness);
  pen.font = FONT;
  pen.fillStyle = "#fff";
  for (const [text, [left, top]] of spots) pen.fillText(text, left + 1, top + 16.2);
  return { sheet, spots, size: [width, sheet.height / sharpness] };
}

// `extra` tiles repeat tokens from the CV to float around the page. After those, `data`
// has room for `copies` of the CV, to show it in more than one place.
// Returns null when WebGL2 is not available.
export function createTiles(canvas, { software, extra, copies }) {
  const gl = canvas.getContext("webgl2", { antialias: false, powerPreference: "high-performance" });
  if (!gl) return null;

  const own = tokens.length;
  const texts = [...tokens];
  for (let i = 0; i < extra; i++) texts.push(tokens[Math.floor(noise(i, 5) * own)] || "AI");
  const count = texts.length;
  const slots = count + copies * own;
  const { sheet, spots, size } = writeAtlas(texts, software ? 2 : 2.5);
  const widths = Float32Array.from(texts, (text) => Math.max(spots.get(text)[2] + PADDING * 2 - 2, 26));
  const seeds = Float32Array.from(texts, (_, i) => noise(i, 9)); // how each of them lies
  const inks = new Float32Array(count).fill(0.3);
  for (const key of keys) inks[key] = 1;

  const data = new Float32Array(slots * STRIDE);
  const rows = Math.ceil(slots / COLUMNS);
  const packed = new Float32Array(rows * COLUMNS * PACKED);
  const spotOf = texts.map((text) => spots.get(text));
  const kinds = new Int8Array(slots); // which of FACES a tile shows; -1 when out of sight
  const lamp = new Float32Array(16);
  let slabs;
  let shades; // the same slabs, as the lamp sees them
  let shadeFrame;
  let drawBeams;
  let glow; // the picture is collected and glows; without a graphics card it does not

  function build() {
    const options = software ? "" : "#define FINE";
    slabs = createProgram(gl, vertex(options), fragment(options));

    // Apple's graphics chips are slow with flat values taken from the last corner of a
    // triangle. All three corners have the same ones here, so the first will do.
    const corners = gl.getExtension("WEBGL_provoking_vertex");
    corners?.provokingVertexWEBGL(corners.FIRST_VERTEX_CONVENTION_WEBGL);

    // For every kind, the faces of all tiles one after another.
    const order = new Uint32Array(FACES.reduce((sum, { length }) => sum + length, 0) * slots);
    let to = 0;
    for (const faces of FACES) for (let i = 0; i < slots; i++) for (const point of faces) order[to++] = i * 24 + point;
    gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, gl.createBuffer());
    gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, order, gl.STATIC_DRAW);

    gl.activeTexture(gl.TEXTURE1);
    gl.bindTexture(gl.TEXTURE_2D, gl.createTexture());
    gl.texStorage2D(gl.TEXTURE_2D, 1, gl.RGBA32F, (COLUMNS * PACKED) / 4, rows);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.NEAREST);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.NEAREST);

    gl.activeTexture(gl.TEXTURE0);
    gl.bindTexture(gl.TEXTURE_2D, gl.createTexture());
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.R8, gl.RED, gl.UNSIGNED_BYTE, sheet);
    gl.generateMipmap(gl.TEXTURE_2D);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, software ? gl.LINEAR_MIPMAP_NEAREST : gl.LINEAR_MIPMAP_LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
    const fine = !software && gl.getExtension("EXT_texture_filter_anisotropic");
    if (fine) gl.texParameterf(gl.TEXTURE_2D, fine.TEXTURE_MAX_ANISOTROPY_EXT, 8);

    if (!software) {
      shades = createProgram(gl, vertex("#define DEPTH"), NOTHING);
      gl.activeTexture(gl.TEXTURE2);
      const texture = gl.createTexture();
      gl.bindTexture(gl.TEXTURE_2D, texture);
      gl.texStorage2D(gl.TEXTURE_2D, 1, gl.DEPTH_COMPONENT24, SHADE, SHADE);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_COMPARE_MODE, gl.COMPARE_REF_TO_TEXTURE);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_COMPARE_FUNC, gl.LEQUAL);
      shadeFrame = gl.createFramebuffer();
      gl.bindFramebuffer(gl.FRAMEBUFFER, shadeFrame);
      gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.DEPTH_ATTACHMENT, gl.TEXTURE_2D, texture, 0);
      gl.bindFramebuffer(gl.FRAMEBUFFER, null);
      gl.useProgram(shades.program);
      gl.uniform1i(shades.uniforms.uTiles, 1);
      glow = createGlow(gl);
    }
    drawBeams = createBeams(gl);

    gl.useProgram(slabs.program);
    gl.uniform1i(slabs.uniforms.uAtlas, 0);
    gl.uniform1i(slabs.uniforms.uTiles, 1);
    gl.uniform1i(slabs.uniforms.uShade, 2);
    gl.uniform2fv(slabs.uniforms.uAtlasSize, size);
    gl.enable(gl.DEPTH_TEST);
    gl.enable(gl.CULL_FACE);
  }

  // Sorts the tiles in the `ranges` of `data` by what there is to see of them, leaving
  // out those that are out of sight, and hands them to the graphics card.
  function pack(view, eye, ranges) {
    const amounts = [0, 0, 0, 0];
    for (const [first, end] of ranges) {
      for (let i = first; i < end; i++) {
        const at = i * STRIDE;
        const h = data[at + 11];
        kinds[i] = -1;
        if (h < 0.2 || data[at + 13] > 0.985) continue;
        const [x, y, z] = [data[at], data[at + 1], data[at + 2]];
        const deep = eye[2] - z;
        const edge = deep + 90 * view[0];
        if (Math.abs(view[0] * x + view[8] * z) > edge) continue;
        if (Math.abs(view[5] * y + view[9] * z + view[13]) > edge + 90 * view[5]) continue;
        const facing = data[at + 8] * (eye[0] - x) + data[at + 9] * (eye[1] - y) + data[at + 10] * deep;
        kinds[i] = (facing > 0 ? FRONT : 0) | (h * EYE > 14 * deep ? WALLED : 0);
        amounts[kinds[i]]++;
      }
    }
    let seen = 0;
    const starts = amounts.map((amount) => (seen += amount) - amount);
    const next = [...starts];
    for (const [first, end] of ranges) {
      for (let i = first; i < end; i++) {
        if (kinds[i] < 0) continue;
        const at = i * STRIDE;
        const token = i < count ? i : (i - count) % own;
        const to = next[kinds[i]]++ * PACKED;
        for (let k = 0; k < STRIDE; k++) packed[to + k] = data[at + k];
        packed[to + 15] = seeds[token];
        for (let k = 0; k < 4; k++) packed[to + 16 + k] = spotOf[token][k];
      }
    }
    if (seen) {
      gl.activeTexture(gl.TEXTURE1);
      gl.texSubImage2D(gl.TEXTURE_2D, 0, 0, 0, (COLUMNS * PACKED) / 4, Math.ceil(seen / COLUMNS), gl.RGBA, gl.FLOAT, packed);
    }
    return { amounts, starts, seen };
  }

  function drawSlabs({ uniforms }, { amounts, starts }) {
    let from = 0;
    amounts.forEach((amount, kind) => {
      const { length } = FACES[kind];
      if (amount) {
        gl.uniform1i(uniforms.uFirst, starts[kind]);
        gl.drawElements(gl.TRIANGLES, length * amount, gl.UNSIGNED_INT, from * 4);
      }
      from += length * slots;
    });
  }

  // Draws the tiles from the lamp, as far as `around` reaches: x, y, z and a radius.
  function castShadows(order, [x, y, z, radius]) {
    const [lx, ly, lz] = [-0.42, 0.78, 0.46].map((v) => v / Math.hypot(0.42, 0.78, 0.46));
    const flat = Math.hypot(lz, lx);
    const [rx, rz] = [lz / flat, -lx / flat]; // to its right
    const [ux, uy, uz] = [-lx * ly / flat, flat, -lz * ly / flat]; // and up
    const [r, d] = [1 / radius, 1 / (radius * 1.6)];
    lamp.set([rx * r, ux * r, -lx * d, 0, 0, uy * r, -ly * d, 0, rz * r, uz * r, -lz * d, 0]);
    lamp.set([-(rx * x + rz * z) * r, -(ux * x + uy * y + uz * z) * r, (lx * x + ly * y + lz * z) * d, 1], 12);
    gl.useProgram(shades.program);
    gl.uniformMatrix4fv(shades.uniforms.uView, false, lamp);
    gl.bindFramebuffer(gl.FRAMEBUFFER, shadeFrame);
    gl.viewport(0, 0, SHADE, SHADE);
    gl.clear(gl.DEPTH_BUFFER_BIT);
    gl.disable(gl.CULL_FACE);
    gl.disable(gl.BLEND);
    drawSlabs(shades, order);
    gl.enable(gl.CULL_FACE);
    gl.bindFramebuffer(gl.FRAMEBUFFER, glow.frame());
    gl.viewport(0, 0, canvas.width, canvas.height);
  }

  build();
  return {
    count,
    own, // the CV itself; the rest are the extra ones
    skills,
    words,
    widths,
    inks,
    data,
    rich: true, // with shadows and glow, where there is a graphics card
    build, // again after the browser has lost the graphics context
    clear() {
      if (glow) glow.begin(canvas.width, canvas.height);
      else gl.viewport(0, 0, canvas.width, canvas.height);
      gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);
    },
    // Draws the `ranges` of `data`; those within `around` cast shadows as dark as `dark`.
    draw(view, eye, ranges, around, dark = 0) {
      const order = pack(view, eye, ranges);
      if (!order.seen) return;
      const shadows = glow && this.rich && around && dark > 0.01;
      if (shadows) castShadows(order, around);
      gl.useProgram(slabs.program);
      gl.uniformMatrix4fv(slabs.uniforms.uView, false, view);
      gl.uniform3fv(slabs.uniforms.uEye, eye);
      if (glow) {
        gl.uniform1f(slabs.uniforms.uShadow, shadows ? dark : 0);
        gl.uniformMatrix4fv(slabs.uniforms.uLamp, false, lamp);
      }
      // Without blending, edges that lie over another tile come out as a thin dark
      // line. That hardly shows, and a processor draws the rest a fifth faster.
      if (software) gl.disable(gl.BLEND);
      else gl.enable(gl.BLEND);
      gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA);
      drawSlabs(slabs, order);
    },
    beams(view, eye, time, ends, amount) {
      drawBeams(view, eye, time, ends, amount);
    },
    // Puts what has been drawn on the page.
    finish() {
      glow?.end(this.rich);
    },
    dispose() {
      gl.getExtension("WEBGL_lose_context")?.loseContext();
    },
  };
}
