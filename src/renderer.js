// WebGL2. Draws the 3D pipe and sprite billboards into a small framebuffer,
// then scales it up by a whole number so every pixel stays square.
// Render space: x right, y up, -z down the pipe. The rider is always at z = 0.
import { buildAtlas, buildMountains, ATLAS_W, ATLAS_H } from './sprites.js';
import { surfaceAt, slopeAt, lipS } from './sim.js';

const SHORT_SIDE = 210; // target pixels across the short side of the screen
const FLOATS = 9;

const HEAD = `#version 300 es
precision highp float;
const float B[16] = float[16](0.,8.,2.,10.,12.,4.,14.,6.,3.,11.,1.,9.,15.,7.,13.,5.);
float bayer(vec2 p) { ivec2 i = ivec2(p) & 3; return (B[i.y * 4 + i.x] + .5) / 16. - .5; }
`;

const PIPE_VS = `${HEAD}
layout(location=0) in vec4 a; // x, y, z, arc position
layout(location=1) in float slope;
uniform mat4 vp; uniform float riderZ;
out float s, wz, sl, dist;
void main() {
  gl_Position = vp * vec4(a.xyz, 1.);
  s = a.w; wz = riderZ - a.z; sl = slope; dist = gl_Position.w;
}`;

const PIPE_FS = `${HEAD}
in float s, wz, sl, dist; out vec4 o;
uniform float lip, flatHalf, glow, glowSide;
uniform vec3 glowColor;
float hash(vec2 p) { return fract(sin(dot(p, vec2(12.9898, 78.233))) * 43758.5453); }
void main() {
  vec3 tones[5] = vec3[5](vec3(.255,.53,.745), vec3(.45,.715,.875), vec3(.66,.855,.945), vec3(.845,.95,.985), vec3(1.));
  float near = clamp(1.3 - dist / 45., 0., 1.);
  float a = abs(s);
  float light = dot(vec2(-sin(sl), cos(sl)), vec2(-.62, .78));
  float tone = 1.15 + light * 2.6;
  if (a > lip) tone = s < 0. ? 3.7 : 3.4;
  tone += (hash(floor(vec2(s * 5., wz * 3.))) - .5) * .7 * near;
  // Grooming marks and shovel cuts give the eye something to track speed by.
  if (fract(wz / 3.) < .06) tone -= .8 * near;
  if (a > flatHalf && a < lip && fract(s * 1.5) < .08) tone -= .35 * near;
  vec3 c = tones[int(clamp(floor(tone + bayer(gl_FragCoord.xy) * .8 + .5), 0., 4.))];
  // Blue dye lines: solid at the lip, dashed at the foot of each wall.
  float w = .13 + dist * .004;
  if (abs(a - lip + .1) < w) c = vec3(.09, .36, .72);
  if (abs(a - flatHalf) < w * .5 && fract(wz / 2.) < .5) c = vec3(.2, .52, .82);
  if (glow > 0. && s * glowSide > 0. && abs(a - lip + .15) < .3 && dist < 22.) c = mix(c, glowColor, glow);
  float haze = clamp((dist - 30.) / 110., 0., 1.);
  o = vec4(mix(c, vec3(.85, .95, .98), step(.5, haze + bayer(gl_FragCoord.xy) * .5) * .55 + haze * .4), 1.);
}`;

const SPRITE_VS = `${HEAD}
layout(location=0) in vec3 p; layout(location=1) in vec2 uv; layout(location=2) in vec4 color;
uniform mat4 vp; out vec2 t; out vec4 c; out float dist;
void main() { gl_Position = vp * vec4(p, 1.); t = uv; c = color; dist = gl_Position.w; }`;

// u < 0 means a flat-coloured quad; otherwise the colour tints the texture.
const SPRITE_FS = `${HEAD}
in vec2 t; in vec4 c; in float dist; out vec4 o; uniform sampler2D tex;
void main() {
  vec4 q = c;
  if (t.x >= 0.) { q = texture(tex, t) * c; if (q.a < .5) discard; }
  float haze = clamp((dist - 30.) / 110., 0., .8);
  o = vec4(mix(q.rgb, vec3(.85, .95, .98), haze), q.a);
}`;

const SCREEN_VS = `${HEAD}
out vec2 uv;
void main() { uv = vec2(gl_VertexID & 1, gl_VertexID >> 1) * 2.; gl_Position = vec4(uv * 2. - 1., 0., 1.); }`;

