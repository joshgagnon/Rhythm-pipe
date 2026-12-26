// WebGL2. Pixel art drawn at full resolution: sprites and snow keep their square
// texels, while edges, rotation and distance are smoothed so nothing shimmers.
// Shaders and art are made for each look in looks.js, the first time it is needed.
// Render space: x right, y up, -z down the pipe. The rider is always at z = 0.
import { buildAtlas, buildPanorama, buildSnow, hex, ATLAS_W, ATLAS_H, SNOW_SIZE } from './sprites.js';
import { surfaceAt, slopeAt, lipS } from './sim.js';

const MAX_RATIO = 2; // device pixels per CSS pixel; more costs battery for little gain
const ART = 210; // background art pixels across the short side of the screen
const TILE = SNOW_SIZE / 21; // metres per repeat of the snow; texels match the sprites
const FLOATS = 9;

const HEAD = `#version 300 es
precision highp float;
`;

const vec3 = (h) => `vec3(${hex(h).map((v) => (v / 255).toFixed(4)).join(', ')})`;
const fogged = ({ fog }) => `smoothstep(${fog.map((v) => v.toFixed(1)).join(', ')}, dist)`;

const fragment = (look) => `${HEAD}
const vec3 HAZE = ${vec3(look.haze)};
const float TILE = ${TILE.toFixed(6)};
float rand(vec2 p) { return fract(sin(dot(p, vec2(12.99, 78.23))) * 43758.5); }
// Square texels with a one-pixel soft edge when enlarged, mipmaps when shrunk.
vec4 pixelArt(sampler2D tex, vec2 uv) {
  vec2 size = vec2(textureSize(tex, 0)), p = uv * size, seam = floor(p + .5);
  p = seam + clamp((p - seam) / clamp(fwidth(p), 1e-4, 1.), -.5, .5);
  return textureGrad(tex, p / size, dFdx(uv), dFdy(uv));
}
`;

const PIPE_VS = `${HEAD}
layout(location=0) in vec4 a; // x, y, z, arc position
layout(location=1) in float slope;
uniform mat4 vp; uniform float riderZ;
out float s, wz, sl, dist, ahead;
void main() {
  gl_Position = vp * vec4(a.xyz, 1.);
  ahead = -a.z;
  s = a.w; wz = riderZ - a.z; sl = slope; dist = gl_Position.w;
}`;

const pipeFs = (look) => `${fragment(look)}
in float s, wz, sl, dist, ahead; out vec4 o;
// Three stretches of ground: how much of each of the look's four kinds, and where the
// second and third begin.
uniform vec4 kinds[3];
uniform vec2 edges;
uniform float lip, flatHalf, glow, glowSide, time;
uniform vec3 glowColor;
uniform sampler2D tex;
float line(float d, float w) { float f = fwidth(d); return 1. - smoothstep(w - f, w + f, abs(d)); }
// A line at every whole number, w wide, gone in the distance where it would shimmer.
float seam(float v, float w) { float f = max(fwidth(v), 1e-4); return clamp((w * .5 - abs(fract(v + .5) - .5)) / f + .5, 0., 1.) * (1. - smoothstep(.2, .6, f)); }
float fs, fa;
// Two broad shines across polished ground.
float gloss() {
  float shine = fract((s + wz * .5) / TILE) * TILE, sw = fs + fa * .5;
  return (clamp((.45 - abs(shine - 1.05)) / sw + .5, 0., 1.) + clamp((.12 - abs(shine - 1.95)) / sw + .5, 0., 1.)) * clamp((40. - dist) / 26., 0., 1.);
}
void main() {
  vec3 tones[6] = vec3[6](${look.tones.map(vec3).join(', ')});
  float a = abs(s);
  float light = dot(vec2(-sin(sl), cos(sl)), vec2(-.62, .78));
  // Clean steps of shade up the walls, each with a smoothed edge.
  float x = (1.15 + light * 2.6) * 3., f = max(fwidth(x), 1e-4);
  float tone = (floor(x) + smoothstep(1. - min(f * 1.5, 1.), 1., fract(x))) / 3.;
  // One set of derivatives serves everything below: this runs on every pixel of ground.
  fs = max(fwidth(s), 1e-5); fa = max(fwidth(ahead), 1e-5);
  float edge = ahead + abs(fract(s * .4) - .5) * 1.6, fe = fa + fs * .64;
  vec4 kind = mix(kinds[0], kinds[1], clamp((edge - edges.x) / fe + .5, 0., 1.));
  kind = mix(kind, kinds[2], clamp((edge - edges.y) / fe + .5, 0., 1.));
  vec2 grain = pixelArt(tex, vec2(s, wz) / TILE).rg - .5;
  float fine = grain.x, broad = grain.y;
  vec3 c;
  ${look.surface}
  tone = clamp(tone, 0., 4.);
  int i = int(tone);
  c = mix(tones[i], tones[i + 1], tone - float(i));
  ${look.paint}
  // Lines: solid at the lip, dashed at the foot of each wall.
  float width = .13 + dist * .003, z = wz / (TILE / 3.);
  float dash = clamp(.5 - (abs(fract(z) - .5) - .25) / max(fwidth(z), 1e-4), 0., 1.);
  c = mix(c, ${vec3(look.dye)}, line(a - flatHalf, width * .5) * dash);
  if (a > lip) { ${look.deck} }
  c = mix(c, ${vec3(look.edge)}, line(a - lip + .1, width));
  if (s * glowSide > 0.) c = mix(c, glowColor, glow * line(a - lip + .15, .3) * (1. - smoothstep(14., 24., dist)));
  o = vec4(mix(c, HAZE, ${fogged(look)}), 1.);
}`;

