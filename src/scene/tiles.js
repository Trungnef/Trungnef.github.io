// Draws the tiles: one slab for every token of the CV.
//
// All of them are a single mesh whose vertices look up their tile in a small
// texture. Renderers that run on the processor pay dearly for every separate
// object or instance, and this way there are none.
import { TILE, noise } from "./forms";
import { keys, skills, tokens, words } from "./tokens.json";

export const EYE = 1300; // from the reader's eye to the page, in CSS pixels
// A tile is described by: the middle (3 numbers), how brightly it is lit, the way
// its text runs (3), its width, the way it faces (3), its height, and how white
// its text is.
export const STRIDE = 13;
const PACKED = 20; // those and, from 16 on, where its text is on the atlas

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

const VERTEX = `#version 300 es
precision highp float;
precision highp sampler2D;
uniform mat4 uView;
uniform vec3 uEye;
uniform sampler2D uTiles;
uniform int uFirst;
out vec2 vAt;
flat out vec2 vHalf;
flat out vec4 vText;
flat out vec3 vMark; // front, ink, light
out vec3 vLook; // brightness, shine, fog

const vec4 CORNER[24] = vec4[24](${glsl(POINTS.map((point) => point.slice(0, 4)))});
const vec2 SIDE[24] = vec2[24](${glsl(POINTS.map((point) => point.slice(4)))});
const float ROUND = 5.0;
const float DEEP = 5.0;
const vec3 LAMP = normalize(vec3(-0.42, 0.78, 0.46));
const vec3 STRIP = normalize(vec3(0.86, 0.22, -0.32));

void main() {
  int tile = uFirst + gl_VertexID / 24;
  vec4 corner = CORNER[gl_VertexID % 24];
  vec2 side = SIDE[gl_VertexID % 24];
  vec4 spot = texelFetch(uTiles, ivec2(0, tile), 0);
  vec4 along = texelFetch(uTiles, ivec2(1, tile), 0);
  vec4 face = texelFetch(uTiles, ivec2(2, tile), 0);
  float ink = texelFetch(uTiles, ivec2(3, tile), 0).x;

  float s = face.w / ${TILE.toFixed(1)};
  vec2 size = vec2(along.w, face.w) / s * 0.5;
  vec3 up = cross(face.xyz, along.xyz);
  vec2 at = corner.xy * (size - ROUND) + corner.zw * ROUND;
  vec3 world = spot.xyz + (along.xyz * at.x + up * at.y + face.xyz * side.y * DEEP * 0.5) * s;
  vec3 normal = side.x == 0.0 ? along.xyz * corner.z + up * corner.w : face.xyz * side.x;

  vec3 look = uEye - world;
  float far = length(look);
  look /= far;
  vec3 bounce = reflect(-look, normal);
  float key = max(dot(normal, LAMP), 0.0);
  float shine = smoothstep(0.35, 1.0, dot(bounce, LAMP)) + 0.55 * smoothstep(0.72, 1.0, dot(bounce, STRIP));
  vLook = vec3(0.5 + 0.62 * key + 0.12 * normal.y, shine, smoothstep(${(EYE + 120).toFixed(1)}, ${(EYE + 2300).toFixed(1)}, far));
  vAt = at;
  vHalf = size;
  vText = texelFetch(uTiles, ivec2(4, tile), 0);
  vMark = vec3(side.x, ink, spot.w);
  gl_Position = uView * vec4(world, 1.0);
}`;

const FRAGMENT = `#version 300 es
precision highp float;
uniform sampler2D uAtlas;
uniform vec2 uAtlasSize;
in vec2 vAt;
flat in vec2 vHalf;
flat in vec4 vText;
flat in vec3 vMark;
in vec3 vLook;
out vec4 color;

const vec3 GRAPHITE = vec3(0.190, 0.200, 0.218);
const vec3 WHITE = vec3(0.955, 0.962, 0.975);
const vec3 DISTANCE = vec3(0.078, 0.083, 0.092);

void main() {
  float light = vMark.z;
  vec3 body = mix(GRAPHITE * vLook.x + 0.15 * vLook.y, WHITE, light);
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
      vec3 print = mix(vec3(0.66 + 0.34 * vMark.y), vec3(0.06), light);
      body = mix(body, print, ink * mix(0.45 + 0.55 * vMark.y, 1.0, light));
    }
  }
  color = vec4(mix(body, DISTANCE, vLook.z * (1.0 - 0.35 * light)) * cover, cover);
}`;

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