const SKY_FS = `${HEAD}
in vec2 uv; out vec4 o; uniform sampler2D tex; uniform vec2 size; uniform float horizon, shift;
void main() {
  vec2 px = gl_FragCoord.xy;
  float h = (px.y - horizon) / size.y;
  float band = floor(clamp(h * 1.5, 0., 1.) * 9. + bayer(px) + .5) / 9.;
  vec3 c = mix(vec3(.88, .965, .98), vec3(.1, .56, .8), band);
  vec2 sun = px - vec2(size.x * .24 - shift * .2, horizon + size.y * .27);
  float r = length(sun);
  if (r < 11.) c = vec3(1., .98, .86); else if (r < 16. + bayer(px) * 4.) c = mix(c, vec3(1., .97, .8), .55);
  vec2 m = vec2((px.x + shift) / 512., 1. - (px.y - horizon + 4.) / 96.);
  if (m.y > 0. && m.y < 1.) { vec4 q = texture(tex, m); if (q.a > .5) c = q.rgb; }
  o = vec4(c, 1.);
}`;

const COPY_FS = `${HEAD}
out vec4 o; uniform sampler2D tex; uniform float scale;
void main() { o = vec4(texelFetch(tex, ivec2(gl_FragCoord.xy / scale), 0).rgb, 1.); }`;

export class Renderer {
  constructor(canvas) {
    this.canvas = canvas;
    this.cam = { x: 0, y: 4, shake: 0 };
    this.quads = new Float32Array(FLOATS * 6 * 6000);
    const gl = (this.gl = canvas.getContext('webgl2', { alpha: false, antialias: false }));
    if (!gl) throw new Error('WebGL2 is not available');
    canvas.addEventListener('webglcontextlost', (e) => { e.preventDefault(); this.lost = true; });
    canvas.addEventListener('webglcontextrestored', () => { this.lost = false; this.setup(); });
    this.setup();
  }

