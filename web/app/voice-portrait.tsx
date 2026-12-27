"use client";

import { type ReactNode, useEffect, useRef, useState } from "react";
import { PITCHES, SILKS, silkOf, toClay, TURNS } from "@/lib/voice-shape";

const VERTEX = `
  uniform sampler2D uClay; uniform float uSwell, uTurn;
  varying vec3 vNormal; varying float vOut, vUp;
  float clay(float around, float up) {
    // Halfway steps are rounded off, so dents are smooth.
    vec2 at = vec2(around * ${TURNS}.0, clamp(up * 1.3 - 0.15, 0.0, 1.0) * ${PITCHES - 1}.0) ;
    vec2 cell = floor(at), part = smoothstep(0.0, 1.0, at - cell);
    return texture2D(uClay, (cell + part + 0.5) / vec2(${TURNS}.0, ${PITCHES}.0)).r;
  }
  vec3 place(float around, float up) {
    float tilt = (up - 0.5) * 3.14159, turn = around * 6.28318;
    float out_ = 0.56 + clay(around, up) * uSwell * smoothstep(0.0, 0.22, cos(tilt));
    return vec3(cos(turn) * cos(tilt), sin(tilt), sin(turn) * cos(tilt)) * out_;
  }
  void main() {
    vec3 here = place(uv.x, uv.y);
    vec3 east = place(uv.x + 0.004, uv.y) - place(uv.x - 0.004, uv.y);
    vec3 north = place(uv.x, uv.y + 0.004) - place(uv.x, uv.y - 0.004);
    vec3 normal = length(east) < 0.0001 ? normalize(here) : normalize(cross(north, east));
    float c = cos(uTurn), s = sin(uTurn);
    mat3 turn = mat3(c, 0.0, -s, 0.0, 1.0, 0.0, s, 0.0, c);
    vNormal = normalMatrix * (turn * normal);
    vOut = clay(uv.x, uv.y);
    vUp = uv.y;
    gl_Position = projectionMatrix * modelViewMatrix * vec4(turn * here, 1.0);
  }`;
const FRAGMENT = `
  uniform vec3 uLow, uHigh; varying vec3 vNormal; varying float vOut, vUp;
  void main() {
    vec3 normal = normalize(vNormal);
    float light = 0.42 + 0.68 * max(0.0, dot(normal, normalize(vec3(-0.5, 0.7, 0.6))));
    vec3 colour = mix(uLow, uHigh, smoothstep(0.05, 0.85, vOut)) * light;
    colour *= 0.975 + 0.025 * sin(vUp * 260.0); // the grooves a potter's fingers leave
    colour += pow(max(0.0, dot(normal, normalize(vec3(-0.35, 0.55, 0.75)))), 36.0) * 0.55;
    colour += pow(1.0 - max(0.0, normal.z), 3.0) * uHigh * 0.4;
    gl_FragColor = vec4(colour, 1.0);
  }`;

type Portrait = { canvas: HTMLCanvasElement; clay: Uint8Array; silk: readonly [string, string]; loudness: { current?: () => number }; live: boolean };

// One 3D canvas nobody sees draws every portrait, because browsers only allow a few 3D canvases at once.
const portraits = new Set<Portrait>();
let studio: Promise<() => void> | undefined;

function hang(portrait: Portrait) {
  portraits.add(portrait);
  studio ??= import("three").then(openStudio);
  return () => {
    portraits.delete(portrait);
    if (portraits.size > 0) return;
    void studio?.then((close) => close(), () => {});
    studio = undefined;
  };
}