const SPRITE_VS = `${HEAD}
layout(location=0) in vec3 p; layout(location=1) in vec2 uv; layout(location=2) in vec4 color;
uniform mat4 vp; out vec2 t; out vec4 c; out float dist;
void main() { gl_Position = vp * vec4(p, 1.); t = uv; c = color; dist = gl_Position.w; }`;

// u < 0 means a flat-coloured quad; otherwise the colour tints the texture.
// Output is premultiplied.
const spriteFs = (look) => `${fragment(look)}
in vec2 t; in vec4 c; in float dist; out vec4 o; uniform sampler2D tex;
void main() {
  vec4 q = pixelArt(tex, max(t, 0.));
  q = t.x < 0. ? vec4(c.rgb * c.a, c.a) : vec4(q.rgb * c.rgb, q.a) * c.a;
  o = vec4(mix(q.rgb, HAZE * q.a, ${fogged(look)}), q.a);
}`;

const SCREEN_VS = `${HEAD}
void main() { vec2 uv = vec2(gl_VertexID & 1, gl_VertexID >> 1) * 2.; gl_Position = vec4(uv * 2. - 1., 0., 1.); }`;

const skyFs = (look) => `${fragment(look)}
out vec4 o; uniform sampler2D tex; uniform vec2 size; uniform float horizon, shift, art, time;
float disc(float r, float edge) { return 1. - smoothstep(edge - 1. / art, edge + 1. / art, r); }
void main() {
  // Everything here is in background art pixels.
  vec2 px = gl_FragCoord.xy / art;
  float t = clamp((px.y - horizon) / size.y * 1.5, 0., 1.) * 16.;
  t = (floor(t) + smoothstep(1. - max(fwidth(t), 1e-4) * 1.5, 1., fract(t))) / 16.;
  vec3 c = mix(HAZE, ${vec3(look.high)}, t);
  ${look.sky}
  vec2 m = vec2((px.x + shift) / 512., 1. - (px.y - horizon + 4.) / 96.);
  vec4 q = pixelArt(tex, m);
  if (m.y > .005 && m.y < 1.) c = c * (1. - q.a) + q.rgb;
  o = vec4(c, 1.);
}`;

export class Renderer {
  constructor(canvas) {
    this.canvas = canvas;
    this.cam = { x: 0, y: 4, shake: 0, wide: 1, lift: 0, pitch: 0.3 };
    this.maxRatio = MAX_RATIO;
    this.frames = this.spent = 0; // since resolution was last judged
    this.before = null; // what it was like before the last change
    this.settled = false;
    this.n = 0;
    this.sprites = [];
    this.quads = new Float32Array(FLOATS * 6 * 9000);
    const gl = (this.gl = canvas.getContext('webgl2', { alpha: false, antialias: true }));
    if (!gl) throw new Error('WebGL2 is not available');
    canvas.addEventListener('webglcontextlost', (e) => { e.preventDefault(); this.lost = true; });
    canvas.addEventListener('webglcontextrestored', () => { this.lost = false; this.setup(); });
    this.setup();
  }