// `extra` tiles repeat tokens from the CV to float around the page.
// Returns null when WebGL2 is not available.
export function createTiles(canvas, { software, extra }) {
  const gl = canvas.getContext("webgl2", { antialias: !software, powerPreference: "high-performance" });
  if (!gl) return null;

  const texts = [...tokens];
  for (let i = 0; i < extra; i++) texts.push(tokens[Math.floor(noise(i, 5) * tokens.length)] || "AI");
  const count = texts.length;
  const { sheet, spots, size } = writeAtlas(texts, software ? 2 : 2.5);
  const widths = Float32Array.from(texts, (text) => Math.max(spots.get(text)[2] + PADDING * 2 - 2, 26));
  const inks = new Float32Array(count).fill(0.3);
  for (const key of keys) inks[key] = 1;

  const data = new Float32Array(count * STRIDE);
  const packed = new Float32Array(count * PACKED);
  const spotOf = texts.map((text) => spots.get(text));
  const kinds = new Int8Array(count); // which of FACES a tile shows; -1 when out of sight
  const uniforms = {};
  const Index = count * 24 > 65535 ? Uint32Array : Uint16Array;

  function build() {
    const program = gl.createProgram();
    for (const [type, source] of [[gl.VERTEX_SHADER, VERTEX], [gl.FRAGMENT_SHADER, FRAGMENT]]) {
      const shader = gl.createShader(type);
      gl.shaderSource(shader, source);
      gl.compileShader(shader);
      gl.attachShader(program, shader);
    }
    gl.linkProgram(program);
    if (!gl.getProgramParameter(program, gl.LINK_STATUS) && !gl.isContextLost()) {
      const logs = gl.getAttachedShaders(program).map((shader) => gl.getShaderInfoLog(shader));
      throw new Error([gl.getProgramInfoLog(program), ...logs].join("\n"));
    }
    gl.useProgram(program);
    for (const name of ["uView", "uEye", "uTiles", "uFirst", "uAtlas", "uAtlasSize"]) uniforms[name] = gl.getUniformLocation(program, name);

    // Apple's graphics chips are slow with flat values taken from the last corner of a
    // triangle. All three corners have the same ones here, so the first will do.
    const corners = gl.getExtension("WEBGL_provoking_vertex");
    corners?.provokingVertexWEBGL(corners.FIRST_VERTEX_CONVENTION_WEBGL);

    // For every kind, the faces of all tiles one after another.
    const order = FACES.flatMap((faces) => Array.from({ length: count }, (_, i) => faces.map((point) => i * 24 + point))).flat();
    gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, gl.createBuffer());
    gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, new Index(order), gl.STATIC_DRAW);

    gl.activeTexture(gl.TEXTURE1);
    gl.bindTexture(gl.TEXTURE_2D, gl.createTexture());
    gl.texStorage2D(gl.TEXTURE_2D, 1, gl.RGBA32F, PACKED / 4, count);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.NEAREST);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.NEAREST);
    gl.uniform1i(uniforms.uTiles, 1);

    gl.activeTexture(gl.TEXTURE0);
    gl.bindTexture(gl.TEXTURE_2D, gl.createTexture());
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.R8, gl.RED, gl.UNSIGNED_BYTE, sheet);
    gl.generateMipmap(gl.TEXTURE_2D);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, software ? gl.LINEAR_MIPMAP_NEAREST : gl.LINEAR_MIPMAP_LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
    const fine = !software && gl.getExtension("EXT_texture_filter_anisotropic");
    if (fine) gl.texParameterf(gl.TEXTURE_2D, fine.TEXTURE_MAX_ANISOTROPY_EXT, 8);
    gl.uniform2fv(uniforms.uAtlasSize, size);
    gl.activeTexture(gl.TEXTURE1);

    gl.enable(gl.DEPTH_TEST);
    gl.enable(gl.CULL_FACE);
    // Without blending, edges that lie over another tile come out as a thin dark
    // line. That hardly shows, and a processor draws the rest a fifth faster.
    if (!software) gl.enable(gl.BLEND);
    gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA);
  }

  build();
  return {
    count,
    own: tokens.length, // the CV itself; the rest are the extra ones
    skills,
    words,
    widths,
    inks,
    data,
    build, // again after the browser has lost the graphics context
    clear() {
      gl.viewport(0, 0, canvas.width, canvas.height);
      gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);
    },
    // Draws tiles `first` to `end` of `data`, without what is out of sight.
    draw(view, eye, first, end) {
      const amounts = [0, 0, 0, 0];
      for (let i = first; i < end; i++) {
        const at = i * STRIDE;
        const [x, y, z, h] = [data[at], data[at + 1], data[at + 2], data[at + 11]];
        const deep = eye[2] - z;
        const edge = deep + 90 * view[0];
        kinds[i] = -1;
        if (h < 0.2 || Math.abs(view[0] * x + view[8] * z) > edge) continue;
        if (Math.abs(view[5] * y + view[9] * z + view[13]) > edge + 90 * view[5]) continue;
        const facing = data[at + 8] * (eye[0] - x) + data[at + 9] * (eye[1] - y) + data[at + 10] * deep;
        kinds[i] = (facing > 0 ? FRONT : 0) | (h * EYE > 14 * deep ? WALLED : 0);
        amounts[kinds[i]]++;
      }
      let seen = 0;
      const starts = amounts.map((amount) => (seen += amount) - amount);
      if (!seen) return;
      const next = [...starts];
      for (let i = first; i < end; i++) {
        if (kinds[i] < 0) continue;
        const at = i * STRIDE;
        const to = next[kinds[i]]++ * PACKED;
        for (let k = 0; k < STRIDE; k++) packed[to + k] = data[at + k];
        for (let k = 0; k < 4; k++) packed[to + 16 + k] = spotOf[i][k];
      }
      gl.texSubImage2D(gl.TEXTURE_2D, 0, 0, 0, PACKED / 4, seen, gl.RGBA, gl.FLOAT, packed);
      gl.uniformMatrix4fv(uniforms.uView, false, view);
      gl.uniform3fv(uniforms.uEye, eye);
      let from = 0;
      amounts.forEach((amount, kind) => {
        const { length } = FACES[kind];
        if (amount) {
          gl.uniform1i(uniforms.uFirst, starts[kind]);
          gl.drawElements(gl.TRIANGLES, length * amount, Index === Uint16Array ? gl.UNSIGNED_SHORT : gl.UNSIGNED_INT, from * Index.BYTES_PER_ELEMENT);
        }
        from += length * count;
      });
    },
    dispose() {
      gl.getExtension("WEBGL_lose_context")?.loseContext();
    },
  };
}
