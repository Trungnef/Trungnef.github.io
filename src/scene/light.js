// What light does around the tiles: the lines of it that run between parts of a form,
// and the glow that bright things have in the picture.
import { createProgram } from "./gl";

/* ----------------------------------------------------------------- lines of light */

export const MOST_BEAMS = 40;
const PIECES = 18; // a line is bent, so it is made of short straight ones

const BEAM_VERTEX = `#version 300 es
precision highp float;
uniform mat4 uView;
uniform vec3 uEye;
uniform vec4 uEnds[${MOST_BEAMS * 2}]; // where from and how bright, where to and how fast
out vec3 vAt; // along, across, length
flat out vec2 vTone;
const vec2 CORNER[6] = vec2[6](vec2(0, -1), vec2(1, -1), vec2(1, 1), vec2(0, -1), vec2(1, 1), vec2(0, 1));

void main() {
  int piece = gl_VertexID / 6;
  vec2 corner = CORNER[gl_VertexID % 6];
  vec4 from = uEnds[piece / ${PIECES} * 2];
  vec4 to = uEnds[piece / ${PIECES} * 2 + 1];
  float u = (float(piece % ${PIECES}) + corner.x) / ${PIECES}.0;
  vec3 way = to.xyz - from.xyz;
  float far = length(way) + 1e-3;
  float lift = far * 0.09;
  vec3 at = from.xyz + way * u + vec3(0.0, 4.0 * u * (1.0 - u) * lift, 0.0);
  vec3 along = way + vec3(0.0, 4.0 * (1.0 - 2.0 * u) * lift, 0.0);
  at += normalize(cross(along, uEye - at)) * corner.y * 11.0;
  vAt = vec3(u, corner.y, far);
  vTone = vec2(from.w, to.w);
  gl_Position = uView * vec4(at, 1.0);
}`;

const BEAM_FRAGMENT = `#version 300 es
precision highp float;
uniform float uTime;
in vec3 vAt;
flat in vec2 vTone;
out vec4 color;

void main() {
  float across = vAt.y * vAt.y;
  float core = exp(-across * 46.0);
  float halo = exp(-across * 6.0) * (1.0 - across);
  // Sparks run along it, each with a tail.
  float behind = fract(uTime * vTone.y - vAt.x * max(vAt.z / 230.0, 1.0));
  float spark = exp(-behind * 5.5) * smoothstep(1.0, 0.985, behind);
  float ends = smoothstep(0.0, 0.05, vAt.x) * smoothstep(1.0, 0.95, vAt.x);
  float light = vTone.x * ends * (core * (0.4 + 0.9 * spark) + halo * (0.05 + 0.34 * spark));
  color = vec4(vec3(0.93, 0.96, 1.0) * light, light);
}`;

export function createBeams(gl) {
  const { program, uniforms } = createProgram(gl, BEAM_VERTEX, BEAM_FRAGMENT);
  // `ends` holds 8 numbers for each line; see uEnds.
  return (view, eye, time, ends, count) => {
    if (!count) return;
    gl.useProgram(program);
    gl.uniformMatrix4fv(uniforms.uView, false, view);
    gl.uniform3fv(uniforms.uEye, eye);
    gl.uniform1f(uniforms.uTime, time);
    gl.uniform4fv(uniforms.uEnds, ends);
    gl.enable(gl.BLEND);
    gl.blendFuncSeparate(gl.ONE, gl.ONE, gl.ONE, gl.ONE_MINUS_SRC_ALPHA);
    gl.disable(gl.CULL_FACE);
    gl.depthMask(false);
    gl.drawArrays(gl.TRIANGLES, 0, count * PIECES * 6);
    gl.depthMask(true);
    gl.enable(gl.CULL_FACE);
  };
}

/* --------------------------------------------------------------------------- glow */

const LEVELS = 5; // each half as large as the one before
const UNIT = 3; // the texture unit that is free for this

const SCREEN = `#version 300 es
out vec2 vAt;
void main() {
  vAt = vec2(gl_VertexID % 2, gl_VertexID / 2) * 2.0;
  gl_Position = vec4(vAt * 2.0 - 1.0, 0.0, 1.0);
}`;

