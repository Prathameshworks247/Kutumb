"use client";

import { useEffect, useRef } from "react";
import { glsl, PALETTE } from "@/lib/palette";

const MARGIN = 60; // room for ripples and rings outside the stage
const VERTEX = `varying vec2 vAt; void main() { vAt = position.xy * 2.6; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`;
const FRAGMENT = `
  varying vec2 vAt;
  uniform float uTime, uSeed, uLoud, uVoice, uOver, uPixel;

  // Simplex noise by Ashima Arts and Stefan Gustavson (MIT licence).
  vec4 permute(vec4 x) { return mod(((x * 34.0) + 1.0) * x, 289.0); }
  float noise(vec3 v) {
    const vec2 C = vec2(1.0 / 6.0, 1.0 / 3.0);
    vec3 i = floor(v + dot(v, C.yyy)), x0 = v - i + dot(i, C.xxx);
    vec3 g = step(x0.yzx, x0.xyz), l = 1.0 - g;
    vec3 i1 = min(g.xyz, l.zxy), i2 = max(g.xyz, l.zxy);
    vec3 x1 = x0 - i1 + C.xxx, x2 = x0 - i2 + C.yyy, x3 = x0 - 0.5;
    i = mod(i, 289.0);
    vec4 p = permute(permute(permute(i.z + vec4(0.0, i1.z, i2.z, 1.0)) + i.y + vec4(0.0, i1.y, i2.y, 1.0)) + i.x + vec4(0.0, i1.x, i2.x, 1.0));
    vec3 ns = 0.142857142857 * vec3(2.0, 0.5, 1.0) - vec3(0.0, 1.0, 0.0);
    vec4 j = p - 49.0 * floor(p * ns.z * ns.z), x_ = floor(j * ns.z), y_ = floor(j - 7.0 * x_);
    vec4 x = x_ * ns.x + ns.yyyy, y = y_ * ns.x + ns.yyyy, h = 1.0 - abs(x) - abs(y);
    vec4 b0 = vec4(x.xy, y.xy), b1 = vec4(x.zw, y.zw);
    vec4 s0 = floor(b0) * 2.0 + 1.0, s1 = floor(b1) * 2.0 + 1.0, sh = -step(h, vec4(0.0));
    vec4 a0 = b0.xzyw + s0.xzyw * sh.xxyy, a1 = b1.xzyw + s1.xzyw * sh.zzww;
    vec3 p0 = vec3(a0.xy, h.x), p1 = vec3(a0.zw, h.y), p2 = vec3(a1.xy, h.z), p3 = vec3(a1.zw, h.w);
    vec4 norm = 1.79284291400159 - 0.85373472095314 * vec4(dot(p0, p0), dot(p1, p1), dot(p2, p2), dot(p3, p3));
    vec4 m = max(0.6 - vec4(dot(x0, x0), dot(x1, x1), dot(x2, x2), dot(x3, x3)), 0.0);
    m = m * m;
    return 42.0 * dot(m * m, vec4(dot(p0 * norm.x, x0), dot(p1 * norm.y, x1), dot(p2 * norm.z, x2), dot(p3 * norm.w, x3)));
  }

  void main() {
    // The skin: nearly still when quiet, rippling with the voice.
    vec2 way = normalize(vAt + 0.0001);
    float ripple = noise(vec3(way * 0.9, uTime * 0.35 + uSeed)) * 0.02
      + noise(vec3(way * 1.15, uTime * 1.5 + uSeed)) * 0.09 * uLoud;
    float edge = 1.0 + ripple + uLoud * 0.02;
    float away = length(vAt) / edge;
    float alpha = 1.0 - smoothstep(1.0 - uPixel * 1.5, 1.0, away);
    if (alpha <= 0.0) discard;

    float depth = sqrt(max(0.0, 1.0 - away * away));
    vec3 wobble = vec3(noise(vec3(vAt * 1.3, uTime * 0.3 + uSeed)), noise(vec3(vAt.yx * 1.3, uTime * 0.3 - uSeed)), 0.0);
    vec3 normal = normalize(vec3(vAt / edge, depth) + wobble * (0.1 + 0.25 * uLoud));
    float rim = pow(1.0 - depth, 2.2);

    vec3 colour = mix(vec3(1.0), vec3(0.92, 0.98, 0.965), smoothstep(0.5, -0.9, vAt.y));
    // Mother of pearl, only towards the rim so names stay easy to read.
    vec3 sheen = 0.5 + 0.5 * cos(6.283 * (vec3(0.0, 0.18, 0.42) + normal.x * 0.35 + normal.y * 0.55 + uTime * 0.02 + uSeed));
    colour = mix(colour, mix(${glsl(PALETTE.mint)}, sheen, 0.35), rim * 0.75);

    // The voice is a liquid inside. It rises, sloshes and settles.
    float surface = -0.42 + 0.3 * uLoud + sin(vAt.x * 3.2 + uTime * 2.6) * (0.025 + 0.07 * uLoud) + sin(vAt.x * 5.3 - uTime * 3.4) * 0.035 * uLoud;
    surface = mix(-1.3, surface, uVoice);
    float under = smoothstep(0.02, -0.02, vAt.y - surface);
    vec3 liquid = mix(vec3(1.0, 0.72, 0.83), ${glsl(PALETTE.rani)}, smoothstep(0.0, -0.75, vAt.y - surface));
    colour = mix(colour, mix(liquid, vec3(1.0), 0.1 * depth), under * 0.94);
    float haze = smoothstep(0.75, 0.0, vAt.y - surface) * (1.0 - under);
    colour = mix(colour, ${glsl(PALETTE.mint)}, haze * 0.55 * uVoice);
    colour += smoothstep(0.035, 0.0, abs(vAt.y - surface)) * 0.3 * uVoice;

    // Someone is held over it.
    colour = mix(colour, ${glsl(PALETTE.peacock)}, uOver * (0.08 + 0.85 * smoothstep(0.93, 0.98, away)));

    float shine = pow(max(0.0, dot(normal, normalize(vec3(-0.45, 0.62, 0.65)))), 70.0);
    float under_light = pow(max(0.0, dot(normal, normalize(vec3(0.5, -0.72, 0.45)))), 14.0);
    colour += shine * 0.9 + under_light * vec3(0.25, 0.2, 0.3) * 0.6;
    gl_FragColor = vec4(colour * alpha, alpha);
  }`;

