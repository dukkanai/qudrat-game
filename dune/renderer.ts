import type { ExpoWebGLRenderingContext as GL } from "expo-gl";
import { meshes, matrices, viewProjection } from "./mesh";
import { height } from "./ground";
import type { Drive, Sand } from "./types";

const vertex = `
attribute vec3 p;
attribute vec3 color;
uniform mat4 m;
uniform mediump float mode, scale;
varying mediump vec3 tint;
void main(){
 if(mode<0.5){
   gl_Position=vec4(p.xy,1.,1.);
   tint=vec3(p.xy*0.5+0.5,0.);
 } else {
   gl_Position=m*vec4(p,1.);
   float haze=smoothstep(30.,155.,gl_Position.w)*0.82;
   tint=mode>1.5 ? color : mix(color,vec3(1.,.876,.726),haze);
 }
 gl_PointSize=clamp(scale*color.x/max(1.,gl_Position.w),1.,96.);
}`;
const fragment = `
precision mediump float;
uniform mediump float mode,aspect;
varying mediump vec3 tint;
void main(){
 if(mode<0.5){
   vec3 sky=mix(vec3(1.,.89,.74),vec3(.29,.62,.79),smoothstep(.48,1.08,tint.y));
   float r=length((tint.xy-vec2(.74,.76))*vec2(aspect,1.));
   sky=mix(sky,vec3(1.,.9,.65),.5*exp(-r*9.));
   gl_FragColor=vec4(mix(sky,vec3(1.,.985,.88),1.-smoothstep(.037,.042,r)),1.);
 } else if(mode>1.5){
   float r=length(gl_PointCoord-.5);
   gl_FragColor=vec4(1.,.82,.55,(1.-smoothstep(.04,.5,r))*tint.y);
 } else gl_FragColor=vec4(tint,1.);
}`;

// Buffers are uploaded once for this surface. Only transforms and a small
// dust stream change on each draw. Nothing here feeds the physical solver.
export function makeRenderer(gl: GL, sand: Sand) {
  const program = gl.createProgram()!;
  const buffers: WebGLBuffer[] = [];
  const dispose = () => {
    for (const b of buffers) gl.deleteBuffer(b);
    gl.deleteProgram(program);
  };
  function attach(type: number, source: string) {
    const shader = gl.createShader(type)!;
    try {
      gl.shaderSource(shader, source);
      gl.compileShader(shader);
      if (!gl.getShaderParameter(shader, gl.COMPILE_STATUS))
        throw Error(gl.getShaderInfoLog(shader) ?? "shader");
      gl.attachShader(program, shader);
    } finally {
      gl.deleteShader(shader);
    }
  }
  try {
    attach(gl.VERTEX_SHADER, vertex);
    attach(gl.FRAGMENT_SHADER, fragment);
    gl.linkProgram(program);
    if (!gl.getProgramParameter(program, gl.LINK_STATUS))
      throw Error(gl.getProgramInfoLog(program) ?? "link");
    gl.useProgram(program);
    const p = gl.getAttribLocation(program, "p"),
      c = gl.getAttribLocation(program, "color");
    gl.enableVertexAttribArray(p);
    gl.enableVertexAttribArray(c);
    const m = gl.getUniformLocation(program, "m"),
      mode = gl.getUniformLocation(program, "mode"),
      aspect = gl.getUniformLocation(program, "aspect"),
      scale = gl.getUniformLocation(program, "scale");
    function bind(buffer: WebGLBuffer) {
      gl.bindBuffer(gl.ARRAY_BUFFER, buffer);
      gl.vertexAttribPointer(p, 3, gl.FLOAT, false, 24, 0);
      gl.vertexAttribPointer(c, 3, gl.FLOAT, false, 24, 12);
    }
    function upload(data: Float32Array, dynamic = false) {
      const buffer = gl.createBuffer()!;
      buffers.push(buffer);
      bind(buffer);
      gl.bufferData(
        gl.ARRAY_BUFFER,
        data,
        dynamic ? gl.DYNAMIC_DRAW : gl.STATIC_DRAW,
      );
      return { buffer, count: data.length / 6 };
    }
    const sky = upload(
      new Float32Array([
        -1, -1, 0, 0, 0, 0, 3, -1, 0, 0, 0, 0, -1, 3, 0, 0, 0, 0,
      ]),
    );
    const objects = meshes(sand).map((data) => upload(data));
    const particles = new Float32Array(24 * 6),
      dust = upload(particles, true);
    function draw(s: Drive, reduced = false) {
      const w = gl.drawingBufferWidth,
        h = gl.drawingBufferHeight;
      if (!w || !h) return;
      const ratio = w / h;
      gl.viewport(0, 0, w, h);
      gl.clearColor(1, 0.89, 0.74, 1);
      gl.clear(gl.DEPTH_BUFFER_BIT | gl.COLOR_BUFFER_BIT);
      gl.uniform1f(aspect, ratio);
      gl.uniform1f(scale, h);
      gl.disable(gl.DEPTH_TEST);
      gl.uniform1f(mode, 0);
      bind(sky.buffer);
      gl.drawArrays(gl.TRIANGLES, 0, 3);
      gl.enable(gl.DEPTH_TEST);
      gl.depthFunc(gl.LEQUAL);
      gl.uniform1f(mode, 1);
      const transforms = matrices(s, ratio);
      objects.forEach(({ buffer, count }, i) => {
        bind(buffer);
        gl.uniformMatrix4fv(m, false, transforms[i]);
        gl.drawArrays(gl.TRIANGLES, 0, count);
      });
      const spray = Math.min(
        1,
        (Math.abs(s.rear.omega * 0.4 - s.vx) * 0.16 + Math.abs(s.vx) * 0.025) *
          Math.min(1, s.rear.load / 8000),
      );
      if (!reduced && spray > 0.025) {
        for (let i = 0; i < 24; i++) {
          const u = (s.tick / 32 + i * 0.618) % 1,
            x = s.x - 1.6 - u * (0.95 + Math.abs(s.vx) * 0.38);
          const j = i * 6;
          particles[j] = x;
          particles[j + 1] =
            height(x) + 0.08 + (0.35 + spray) * u * (1 - u) * 2;
          particles[j + 2] =
            (i % 2 ? 1 : -1) * (0.84 + u * (0.21 + (i % 5) * 0.11));
          particles[j + 3] = 0.17 + u * 0.88;
          particles[j + 4] = (1 - u) * spray * 0.45;
        }
        gl.uniform1f(mode, 2);
        gl.uniformMatrix4fv(m, false, viewProjection(s, ratio));
        bind(dust.buffer);
        gl.bufferSubData(gl.ARRAY_BUFFER, 0, particles);
        gl.enable(gl.BLEND);
        gl.blendFunc(gl.SRC_ALPHA, gl.ONE_MINUS_SRC_ALPHA);
        gl.depthMask(false);
        gl.drawArrays(gl.POINTS, 0, dust.count);
        gl.depthMask(true);
        gl.disable(gl.BLEND);
      }
      gl.endFrameEXP();
    }
    return { draw, dispose };
  } catch (err) {
    dispose();
    throw err;
  }
}
