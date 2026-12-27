"use client";

import { type CSSProperties, useEffect, useRef, useState } from "react";
import { BURSTS, makeFireworks } from "@/lib/fireworks";
import { hometownInScene } from "@/lib/india-scene";
import { type Language, LANGUAGES } from "@/lib/languages";
import { newYearAt } from "@/lib/new-year";
import { glsl, PALETTE } from "@/lib/palette";
import { terrainDots } from "@/lib/terrain";

// The voice starts in the first town and reaches the others.
const TOWNS: [town: string, language: Language][] = [
  ["Pune", "mr-IN"], ["Hyderabad", "te-IN"], ["Hubballi", "kn-IN"], ["Ahmedabad", "gu-IN"], ["Chennai", "ta-IN"], ["Kochi", "ml-IN"],
  ["Delhi", "en-IN"], ["Lucknow", "hi-IN"], ["Bhubaneswar", "od-IN"], ["Amritsar", "pa-IN"], ["Kolkata", "bn-IN"], ["Guwahati", "as-IN"],
];
// Seconds from the start
const [SPEAKS, GATHERS, DAWNS, LANDED, OVER] = [0.8, 3.7, 5.7, 6.7, 7];
const WAVE_SPEED = 9.5;

const VERTEX = `
  attribute vec2 aLetter; attribute float aSeed;
  uniform float uTime, uWave, uPixels, uRatio, uDawn, uEm;
  uniform vec2 uView, uTitle;
  uniform vec4 uTowns[${TOWNS.length}], uFlashes[${BURSTS}]; uniform vec3 uFlashColours[${BURSTS}];
  varying vec4 vColour;
  void main() {
    float away = distance(position.xz, uTowns[0].xz);
    float behind = uWave - away; // how long ago the voice passed
    float passed = smoothstep(0.0, 0.6, behind);
    float ring = exp(-behind * behind * 0.9);
    float ripple = passed * sin(behind * 3.4) * exp(-behind * 0.3);
    vec3 place = position + vec3(0.0, ring * 0.75 + ripple * 0.22, 0.0);

    float light = 0.5 + 0.7 * max(0.0, dot(normal, normalize(vec3(-0.5, 0.8, 0.4))));
    vec3 colour = mix(${glsl("#1f8580")}, ${glsl("#c4fff0")}, smoothstep(0.1, 0.95, position.y)) * light;
    float warmth = ring + max(0.0, ripple) * 0.5;
    for (int i = 0; i < ${TOWNS.length}; i++) {
      float far = distance(position.xz, uTowns[i].xz);
      warmth += exp(-far * far * 1.1) * uTowns[i].w;
    }
    // Before anyone speaks there is only a murmur in the first town.
    warmth += exp(-away * away * 1.2) * (0.9 + 0.5 * sin(uTime * 11.0)) * smoothstep(0.0, 0.3, uTime);
    colour = mix(colour, ${glsl("#ff4a8d")}, clamp(warmth, 0.0, 1.0));
    float seen = max(0.09, max(passed, clamp(warmth, 0.0, 1.0)));

    // Then every dot flies to its place in the name.
    float fly = smoothstep(0.0, 1.0, (uTime - ${GATHERS.toFixed(1)} - aSeed * 0.55) / 0.95);
    vec4 map = projectionMatrix * modelViewMatrix * vec4(place, 1.0);
    vec2 from = map.xy / map.w;
    vec2 to = (uTitle + aLetter * uEm) / uView * 2.0 - 1.0;
    to.y = -to.y;
    float swirl = sin(fly * 3.14159);
    vec2 bend = vec2(sin(aSeed * 51.0 + from.y * 4.0), cos(aSeed * 37.0 + from.x * 4.0)) * swirl * 0.16;
    gl_Position = vec4(mix(from, to, fly) + bend, 0.0, 1.0);

    vec3 name = mix(mix(${glsl("#c4fff0")}, ${glsl("#ff4a8d")}, step(0.8, fract(aSeed * 7.0))), ${glsl(PALETTE.ink)}, uDawn);
    colour = mix(colour, name, fly);
    for (int i = 0; i < ${BURSTS}; i++) colour = mix(colour, uFlashColours[i], uFlashes[i].w * 0.4 * (1.0 - uDawn));
    vColour = vec4(colour, mix(seen, 1.0, fly));
    float dot_ = uPixels * (0.105 + 0.05 * clamp(warmth, 0.0, 1.0)) / map.w;
    gl_PointSize = mix(dot_, max(1.7, uEm * 0.0155) * uRatio, fly) * (1.0 + swirl * 0.5);
  }`;