const smaller = (first) => `#version 300 es
precision highp float;
uniform sampler2D uFrom;
uniform vec2 uStep;
in vec2 vAt;
out vec4 color;
vec3 take(vec2 way) {
  vec3 c = texture(uFrom, vAt + way * uStep).rgb;
  ${first ? "float most = max(max(c.r, c.g), c.b); return c * smoothstep(0.5, 0.95, most);" : "return c;"}
}
void main() {
  color = vec4((take(vec2(0)) * 4.0 + take(vec2(1, 1)) + take(vec2(-1, 1)) + take(vec2(1, -1)) + take(vec2(-1, -1))) / 8.0, 1.0);
}`;

const LARGER = `#version 300 es
precision highp float;
uniform sampler2D uFrom;
uniform vec2 uStep;
in vec2 vAt;
out vec4 color;
vec3 take(float x, float y) { return texture(uFrom, vAt + vec2(x, y) * uStep).rgb; }
void main() {
  vec3 sum = take(-1.0, 0.0) + take(1.0, 0.0) + take(0.0, -1.0) + take(0.0, 1.0);
  sum += 2.0 * (take(-0.5, 0.5) + take(0.5, 0.5) + take(-0.5, -0.5) + take(0.5, -0.5));
  color = vec4(sum / 12.0, 1.0);
}`;

const TOGETHER = `#version 300 es
precision highp float;
uniform sampler2D uFrom;
uniform sampler2D uGlow;
uniform float uStrength;
in vec2 vAt;
out vec4 color;
void main() {
  vec4 base = texture(uFrom, vAt);
  vec3 glow = texture(uGlow, vAt).rgb * uStrength;
  // A little noise keeps wide, faint glows from showing steps.
  float grain = fract(sin(dot(gl_FragCoord.xy, vec2(12.9898, 78.233))) * 43758.5453) - 0.5;
  glow = max(glow + grain / 255.0 * step(0.002, glow.g), 0.0);
  color = vec4(base.rgb + glow * (1.0 - 0.7 * base.rgb), max(base.a, max(glow.r, max(glow.g, glow.b))));
}`;