  setup() {
    const gl = this.gl;
    this.looks = new Map();
    this.grain = this.texture(buildSnow(), gl.REPEAT, 7);
    this.empty = gl.createVertexArray();

    this.pipeVao = gl.createVertexArray();
    this.pipeBuffer = gl.createBuffer();
    gl.bindVertexArray(this.pipeVao);
    gl.bindBuffer(gl.ARRAY_BUFFER, this.pipeBuffer);
    this.attributes([4, 1]);
    this.quadVao = gl.createVertexArray();
    this.quadBuffer = gl.createBuffer();
    gl.bindVertexArray(this.quadVao);
    gl.bindBuffer(gl.ARRAY_BUFFER, this.quadBuffer);
    gl.bufferData(gl.ARRAY_BUFFER, this.quads.byteLength, gl.DYNAMIC_DRAW);
    this.attributes([3, 2, 4]);

    this.shape = '';
    this.resize();
  }

  /** Everything made for one look. Takes a moment the first time, so call it ahead of need. */
  load(look) {
    const { gl } = this;
    if (!this.looks.has(look.id) && !this.lost) this.looks.set(look.id, {
      pipe: this.program(PIPE_VS, pipeFs(look)),
      sprite: this.program(SPRITE_VS, spriteFs(look)),
      sky: this.program(SCREEN_VS, skyFs(look)),
      atlas: this.texture(buildAtlas(look), gl.CLAMP_TO_EDGE, 3),
      panorama: this.texture(buildPanorama(look), gl.REPEAT),
    });
    return this.looks.get(look.id);
  }

  attributes(sizes) {
    const gl = this.gl, stride = sizes.reduce((a, b) => a + b) * 4;
    let offset = 0;
    sizes.forEach((n, i) => {
      gl.enableVertexAttribArray(i);
      gl.vertexAttribPointer(i, n, gl.FLOAT, false, stride, offset);
      offset += n * 4;
    });
  }

  program(vs, fs) {
    const gl = this.gl, p = gl.createProgram();
    for (const [type, src] of [[gl.VERTEX_SHADER, vs], [gl.FRAGMENT_SHADER, fs]]) {
      const s = gl.createShader(type);
      gl.shaderSource(s, src);
      gl.compileShader(s);
      if (!gl.getShaderParameter(s, gl.COMPILE_STATUS) && !gl.isContextLost()) throw new Error(gl.getShaderInfoLog(s));
      gl.attachShader(p, s);
    }
    gl.linkProgram(p);
    const u = {};
    const count = gl.getProgramParameter(p, gl.ACTIVE_UNIFORMS) || 0;
    for (let i = 0; i < count; i++) {
      const { name } = gl.getActiveUniform(p, i);
      u[name] = gl.getUniformLocation(p, name);
    }
    return { p, u };
  }