function openStudio(THREE: typeof import("three")) {
  const SIZE = 640;
  const renderer = new THREE.WebGLRenderer({ alpha: true, antialias: true });
  renderer.setSize(SIZE, SIZE, false);
  renderer.setScissorTest(true);
  const scene = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera(28, 1, 0.1, 20);
  camera.position.set(0, 1.15, 4.1);
  camera.lookAt(0, 0, 0);
  const shape = new THREE.SphereGeometry(1, 120, 64);
  const texture = new THREE.DataTexture(new Uint8Array(TURNS * PITCHES), TURNS, PITCHES, THREE.RedFormat);
  texture.wrapS = THREE.RepeatWrapping;
  texture.minFilter = texture.magFilter = THREE.LinearFilter;
  const look = new THREE.ShaderMaterial({
    vertexShader: VERTEX, fragmentShader: FRAGMENT, side: THREE.DoubleSide,
    uniforms: { uClay: { value: texture }, uSwell: { value: 0 }, uTurn: { value: 0 }, uLow: { value: new THREE.Color() }, uHigh: { value: new THREE.Color() } },
  });
  // Colours go to the screen as they are, like the rest of the page.
  renderer.outputColorSpace = THREE.LinearSRGBColorSpace;
  scene.add(new THREE.Mesh(shape, look));
  const still = matchMedia("(prefers-reduced-motion: reduce)").matches;
  const swell = new WeakMap<Portrait, number>();
  const drawn = new WeakSet<Portrait>();

  let frame = 0;
  let count = 0;
  const draw = (now: number) => {
    frame = requestAnimationFrame(draw);
    if (count++ % 2) return; // 30 a second is plenty at this size
    for (const portrait of portraits) {
      const { canvas, clay, silk, loudness, live } = portrait;
      if (still && drawn.has(portrait) && !live) continue;
      const size = Math.min(SIZE, canvas.width);
      const goal = 0.44 + (still ? 0 : 0.3 * (loudness.current?.() ?? 0));
      swell.set(portrait, (swell.get(portrait) ?? 0) + (goal - (swell.get(portrait) ?? 0)) * (still ? 1 : 0.2));
      texture.image.data!.set(clay);
      texture.needsUpdate = true;
      look.uniforms.uSwell.value = swell.get(portrait);
      look.uniforms.uTurn.value = still ? 0 : now / (live ? 1600 : 4000);
      look.uniforms.uLow.value.setStyle(silk[0], THREE.LinearSRGBColorSpace);
      look.uniforms.uHigh.value.setStyle(silk[1], THREE.LinearSRGBColorSpace);
      renderer.setViewport(0, 0, size, size);
      renderer.setScissor(0, 0, size, size);
      renderer.render(scene, camera);
      const context = canvas.getContext("2d")!;
      context.clearRect(0, 0, size, size);
      context.drawImage(renderer.domElement, 0, SIZE - size, size, size, 0, 0, size, size);
      drawn.add(portrait);
    }
  };
  frame = requestAnimationFrame(draw);
  return () => {
    cancelAnimationFrame(frame);
    [shape, texture, look].forEach((used) => used.dispose());
    renderer.dispose();
  };
}

type Props = {
  /** A saved shape, or clay that is still being pressed. */
  of: string | Uint8Array;
  /** Drawn at this many pixels, whatever size the page shows it. */
  pixels?: number;
  /** 0 to 1. The shape swells with it. */
  loudness?: () => number;
  /** Shown where there is no 3D. */
  children?: ReactNode;
};

/** Someone's voice as a slowly turning sculpture. */
export function VoicePortrait({ of, pixels = 160, loudness, children }: Props) {
  const canvas = useRef<HTMLCanvasElement>(null);
  const loud = useRef(loudness);
  const [failed, setFailed] = useState(false);
  useEffect(() => { loud.current = loudness; });
  useEffect(() => {
    if (failed) return;
    let gone = false;
    const live = typeof of !== "string";
    const take = hang({ canvas: canvas.current!, clay: live ? of : toClay(of), silk: live ? SILKS[0] : silkOf(of), loudness: loud, live });
    studio?.catch(() => { if (!gone) setFailed(true); });
    return () => {
      gone = true;
      take();
    };
  }, [of, failed]);
  if (failed) return children;
  return <canvas ref={canvas} aria-hidden width={pixels} height={pixels} className="portrait" />;
}