const FRAGMENT = `
  varying vec4 vColour;
  void main() {
    gl_FragColor = vec4(vColour.rgb, vColour.a * (1.0 - smoothstep(0.38, 0.5, length(gl_PointCoord - 0.5))));
    if (gl_FragColor.a < 0.02) discard;
  }`;

let played = false; // once each time the site is loaded

/** One voice crosses India in the dark, lights its towns, and becomes the title. Any key or tap skips it. */
export function Opening() {
  const [showing, setShowing] = useState(() => !played && !matchMedia("(prefers-reduced-motion: reduce)").matches);
  const box = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!showing) return;
    let stop = () => {};
    let gone = false;
    const end = () => {
      played = true;
      setShowing(false);
    };
    document.body.dataset.opening = "true";
    addEventListener("pointerdown", end);
    addEventListener("keydown", end);
    Promise.all([import("three"), document.fonts.ready])
      .then(([THREE]) => { if (!gone) stop = start(THREE, box.current!, end); })
      .catch((error) => {
        console.warn("No 3D here, so skipping the opening.", error);
        end();
      });
    return () => {
      gone = true;
      stop();
      removeEventListener("pointerdown", end);
      removeEventListener("keydown", end);
      delete document.body.dataset.opening;
    };
  }, [showing]);

  if (!showing) return null;
  return (
    <div ref={box} className="opening">
      <div className="opening-night" />
      <canvas aria-hidden className="absolute inset-0 size-full" />
      {TOWNS.map(([town, language]) => (
        <span key={town} aria-hidden lang={language} className="opening-town" style={{ opacity: 0 } as CSSProperties}>{LANGUAGES[language].native}</span>
      ))}
      <button className="opening-skip">Skip</button>
    </div>
  );
}