  setup() {
    const gl = this.gl;
    this.pipe = this.program(PIPE_VS, PIPE_FS);
    this.sprite = this.program(SPRITE_VS, SPRITE_FS);
    this.sky = this.program(SCREEN_VS, SKY_FS);
    this.copy = this.program(SCREEN_VS, COPY_FS);
    this.atlas = this.texture(buildAtlas());
    this.mountains = this.texture(buildMountains(), gl.REPEAT);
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

    this.target = this.texture({ data: null, width: 1, height: 1 });
    this.depth = gl.createRenderbuffer();
    this.fbo = gl.createFramebuffer();
    this.width = 0;
    this.shape = '';
    this.resize();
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

  texture({ data, width, height }, wrap = this.gl.CLAMP_TO_EDGE) {
    const gl = this.gl, t = gl.createTexture();
    gl.bindTexture(gl.TEXTURE_2D, t);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA8, width, height, 0, gl.RGBA, gl.UNSIGNED_BYTE, data && new Uint8Array(data.buffer));
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.NEAREST);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.NEAREST);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, wrap);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
    return t;
  }

  resize() {
    const gl = this.gl, dpr = window.devicePixelRatio || 1;
    const w = Math.max(1, Math.round(this.canvas.clientWidth * dpr));
    const h = Math.max(1, Math.round(this.canvas.clientHeight * dpr));
    if (this.width && this.canvas.width === w && this.canvas.height === h) return;
    this.canvas.width = w;
    this.canvas.height = h;
    this.scale = Math.max(1, Math.round(Math.min(w, h) / SHORT_SIDE));
    this.width = Math.ceil(w / this.scale);
    this.height = Math.ceil(h / this.scale);
    gl.bindTexture(gl.TEXTURE_2D, this.target);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA8, this.width, this.height, 0, gl.RGBA, gl.UNSIGNED_BYTE, null);
    gl.bindRenderbuffer(gl.RENDERBUFFER, this.depth);
    gl.renderbufferStorage(gl.RENDERBUFFER, gl.DEPTH_COMPONENT24, this.width, this.height);
    gl.bindFramebuffer(gl.FRAMEBUFFER, this.fbo);
    gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, this.target, 0);
    gl.framebufferRenderbuffer(gl.FRAMEBUFFER, gl.DEPTH_ATTACHMENT, gl.RENDERBUFFER, this.depth);
  }

  buildPipe(c) {
    const shape = `${c.flatHalf},${c.radius}`;
    if (shape === this.shape) return;
    this.shape = shape;
    const lip = lipS(c), points = [], out = [];
    const add = (s) => points.push([...surfaceAt(c, s), s, slopeAt(c, s)]);
    points.push([-c.flatHalf - c.radius - 90, c.radius, -lip - 90, 0], [-c.flatHalf - c.radius, c.radius, -lip - 0.001, 0]);
    for (let i = 24; i >= 0; i--) add(-c.flatHalf - ((lip - c.flatHalf) * i) / 24);
    for (let i = 0; i <= 24; i++) add(c.flatHalf + ((lip - c.flatHalf) * i) / 24);
    points.push([c.flatHalf + c.radius, c.radius, lip + 0.001, 0], [c.flatHalf + c.radius + 90, c.radius, lip + 90, 0]);
    for (let i = 1; i < points.length; i++) {
      const [a, b] = [points[i - 1], points[i]];
      for (const [p, z] of [[a, 14], [b, 14], [a, -170], [a, -170], [b, 14], [b, -170]]) out.push(p[0], p[1], z, p[2], p[3]);
    }
    this.pipeCount = out.length / 5;
    this.gl.bindBuffer(this.gl.ARRAY_BUFFER, this.pipeBuffer);
    this.gl.bufferData(this.gl.ARRAY_BUFFER, new Float32Array(out), this.gl.STATIC_DRAW);
  }

  // ---- Quad batch. Colours are [r, g, b, a] from 0 to 1.
  begin() { this.n = 0; }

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
    const ty = Math.max(0.47 / aspect, 0.6), tx = ty * aspect;
    // Portrait has height to spare, so lift the action clear of the thumbs.
    const pitch = aspect < 1 ? 0.3 : 0.2, c = Math.cos(pitch), s = Math.sin(pitch);
    const shake = this.cam.shake;
    const ex = this.cam.x + (Math.random() - 0.5) * shake, ey = this.cam.y + (Math.random() - 0.5) * shake, ez = 9.5;
    const near = 0.5, far = 200, A = (far + near) / (far - near), D = (-2 * far * near) / (far - near);
    const row = (x, y, z, k = 1) => [x * k, y * k, z * k, -(x * ex + y * ey + z * ez) * k];
    const r0 = row(1, 0, 0, 1 / tx), r1 = row(0, c, -s, 1 / ty), w = row(0, -s, -c);
    const r2 = w.map((v, i) => v * A + (i === 3 ? D : 0));
    this.vp = new Float32Array(16);
    [r0, r1, r2, w].forEach((r, j) => r.forEach((v, i) => { this.vp[i * 4 + j] = v; }));
    this.horizon = Math.round((this.height / 2) * (1 + Math.tan(pitch) / ty));
  }

  /** scene: { config, z, glow, glowSide, glowColor, ground(r), sprites(r) } */
  draw(scene) {
    const gl = this.gl;
    if (this.lost) return;
    this.resize();
    this.buildPipe(scene.config);
    this.camera();

    gl.bindFramebuffer(gl.FRAMEBUFFER, this.fbo);
    gl.viewport(0, 0, this.width, this.height);
    gl.disable(gl.DEPTH_TEST);
    gl.disable(gl.BLEND);
    gl.depthMask(true);
    gl.clear(gl.DEPTH_BUFFER_BIT);

    gl.bindVertexArray(this.empty);
    gl.useProgram(this.sky.p);
    gl.bindTexture(gl.TEXTURE_2D, this.mountains);
    gl.uniform2f(this.sky.u.size, this.width, this.height);
    gl.uniform1f(this.sky.u.horizon, this.horizon);
    gl.uniform1f(this.sky.u.shift, Math.round(this.cam.x * 4 + 90));
    gl.drawArrays(gl.TRIANGLES, 0, 3);

    gl.enable(gl.DEPTH_TEST);
    gl.depthFunc(gl.LEQUAL);
    const { u } = this.pipe;
    gl.useProgram(this.pipe.p);
    gl.uniformMatrix4fv(u.vp, false, this.vp);
    gl.uniform1f(u.riderZ, scene.z);
    gl.uniform1f(u.lip, lipS(scene.config));
    gl.uniform1f(u.flatHalf, scene.config.flatHalf);
    gl.uniform1f(u.glow, scene.glow);
    gl.uniform1f(u.glowSide, scene.glowSide);
    gl.uniform3fv(u.glowColor, scene.glowColor);
    gl.bindVertexArray(this.pipeVao);
    gl.drawArrays(gl.TRIANGLES, 0, this.pipeCount);

    gl.enable(gl.BLEND);
    gl.blendFunc(gl.SRC_ALPHA, gl.ONE_MINUS_SRC_ALPHA);
    gl.depthMask(false);
    this.begin();
    scene.ground(this);
    this.flush();
    gl.depthMask(true);
    scene.sprites(this);
    this.flush();

    gl.bindFramebuffer(gl.FRAMEBUFFER, null);
    gl.viewport(0, 0, this.canvas.width, this.canvas.height);
    gl.disable(gl.DEPTH_TEST);
    gl.disable(gl.BLEND);
    gl.useProgram(this.copy.p);
    gl.bindTexture(gl.TEXTURE_2D, this.target);
    gl.uniform1f(this.copy.u.scale, this.scale);
    gl.bindVertexArray(this.empty);
    gl.drawArrays(gl.TRIANGLES, 0, 3);
  }
}