/**
 * Draws every language bubble as liquid, under its name and faces. It follows the elements in the page, so
 * dragging, layout and movement stay theirs. Without WebGL the page's own bubbles show instead.
 */
export function Pearls({ loudness }: { loudness: (language: string) => number }) {
  const canvas = useRef<HTMLCanvasElement>(null);
  const latest = useRef(loudness);
  useEffect(() => { latest.current = loudness; });
  useEffect(() => {
    let stop = () => {};
    let gone = false;
    import("three")
      .then((THREE) => { if (!gone) stop = start(THREE, canvas.current!, latest); })
      .catch((error) => console.warn("No 3D here, so showing plain bubbles.", error));
    return () => {
      gone = true;
      stop();
    };
  }, []);
  return <canvas ref={canvas} aria-hidden className="pointer-events-none absolute" style={{ left: -MARGIN, top: -MARGIN }} />;
}

function start(THREE: typeof import("three"), canvas: HTMLCanvasElement, loudness: { current: (language: string) => number }) {
  const renderer = new THREE.WebGLRenderer({ canvas, alpha: true, antialias: false, premultipliedAlpha: true });
  const stage = canvas.parentElement!;
  const still = matchMedia("(prefers-reduced-motion: reduce)").matches;
  const scene = new THREE.Scene();
  const camera = new THREE.OrthographicCamera(0, 1, 0, 1, -10, 10);
  const shape = new THREE.PlaneGeometry(1, 1);
  const pearls = [...stage.querySelectorAll<HTMLElement>("[data-language]")].map((element, i) => {
    const look = new THREE.ShaderMaterial({
      vertexShader: VERTEX, fragmentShader: FRAGMENT, transparent: true, premultipliedAlpha: true, depthTest: false,
      uniforms: Object.fromEntries(["uTime", "uSeed", "uLoud", "uVoice", "uOver", "uPixel"].map((name) => [name, { value: 0 }])),
    });
    look.uniforms.uSeed.value = i * 3.7;
    const mesh = new THREE.Mesh(shape, look);
    scene.add(mesh);
    return { element, mesh, look };
  });

  let ratio = Math.min(devicePixelRatio, 2);
  let slow = 0;
  const resize = () => {
    const [width, height] = [stage.clientWidth + MARGIN * 2, stage.clientHeight + MARGIN * 2];
    renderer.setPixelRatio(ratio);
    renderer.setSize(width, height);
    camera.right = width;
    camera.top = height;
    camera.bottom = 0;
    camera.updateProjectionMatrix();
  };
  resize();
  const watcher = new ResizeObserver(resize);
  watcher.observe(stage);
  stage.dataset.liquid = "true";

  let before = performance.now();
  let frame = 0;
  const draw = (now: number) => {
    frame = requestAnimationFrame(draw);
    const passed = Math.min(0.1, (now - before) / 1000);
    before = now;
    // On a device that can't keep up, draw fewer pixels.
    slow = passed > 0.028 ? slow + 1 : Math.max(0, slow - 1);
    if (slow > 45 && ratio > 1) {
      ratio = 1;
      resize();
    }
    const home = canvas.getBoundingClientRect();
    for (const { element, mesh, look } of pearls) {
      const { left, top, width, height } = element.getBoundingClientRect();
      mesh.visible = width > 4 && element.style.opacity !== "0";
      if (!mesh.visible) continue;
      mesh.position.set(left + width / 2 - home.left, home.bottom - top - height / 2, 0);
      mesh.scale.setScalar(width * 1.3);
      mesh.renderOrder = element.dataset.over === "true" ? 1 : 0;
      const { uTime, uLoud, uVoice, uOver, uPixel } = look.uniforms;
      const near = (uniform: { value: number }, goal: number, speed: number) => {
        uniform.value += (goal - uniform.value) * Math.min(1, passed * speed);
      };
      if (!still) uTime.value += passed;
      const loud = still ? 0 : Math.min(1, loudness.current(element.dataset.language!));
      near(uLoud, loud, loud > uLoud.value ? 14 : 5); // quick to rise, slow to settle, like water
      near(uVoice, element.dataset.voice === "true" ? 1 : 0, 3.5);
      near(uOver, element.dataset.over === "true" ? 1 : 0, 14);
      uPixel.value = 2 / (width * ratio);
    }
    renderer.render(scene, camera);
  };
  frame = requestAnimationFrame(draw);

  return () => {
    cancelAnimationFrame(frame);
    watcher.disconnect();
    delete stage.dataset.liquid;
    pearls.forEach(({ look }) => look.dispose());
    shape.dispose();
    renderer.dispose();
  };
}