  /** Art is fully opaque or fully clear, so it is already premultiplied for blending. */
  texture({ data, width, height }, wrap, mips = 0) {
    const gl = this.gl, t = gl.createTexture();
    gl.bindTexture(gl.TEXTURE_2D, t);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA8, width, height, 0, gl.RGBA, gl.UNSIGNED_BYTE, new Uint8Array(data.buffer));
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, mips ? gl.LINEAR_MIPMAP_LINEAR : gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, wrap);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, wrap);
    if (mips) {
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAX_LEVEL, mips);
      gl.generateMipmap(gl.TEXTURE_2D);
      const ext = gl.getExtension('EXT_texture_filter_anisotropic');
      if (ext) gl.texParameteri(gl.TEXTURE_2D, ext.TEXTURE_MAX_ANISOTROPY_EXT, Math.min(8, gl.getParameter(ext.MAX_TEXTURE_MAX_ANISOTROPY_EXT)));
    }
    return t;
  }

  resize() {
    const ratio = Math.min(window.devicePixelRatio || 1, this.maxRatio);
    this.width = Math.max(1, Math.round(this.canvas.clientWidth * ratio));
    this.height = Math.max(1, Math.round(this.canvas.clientHeight * ratio));
    if (this.canvas.width !== this.width) this.canvas.width = this.width;
    if (this.canvas.height !== this.height) this.canvas.height = this.height;
  }

  /**
   * Smooth frames matter more than sharp ones here. Below about 50 frames a second,
   * try a lower resolution; go back if that was not what held it up (a battery saver, say).
   */
  pace(dt) {
    if (this.settled || dt > 0.09) return; // a long gap is a pause, not a slow frame
    this.frames++;
    this.spent += dt;
    if (this.frames < 40) return;
    const mean = this.spent / this.frames;
    this.frames = this.spent = 0;
    if (this.before) {
      if (mean > this.before.mean * 0.9) {
        this.maxRatio = this.before.ratio;
        this.settled = true;
      }
      this.before = null;
    } else if (mean > 0.0205) {
      const ratio = Math.min(window.devicePixelRatio || 1, this.maxRatio);
      if (ratio <= 1) { this.settled = true; return; }
      this.before = { mean, ratio };
      this.maxRatio = Math.max(1, ratio - 0.5);
    }
  }

  buildPipe(c) {
    const shape = `${c.flatHalf},${c.radius}`;
    if (shape === this.shape) return;
    this.shape = shape;
    const lip = lipS(c), points = [], out = [];
    const add = (s) => points.push([...surfaceAt(c, s), s, slopeAt(c, s)]);
    points.push([-c.flatHalf - c.radius - 1600, c.radius, -lip - 1600, 0], [-c.flatHalf - c.radius, c.radius, -lip - 0.001, 0]);
    for (let i = 24; i >= 0; i--) add(-c.flatHalf - ((lip - c.flatHalf) * i) / 24);
    for (let i = 0; i <= 24; i++) add(c.flatHalf + ((lip - c.flatHalf) * i) / 24);
    points.push([c.flatHalf + c.radius, c.radius, lip + 0.001, 0], [c.flatHalf + c.radius + 1600, c.radius, lip + 1600, 0]);
    // Cut into lengths so only the first, off to the sides of the view, crosses the
    // camera plane. Clipping one long strip opened hairline cracks between neighbours.
    const rows = [14, 4, -20, -120, -3000];
    for (let i = 1; i < points.length; i++) {
      const [a, b] = [points[i - 1], points[i]];
      for (let k = 1; k < rows.length; k++) {
        const [n, f] = [rows[k - 1], rows[k]];
        for (const [p, z] of [[a, n], [b, n], [a, f], [a, f], [b, n], [b, f]]) out.push(p[0], p[1], z, p[2], p[3]);
      }
    }
    this.pipeCount = out.length / 5;
    this.gl.bindBuffer(this.gl.ARRAY_BUFFER, this.pipeBuffer);
    this.gl.bufferData(this.gl.ARRAY_BUFFER, new Float32Array(out), this.gl.STATIC_DRAW);
  }

  // ---- Quad batch. Colours are [r, g, b, a] from 0 to 1.
  quad(corners, uv, color) {
    if ((this.n + 6) * FLOATS > this.quads.length) return;
    for (const i of [0, 1, 2, 2, 1, 3]) {
      const o = this.n++ * FLOATS, p = corners[i], q = this.quads;
      q[o] = p[0]; q[o + 1] = p[1]; q[o + 2] = p[2];
      q[o + 3] = uv ? (uv[0] + (i & 1) * uv[2]) / ATLAS_W : -1;
      q[o + 4] = uv ? (uv[1] + (i >> 1) * uv[3]) / ATLAS_H : 0;
      q[o + 5] = color[0]; q[o + 6] = color[1]; q[o + 7] = color[2]; q[o + 8] = color[3];
    }
  }

  /** Upright rectangle facing the camera, rolled by `roll` radians about its centre. */
  billboard(x, y, z, w, h, uv, color = [1, 1, 1, 1], roll = 0) {
    this.sprites.push([z, x, y, w, h, uv, color, roll]);
  }

  /** Soft edges need blending, and blending needs the farthest drawn first. */
  sortSprites() {
    this.sprites.sort((a, b) => a[0] - b[0]);
    for (const sprite of this.sprites) this.place(...sprite);
    this.sprites.length = 0;
  }

  place(z, x, y, w, h, uv, color, roll) {
    const c = Math.cos(roll), s = Math.sin(roll);
    this.quad([[-1, 1], [1, 1], [-1, -1], [1, -1]].map(([i, j]) => {
      const a = (i * w) / 2, b = (j * h) / 2;
      return [x + a * c - b * s, y + a * s + b * c, z];
    }), uv, color);
  }

  flush() {
    const gl = this.gl;
    if (!this.n) return;
    gl.useProgram(this.sprite.p);
    gl.uniformMatrix4fv(this.sprite.u.vp, false, this.vp);
    gl.bindTexture(gl.TEXTURE_2D, this.atlas);
    gl.bindVertexArray(this.quadVao);
    gl.bindBuffer(gl.ARRAY_BUFFER, this.quadBuffer);
    gl.bufferSubData(gl.ARRAY_BUFFER, 0, this.quads, 0, this.n * FLOATS);
    gl.drawArrays(gl.TRIANGLES, 0, this.n);
    this.n = 0;
  }

  camera() {
    const aspect = this.width / this.height;
    const ty = Math.max(0.47 / aspect, 0.6) * this.cam.wide, tx = ty * aspect;
    // Portrait has height to spare, so lift the action clear of the thumbs.
    const pitch = aspect < 1 ? 0.3 : 0.2, c = Math.cos(pitch), s = Math.sin(pitch);
    this.cam.pitch = pitch;
    const shake = this.cam.shake;
    const ex = this.cam.x + (Math.random() - 0.5) * shake, ey = this.cam.y + (Math.random() - 0.5) * shake, ez = 9.5;
    const near = 0.5, far = 3200, A = (far + near) / (far - near), D = (-2 * far * near) / (far - near);
    const row = (x, y, z, k = 1) => [x * k, y * k, z * k, -(x * ex + y * ey + z * ez) * k];
    const r0 = row(1, 0, 0, 1 / tx), r1 = row(0, c, -s, 1 / ty), w = row(0, -s, -c);
    // Lift shifts the picture up, clear of a panel: 1 is half a screen.
    const { lift } = this.cam;
    r1.forEach((v, i) => { r1[i] = v + w[i] * lift; });
    const r2 = w.map((v, i) => v * A + (i === 3 ? D : 0));
    this.vp = new Float32Array(16);
    [r0, r1, r2, w].forEach((r, j) => r.forEach((v, i) => { this.vp[i * 4 + j] = v; }));
    this.horizon = (this.height / 2) * (1 + Math.tan(pitch) / ty + lift);
  }

  /** scene: { look, time, config, z, zones, glow, glowSide, glowColor, ground(r), sprites(r) } */
  draw(scene) {
    const gl = this.gl;
    if (this.lost) return;
    this.resize();
    this.buildPipe(scene.config);
    this.camera();
    Object.assign(this, this.load(scene.look));

    gl.viewport(0, 0, this.width, this.height);
    gl.disable(gl.DEPTH_TEST);
    gl.disable(gl.BLEND);
    gl.depthMask(true);
    gl.clear(gl.DEPTH_BUFFER_BIT);

    gl.bindVertexArray(this.empty);
    gl.useProgram(this.sky.p);
    gl.bindTexture(gl.TEXTURE_2D, this.panorama);
    gl.uniform1f(this.sky.u.time, scene.time);
    const art = Math.min(this.width, this.height) / ART;
    gl.uniform1f(this.sky.u.art, art);
    gl.uniform2f(this.sky.u.size, this.width / art, this.height / art);
    gl.uniform1f(this.sky.u.horizon, this.horizon / art);
    gl.uniform1f(this.sky.u.shift, this.cam.x * 4 + 90);
    gl.drawArrays(gl.TRIANGLES, 0, 3);

    gl.enable(gl.DEPTH_TEST);
    gl.depthFunc(gl.LEQUAL);
    const { u } = this.pipe;
    gl.useProgram(this.pipe.p);
    gl.uniformMatrix4fv(u.vp, false, this.vp);
    gl.bindTexture(gl.TEXTURE_2D, this.grain);
    gl.uniform1f(u.time, scene.time);
    gl.uniform1f(u.riderZ, scene.z % (TILE * 4)); // small numbers keep the texture steady
    gl.uniform1f(u.lip, lipS(scene.config));
    gl.uniform1f(u.flatHalf, scene.config.flatHalf);
    const { zones } = scene, zone = (i) => zones[Math.min(i, zones.length - 1)];
    gl.uniform4fv(u['kinds[0]'], [0, 1, 2].flatMap((i) => [0, 1, 2, 3].map((k) => Number(zone(i)[1] === k))));
    gl.uniform2f(u.edges, zones[1]?.[0] ?? 1e6, zones[2]?.[0] ?? 1e6);
    gl.uniform1f(u.glow, scene.glow);
    gl.uniform1f(u.glowSide, scene.glowSide);
    gl.uniform3fv(u.glowColor, scene.glowColor);
    gl.bindVertexArray(this.pipeVao);
    gl.drawArrays(gl.TRIANGLES, 0, this.pipeCount);

    gl.enable(gl.BLEND);
    gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA);
    gl.depthMask(false);
    scene.ground(this);
    scene.sprites(this);
    this.sortSprites();
    this.flush();
    gl.disable(gl.DEPTH_TEST); // the timing cue is never hidden by snow
    scene.overlay(this);
    this.sortSprites();
    this.flush();
    gl.depthMask(true);
  }
}