function start(THREE: typeof import("three"), box: HTMLElement, end: () => void) {
  const canvas = box.querySelector("canvas")!;
  const night = box.querySelector<HTMLElement>(".opening-night")!;
  const names = [...box.querySelectorAll<HTMLElement>(".opening-town")];
  const title = document.querySelector<HTMLElement>(".title span")!;
  const renderer = new THREE.WebGLRenderer({ canvas, alpha: true, antialias: true });
  const ratio = Math.min(devicePixelRatio, 2);
  const scene = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera(32, 1, 0.1, 300);
  const fireworks = makeFireworks(THREE);

  const dots = terrainDots(0.2);
  const count = dots.positions.length / 3;
  const land = new THREE.BufferGeometry();
  land.setAttribute("position", new THREE.Float32BufferAttribute(dots.positions, 3));
  land.setAttribute("normal", new THREE.Float32BufferAttribute(dots.normals, 3));
  land.setAttribute("aLetter", new THREE.Float32BufferAttribute(letters(title, count), 2));
  land.setAttribute("aSeed", new THREE.Float32BufferAttribute(Array.from({ length: count }, Math.random), 1));
  const towns = TOWNS.map(([town]) => new THREE.Vector4(...hometownInScene(town)!, 0));
  const look = new THREE.ShaderMaterial({
    vertexShader: VERTEX, fragmentShader: FRAGMENT, transparent: true, depthTest: false, depthWrite: false,
    uniforms: {
      uTime: { value: 0 }, uWave: { value: -9 }, uPixels: { value: 1 }, uRatio: { value: ratio }, uDawn: { value: 0 }, uEm: { value: 1 },
      uView: { value: new THREE.Vector2(1, 1) }, uTitle: { value: new THREE.Vector2() }, uTowns: { value: towns }, ...fireworks.light,
    },
  });
  const points = new THREE.Points(land, look);
  points.frustumCulled = false;
  scene.add(points, fireworks.points);

  const middle = new THREE.Vector3(0, 0, 0.4);
  const spot = new THREE.Vector3();
  let distance = 60;
  const resize = () => {
    const { clientWidth: width, clientHeight: height } = box;
    renderer.setPixelRatio(ratio);
    renderer.setSize(width, height, false);
    camera.aspect = width / height;
    camera.updateProjectionMatrix();
    const tall = 2 * Math.tan(THREE.MathUtils.degToRad(camera.fov / 2));
    distance = Math.max(29 / tall, 31 / (tall * camera.aspect));
    look.uniforms.uView.value.set(width, height);
    look.uniforms.uPixels.value = (height * ratio) / tall;
    fireworks.pixels(look.uniforms.uPixels.value);
  };
  resize();
  const watcher = new ResizeObserver(resize);
  watcher.observe(box);

  const festive = newYearAt(new Date()) !== null;
  const { smoothstep, lerp } = THREE.MathUtils;
  let time = 0;
  let before = performance.now();
  let frame = 0;
  const draw = (now: number) => {
    frame = requestAnimationFrame(draw);
    const passed = Math.min(0.05, Math.max(0, now - before) / 1000); // a slow start pauses it and skips nothing
    before = now;
    time += passed;
    if (time > OVER) return end();
    const { uTime, uWave, uDawn, uEm, uTitle } = look.uniforms;
    const { clientWidth: width, clientHeight: height } = box;
    uTime.value = time;
    uWave.value = (time - SPEAKS) * WAVE_SPEED;

    // The camera comes down as the voice spreads.
    const pitch = lerp(0.62, 1.05, smoothstep(time, 0, GATHERS + 0.6));
    const back = distance * lerp(0.82, 1, smoothstep(time, SPEAKS, GATHERS));
    camera.position.set(Math.sin((time - 2.4) * 0.06) * 9, Math.sin(pitch) * back, Math.cos(pitch) * back).add(middle);
    camera.lookAt(middle);
    camera.updateMatrixWorld();

    // The name is made large in the middle, then takes its place on the page as day breaks.
    const dawn = smoothstep(time, DAWNS, LANDED);
    const page = title.getBoundingClientRect();
    const big = Math.min(width * 0.21, 250);
    uDawn.value = dawn;
    uEm.value = lerp(big, parseFloat(getComputedStyle(title).fontSize), dawn);
    uTitle.value.set(lerp(width / 2, page.left + page.width / 2, dawn), lerp(height / 2, page.top + page.height / 2, dawn));
    night.style.opacity = String(1 - dawn);
    canvas.style.opacity = String(1 - smoothstep(time, LANDED, OVER));
    if (time > LANDED) document.body.dataset.opening = "landed";

    towns.forEach((town, i) => {
      const since = uWave.value - Math.hypot(town.x - towns[0].x, town.z - towns[0].z);
      const gathering = 1 - smoothstep(time, GATHERS, GATHERS + 0.5);
      town.w = smoothstep(since, 0, 0.8) * gathering;
      spot.set(town.x, town.y, town.z).project(camera);
      names[i].style.opacity = String(town.w);
      names[i].style.transform = `translate(${((spot.x + 1) / 2) * width}px, ${((1 - spot.y) / 2) * height}px) translate(-50%, -165%) scale(${1.5 - 0.5 * smoothstep(since, 0, 3)})`;
    });
    fireworks.draw(passed, festive && time > GATHERS + 0.3 && time < DAWNS, () => {
      const side = Math.random() < 0.5 ? -1 : 1;
      return [side * (4 + Math.random() * 9) * Math.min(1, camera.aspect), 5 + Math.random() * 3, -7 + Math.random() * 14];
    });
    renderer.render(scene, camera);
  };
  frame = requestAnimationFrame(draw);

  return () => {
    cancelAnimationFrame(frame);
    watcher.disconnect();
    fireworks.close();
    land.dispose();
    look.dispose();
    renderer.dispose();
  };
}

/** Random places inside the title's letters, in ems from the middle of its box. */
function letters(title: HTMLElement, count: number) {
  const em = 200;
  const canvas = document.createElement("canvas");
  const context = canvas.getContext("2d", { willReadFrequently: true })!;
  const style = getComputedStyle(title);
  const font = `${style.fontWeight} ${em}px ${style.fontFamily}`;
  const spacing = `${(parseFloat(style.letterSpacing) || 0) / parseFloat(style.fontSize)}em`;
  const prepare = () => Object.assign(context, { font, letterSpacing: spacing, textAlign: "center" });
  prepare();
  const name = title.textContent!;
  const { fontBoundingBoxAscent: up, fontBoundingBoxDescent: down } = context.measureText(name);
  canvas.width = Math.ceil(context.measureText(name).width) + 40;
  canvas.height = Math.ceil(up + down);
  prepare(); // resizing forgets it
  context.fillText(name, canvas.width / 2, up);
  const { data } = context.getImageData(0, 0, canvas.width, canvas.height);
  const inside: number[] = [];
  for (let i = 3; i < data.length; i += 4) if (data[i] > 128) inside.push((i - 3) / 4);
  if (inside.length === 0) throw new Error("The title has no letters to fly to");
  return Array.from({ length: count }, () => {
    const pixel = inside[Math.floor(Math.random() * inside.length)];
    return [((pixel % canvas.width) - canvas.width / 2) / em, (Math.floor(pixel / canvas.width) - canvas.height / 2) / em];
  }).flat();
}
