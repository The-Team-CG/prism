"use client";

import { useEffect, useRef } from "react";
import { cn } from "./utils";

const VERTEX = "attribute vec2 p; void main(){ gl_Position = vec4(p, 0., 1.); }";

/**
 * Slow, domain-warped noise in the colours of the P.R.I.S.M. mark, drawn as 8×8 ordered (Bayer) dither on deep ink.
 * `fade` is (bottom, top): how much the art dims toward that edge, so text laid over it stays readable.
 * `paper` draws the same field on the light page tone instead of ink, for the public pages.
 */
const FRAGMENT = `
precision highp float;
uniform vec2 r; uniform float t; uniform float px; uniform vec2 fade; uniform float paper;
float B2(vec2 a){ a = floor(a); return fract(a.x / 2. + a.y * a.y * .75); }
float B4(vec2 a){ return B2(.5 * a) * .25 + B2(a); }
float B8(vec2 a){ return B4(.5 * a) * .25 + B2(a); }
float h(vec2 p){ return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
float n(vec2 p){ vec2 i = floor(p), f = fract(p); f = f * f * (3. - 2. * f);
  return mix(mix(h(i), h(i + vec2(1, 0)), f.x), mix(h(i + vec2(0, 1)), h(i + vec2(1, 1)), f.x), f.y); }
float fbm(vec2 p){ float s = 0., a = .5; for (int i = 0; i < 5; i++) { s += a * n(p); p = p * 2.03 + 17.; a *= .5; } return s; }
vec3 ramp(float x){
  vec3 c0 = vec3(.251, .627, .816), c1 = vec3(.565, .376, .627), c2 = vec3(.878, .188, .478), c3 = vec3(.941, .376, .188);
  x = clamp(x, 0., 1.);
  return x < .333 ? mix(c0, c1, x * 3.) : x < .666 ? mix(c1, c2, (x - .333) * 3.) : mix(c2, c3, (x - .666) * 3.);
}
void main(){
  vec2 cell = floor(gl_FragCoord.xy / px);
  vec2 uv = (cell + .5) * px / r.y;
  vec2 w = uv * 1.25 + vec2(t * .035, -t * .025);
  w += vec2(fbm(w * 1.3 + t * .04), fbm(w * 1.3 - 3.1 - t * .03)) * 1.4;
  float f = fbm(w);
  float I = smoothstep(.32, .86, f) * 1.15;
  vec3 col = ramp(fract(f * 1.5 + uv.x * .2 - uv.y * .1));
  float y = gl_FragCoord.y / r.y;
  I *= mix(1., smoothstep(0., .5, y), fade.x) * mix(1., .2 + .8 * smoothstep(.85, .15, y), fade.y);
  float th = B8(cell);
  if (paper > .5) {
    vec3 ground = vec3(.965, .961, .953);
    vec3 o = mix(ground, mix(ground, col, .38), step(th, I * .95));
    gl_FragColor = vec4(mix(o, col, step(th, I * 1.5 - .62)), 1.);
    return;
  }
  vec3 ink = vec3(.051, .043, .059);
  vec3 o = mix(ink, col * .5, step(th, I));
  gl_FragColor = vec4(mix(o, col, step(th, I * 1.6 - .6)), 1.);
}`;

function compile(gl: WebGLRenderingContext, type: number, source: string) {
  const shader = gl.createShader(type)!;
  gl.shaderSource(shader, source);
  gl.compileShader(shader);
  return shader;
}

/**
 * The dithered brand art: behind the access pages on ink, and the sky of the public pages on paper. It animates only
 * while on screen and the tab is visible, holds a single frame for people who prefer reduced motion, and leaves the
 * background showing where WebGL is missing. `cell` is the dither square in CSS pixels.
 */
export function PrismDither({ fade, tone = "ink", cell = 3, className }: {
  fade: "bottom" | "top" | "none";
  tone?: "ink" | "paper";
  cell?: number;
  className?: string;
}) {
  const hostRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const host = hostRef.current;
    if (!host) return;
    // A canvas per mount: a context lost on unmount is never handed back to the next mount.
    const canvas = document.createElement("canvas");
    canvas.className = "block size-full";
    const gl = canvas.getContext("webgl", { antialias: false, alpha: false });
    if (!gl) return;
    host.appendChild(canvas);

    const program = gl.createProgram()!;
    gl.attachShader(program, compile(gl, gl.VERTEX_SHADER, VERTEX));
    gl.attachShader(program, compile(gl, gl.FRAGMENT_SHADER, FRAGMENT));
    gl.linkProgram(program);
    gl.useProgram(program);
    gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer());
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW);
    const position = gl.getAttribLocation(program, "p");
    gl.enableVertexAttribArray(position);
    gl.vertexAttribPointer(position, 2, gl.FLOAT, false, 0, 0);
    const resolution = gl.getUniformLocation(program, "r");
    const time = gl.getUniformLocation(program, "t");
    const pixel = gl.getUniformLocation(program, "px");
    gl.uniform2f(gl.getUniformLocation(program, "fade"), fade === "bottom" ? 1 : 0, fade === "top" ? 1 : 0);
    gl.uniform1f(gl.getUniformLocation(program, "paper"), tone === "paper" ? 1 : 0);

    const reducedMotion = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    const start = performance.now();
    let frame = 0;
    let onScreen = true;

    const draw = (now: number) => {
      const ratio = Math.min(window.devicePixelRatio || 1, 2);
      const width = Math.round(canvas.clientWidth * ratio);
      const height = Math.round(canvas.clientHeight * ratio);
      if (canvas.width !== width || canvas.height !== height) {
        canvas.width = width;
        canvas.height = height;
      }
      gl.viewport(0, 0, width, height);
      gl.uniform2f(resolution, width, height);
      gl.uniform1f(time, reducedMotion ? 8 : (now - start) / 1000 + 4);
      gl.uniform1f(pixel, cell * ratio);
      gl.drawArrays(gl.TRIANGLES, 0, 3);
    };
    const loop = (now: number) => {
      draw(now);
      frame = requestAnimationFrame(loop);
    };
    const sync = () => {
      cancelAnimationFrame(frame);
      if (reducedMotion || !onScreen || document.hidden) {
        draw(performance.now());
        return;
      }
      frame = requestAnimationFrame(loop);
    };
    const observer = new IntersectionObserver(([entry]) => {
      onScreen = entry?.isIntersecting ?? true;
      sync();
    });
    observer.observe(canvas);
    document.addEventListener("visibilitychange", sync);
    window.addEventListener("resize", sync);
    sync();

    return () => {
      cancelAnimationFrame(frame);
      observer.disconnect();
      document.removeEventListener("visibilitychange", sync);
      window.removeEventListener("resize", sync);
      gl.getExtension("WEBGL_lose_context")?.loseContext();
      canvas.remove();
    };
  }, [fade, tone, cell]);

  return <div ref={hostRef} aria-hidden="true" className={cn("absolute inset-0", className)} />;
}