// Collects the picture with smooth edges and puts it on the canvas with the glow added.
export function createGlow(gl) {
  let deep = Boolean(gl.getExtension("EXT_color_buffer_float") || gl.getExtension("EXT_color_buffer_half_float"));
  const samples = Math.min(4, gl.getParameter(gl.MAX_SAMPLES));
  const [bright, less, more, together] = [
    [SCREEN, smaller(true)],
    [SCREEN, smaller(false)],
    [SCREEN, LARGER],
    [SCREEN, TOGETHER],
  ].map((pair) => createProgram(gl, ...pair));
  gl.useProgram(together.program);
  gl.uniform1i(together.uniforms.uFrom, UNIT);
  gl.uniform1i(together.uniforms.uGlow, UNIT + 1);
  for (const { program, uniforms } of [bright, less, more]) {
    gl.useProgram(program);
    gl.uniform1i(uniforms.uFrom, UNIT);
  }

  let size = [0, 0];
  let raw = null; // several samples for every pixel
  let whole = null;
  let levels = [];

  function target(width, height, fine) {
    const texture = gl.createTexture();
    gl.activeTexture(gl.TEXTURE0 + UNIT);
    gl.bindTexture(gl.TEXTURE_2D, texture);
    gl.texStorage2D(gl.TEXTURE_2D, 1, fine && deep ? gl.RGBA16F : gl.RGBA8, width, height);
    for (const [key, value] of [["MIN_FILTER", gl.LINEAR], ["MAG_FILTER", gl.LINEAR], ["WRAP_S", gl.CLAMP_TO_EDGE], ["WRAP_T", gl.CLAMP_TO_EDGE]])
      gl.texParameteri(gl.TEXTURE_2D, gl[`TEXTURE_${key}`], value);
    const frame = gl.createFramebuffer();
    gl.bindFramebuffer(gl.FRAMEBUFFER, frame);
    gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, texture, 0);
    if (fine && deep && gl.checkFramebufferStatus(gl.FRAMEBUFFER) !== gl.FRAMEBUFFER_COMPLETE) {
      deep = false; // it claims more than it can do
      gl.deleteTexture(texture);
      gl.deleteFramebuffer(frame);
      return target(width, height, fine);
    }
    return { texture, frame, width, height };
  }

  function drop() {
    for (const { texture, frame } of [whole, ...levels].filter(Boolean)) {
      gl.deleteTexture(texture);
      gl.deleteFramebuffer(frame);
    }
    if (raw) {
      gl.deleteFramebuffer(raw.frame);
      raw.buffers.forEach((buffer) => gl.deleteRenderbuffer(buffer));
    }
  }

  function resize(width, height) {
    drop();
    size = [width, height];
    whole = target(width, height);
    levels = Array.from({ length: LEVELS }, (_, k) => target(Math.max(width >> (k + 1), 1), Math.max(height >> (k + 1), 1), true));
    const buffers = [[gl.RGBA8, gl.COLOR_ATTACHMENT0], [gl.DEPTH_COMPONENT24, gl.DEPTH_ATTACHMENT]];
    raw = { frame: gl.createFramebuffer(), buffers: [] };
    gl.bindFramebuffer(gl.FRAMEBUFFER, raw.frame);
    for (const [format, place] of buffers) {
      const buffer = gl.createRenderbuffer();
      gl.bindRenderbuffer(gl.RENDERBUFFER, buffer);
      gl.renderbufferStorageMultisample(gl.RENDERBUFFER, samples, format, width, height);
      gl.framebufferRenderbuffer(gl.FRAMEBUFFER, place, gl.RENDERBUFFER, buffer);
      raw.buffers.push(buffer);
    }
  }

  function pass({ program, uniforms }, from, to, reach) {
    gl.useProgram(program);
    gl.bindTexture(gl.TEXTURE_2D, from.texture);
    gl.uniform2f(uniforms.uStep, reach / from.width, reach / from.height);
    gl.bindFramebuffer(gl.FRAMEBUFFER, to.frame);
    gl.viewport(0, 0, to.width, to.height);
    gl.drawArrays(gl.TRIANGLES, 0, 3);
  }

  return {
    // What is drawn from here on lands in memory.
    begin(width, height) {
      if (width !== size[0] || height !== size[1]) resize(width, height);
      gl.bindFramebuffer(gl.FRAMEBUFFER, raw.frame);
      gl.viewport(0, 0, width, height);
    },
    frame: () => raw.frame,
    // `rich` is false where the glow takes too long.
    end(rich) {
      const [width, height] = size;
      gl.bindFramebuffer(gl.READ_FRAMEBUFFER, raw.frame);
      gl.bindFramebuffer(gl.DRAW_FRAMEBUFFER, whole.frame);
      gl.blitFramebuffer(0, 0, width, height, 0, 0, width, height, gl.COLOR_BUFFER_BIT, gl.NEAREST);
      gl.invalidateFramebuffer(gl.READ_FRAMEBUFFER, [gl.COLOR_ATTACHMENT0, gl.DEPTH_ATTACHMENT]);

      gl.disable(gl.DEPTH_TEST);
      gl.disable(gl.CULL_FACE);
      gl.disable(gl.BLEND);
      gl.activeTexture(gl.TEXTURE0 + UNIT);
      if (rich) {
        levels.forEach((level, k) => pass(k ? less : bright, k ? levels[k - 1] : whole, level, 1));
        gl.enable(gl.BLEND);
        gl.blendFunc(gl.ONE, gl.ONE);
        for (let k = LEVELS - 1; k; k--) pass(more, levels[k], levels[k - 1], 1);
        gl.disable(gl.BLEND);
      }

      gl.useProgram(together.program);
      gl.uniform1f(together.uniforms.uStrength, rich ? 0.2 : 0);
      gl.bindFramebuffer(gl.FRAMEBUFFER, null);
      gl.viewport(0, 0, width, height);
      gl.activeTexture(gl.TEXTURE0 + UNIT + 1);
      gl.bindTexture(gl.TEXTURE_2D, levels[0].texture);
      gl.activeTexture(gl.TEXTURE0 + UNIT);
      gl.bindTexture(gl.TEXTURE_2D, whole.texture);
      gl.drawArrays(gl.TRIANGLES, 0, 3);
      // Nothing may still be read from a texture that is drawn to next time.
      for (const unit of [UNIT + 1, UNIT]) {
        gl.activeTexture(gl.TEXTURE0 + unit);
        gl.bindTexture(gl.TEXTURE_2D, null);
      }
      gl.enable(gl.DEPTH_TEST);
      gl.enable(gl.CULL_FACE);
    },
    drop,
  };
}
