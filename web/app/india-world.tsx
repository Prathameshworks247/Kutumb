"use client";

import { useEffect, useRef, useState } from "react";
import { hometownInScene } from "@/lib/india-scene";
import { firstLetter } from "@/lib/name";
import { glsl, PALETTE } from "@/lib/palette";
import { hourInIndia, skyAt } from "@/lib/sky";
import { BURSTS, makeFireworks } from "@/lib/fireworks";
import { newYearAt } from "@/lib/new-year";
import { settle } from "@/lib/stage-layout";
import { terrainDots } from "@/lib/terrain";
import { describe, IndiaMap, type Relative } from "./india-map";
import { VoicePortrait } from "./voice-portrait";

export type Spots = Record<string, { x: number; y: number }>;

type Props = {
  people: Relative[];
  /** The call has started: fly down into the map. */
  diving?: boolean;
  /** Filled with where each face is on screen, so the call can start from there. */
  spots?: { current: Spots };
  /** Pretend it is this hour in India. */
  hour?: number;
  /** New Year fireworks. Follows the date unless set. */
  festive?: boolean;
};

const MOST_LAMPS = 12;
const DIVE_SECONDS = 1.7;

const LAND_VERTEX = `
  uniform float uPixels, uReveal, uTime;
  uniform vec3 uLand, uPeak, uSun, uFrom;
  uniform float uNight;
  uniform vec4 uLamps[${MOST_LAMPS}], uFlashes[${BURSTS}];
  uniform vec3 uFlashColours[${BURSTS}];
  varying vec4 vColour;
  void main() {
    float light = 0.45 + 0.75 * max(0.0, dot(normalize(normal), normalize(uSun)));
    vec3 colour = mix(uLand, uPeak, smoothstep(0.1, 0.95, position.y)) * mix(light, 0.35 + light * 0.75, uNight);
    float warmth = 0.0;
    vec3 place = position;
    for (int i = 0; i < ${MOST_LAMPS}; i++) {
      if (uLamps[i].w < 0.5) continue;
      float away = distance(position.xz, uLamps[i].xz);
      warmth += exp(-away * away * 0.55);
      // Someone on a call sends ripples through the land.
      if (uLamps[i].w > 1.5) {
        float ripple = sin(away * 3.2 - uTime * 4.0) * exp(-away * 0.42);
        warmth += max(0.0, ripple) * 0.55;
        place.y += ripple * 0.12;
      }
    }
    colour = mix(colour, vec3(1.0, 0.25, 0.52), clamp(warmth, 0.0, 1.0) * 0.92);
    // Fireworks light the land under them.
    for (int i = 0; i < ${BURSTS}; i++) {
      float away = distance(position.xz, uFlashes[i].xz);
      colour = mix(colour, uFlashColours[i], uFlashes[i].w * exp(-away * away * 0.045) * 0.75);
    }
    float shown = smoothstep(0.0, 3.0, uReveal - distance(position.xz, uFrom.xz));
    vColour = vec4(colour, shown * (0.88 + 0.12 * uNight));
    vec4 seen = modelViewMatrix * vec4(place + vec3(0.0, (1.0 - shown) * -1.5, 0.0), 1.0);
    gl_Position = projectionMatrix * seen;
    gl_PointSize = uPixels * (0.155 + 0.06 * clamp(warmth, 0.0, 1.0)) / -seen.z;
  }`;
const LAND_FRAGMENT = `
  varying vec4 vColour;
  void main() {
    float edge = length(gl_PointCoord - 0.5);
    gl_FragColor = vec4(vColour.rgb, vColour.a * (1.0 - smoothstep(0.38, 0.5, edge)));
    if (gl_FragColor.a < 0.02) discard;
  }`;
const PLAIN_VERTEX = `varying vec2 vUv; void main() { vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`;
const THREAD_FRAGMENT = `
  varying vec2 vUv; uniform float uTime, uNight, uDown;
  void main() {
    if (vUv.x > uTime * 0.9) discard;
    float spark = smoothstep(0.1, 0.0, abs(fract(uTime * 0.28) * 1.4 - 0.2 - vUv.x));
    vec3 far = mix(${glsl(PALETTE.peacock)}, vec3(0.5, 1.0, 0.88), uNight);
    gl_FragColor = vec4(mix(mix(vec3(1.0, 0.2, 0.5), far, vUv.x), vec3(1.0, 0.95, 0.97), spark), 0.92 * (1.0 - smoothstep(0.05, 0.45, uDown)));
  }`;
const GLOW_FRAGMENT = `
  varying vec2 vUv; uniform float uTime, uNight;
  void main() {
    float away = length(vUv - 0.5) * 2.0;
    float flicker = 0.92 + 0.08 * sin(uTime * 5.0) * sin(uTime * 3.1);
    float glow = pow(max(0.0, 1.0 - away), 2.4) * flicker * mix(0.55, 0.95, uNight);
    float flame = 1.0 - smoothstep(0.05, 0.09, away);
    gl_FragColor = vec4(mix(vec3(1.0, 0.3, 0.55), vec3(1.0, 0.92, 0.94), flame), max(glow, flame));
  }`;

const ease = (t: number) => (t < 0.5 ? 4 * t ** 3 : 1 - (-2 * t + 2) ** 3 / 2);

/** India in 3D behind the page, at the hour it is there, with a lamp in every hometown. */
export function IndiaWorld(props: Props) {
  const { people, diving = false, hour } = props;
  const box = useRef<HTMLDivElement>(null);
  const canvas = useRef<HTMLCanvasElement>(null);
  const [failed, setFailed] = useState(false);
  const latest = useRef(props);
  useEffect(() => { latest.current = props; });
  const placed = people
    .toSorted((a, b) => Number(b.isMe) - Number(a.isMe))
    .filter((person) => hometownInScene(person.hometown))
    .slice(0, MOST_LAMPS);

  // The sky, and light or dark text on top of it.
  useEffect(() => {
    if (failed) return; // the flat map has a light page
    const paint = () => {
      const sky = skyAt(hour ?? hourInIndia(new Date()));
      box.current?.style.setProperty("background", `linear-gradient(${sky.top}, ${sky.bottom})`);
      document.body.dataset.night = String(sky.night > 0.5);
    };
    paint();
    const timer = setInterval(paint, 60_000);
    return () => {
      clearInterval(timer);
      delete document.body.dataset.night;
    };
  }, [hour, failed]);

  useEffect(() => {
    if (failed) return;
    let stop = () => {};
    let gone = false;
    import("three")
      .then((THREE) => { if (!gone) stop = start(THREE, canvas.current!, box.current!, latest); })
      .catch((error) => {
        console.warn("No 3D here, so showing the flat map.", error);
        if (!gone) setFailed(true);
      });
    return () => {
      gone = true;
      stop();
    };
  }, [failed]);

  if (failed) return <IndiaMap people={people} />;
  return (
    <>
      <div ref={box} className="india-world" data-diving={diving} role="img" aria-label={describe(placed)}>
        <canvas ref={canvas} className="absolute inset-0 size-full" />
        {placed.map((person) => (
          <div key={person.id} data-id={person.id} data-hometown-of={person.name} data-live={person.inCall} className="lantern">
            <i className="lantern-stem" />
            <span className="lantern-face">
              {person.portrait ? <VoicePortrait of={person.portrait}>{firstLetter(person.name)}</VoicePortrait> : firstLetter(person.name)}
            </span>
            <span className="lantern-name">{person.isMe ? "You" : person.name}</span>
          </div>
        ))}
      </div>
      <div className="india-room" />
    </>
  );
}

/** Draws until the returned function is called. Throws if the device has no WebGL. */
function start(THREE: typeof import("three"), canvas: HTMLCanvasElement, box: HTMLElement, latest: { current: Props }) {
  const renderer = new THREE.WebGLRenderer({ canvas, alpha: true, antialias: true });
  const still = matchMedia("(prefers-reduced-motion: reduce)").matches;
  const scene = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera(32, 1, 0.1, 300);
  const shared = { uTime: { value: 0 }, uNight: { value: 0 }, uDown: { value: 0 } };

  const dots = terrainDots(0.3);
  const land = new THREE.BufferGeometry();
  land.setAttribute("position", new THREE.Float32BufferAttribute(dots.positions, 3));
  land.setAttribute("normal", new THREE.Float32BufferAttribute(dots.normals, 3));
  const fireworks = makeFireworks(THREE);
  scene.add(fireworks.points);
  const lamps = Array.from({ length: MOST_LAMPS }, () => new THREE.Vector4());
  const landLook = new THREE.ShaderMaterial({
    vertexShader: LAND_VERTEX, fragmentShader: LAND_FRAGMENT, transparent: true, depthWrite: false,
    uniforms: {
      ...shared, ...fireworks.light, uPixels: { value: 1 }, uReveal: { value: 0 }, uLamps: { value: lamps }, uFrom: { value: new THREE.Vector3() },
      uLand: { value: new THREE.Vector3() }, uPeak: { value: new THREE.Vector3() }, uSun: { value: new THREE.Vector3() },
    },
  });
  scene.add(new THREE.Points(land, landLook));

  const threadLook = (began: number) => new THREE.ShaderMaterial({
    vertexShader: PLAIN_VERTEX, fragmentShader: THREAD_FRAGMENT, transparent: true, depthWrite: false,
    uniforms: { uNight: shared.uNight, uDown: shared.uDown, uTime: { value: -began } },
  });
  const glowLook = new THREE.ShaderMaterial({ vertexShader: PLAIN_VERTEX, fragmentShader: GLOW_FRAGMENT, transparent: true, depthWrite: false, depthTest: false, uniforms: shared });
  const glowShape = new THREE.PlaneGeometry(3.4, 3.4);
  const lights = new THREE.Group();
  scene.add(lights);
  type Home = { id: string; at: import("three").Vector3 };
  let homes: Home[] = [];
  let shown = "";

  const forget = () => {
    lights.traverse((child) => {
      if (!(child instanceof THREE.Mesh) || child.geometry === glowShape) return;
      child.geometry.dispose();
      (child.material as import("three").Material).dispose();
    });
    lights.clear();
  };
  /** Puts lamps and threads where people are from. */
  function light(people: Relative[]) {
    const placed = people.toSorted((a, b) => Number(b.isMe) - Number(a.isMe)).filter((p) => hometownInScene(p.hometown)).slice(0, MOST_LAMPS);
    lamps.forEach((lamp, i) => {
      const person = placed[i];
      if (person) lamp.set(...hometownInScene(person.hometown)!, person.inCall ? 2 : 1);
      else lamp.set(0, 0, 0, 0);
    });
    const key = placed.map((p) => p.id + p.hometown).join();
    if (key === shown) return;
    shown = key;
    forget();
    homes = placed.map((p) => ({ id: p.id, at: new THREE.Vector3(...hometownInScene(p.hometown)!) }));
    if (homes[0]) landLook.uniforms.uFrom.value.copy(homes[0].at);
    homes.forEach(({ at }, i) => {
      const glow = new THREE.Mesh(glowShape, glowLook);
      glow.position.copy(at).setY(at.y + 0.12);
      lights.add(glow);
      const far = at.distanceTo(homes[0].at);
      if (i === 0 || far < 0.1) return;
      const top = at.clone().add(homes[0].at).multiplyScalar(0.5).setY(1 + far * 0.42);
      const path = new THREE.QuadraticBezierCurve3(homes[0].at, top, at);
      lights.add(new THREE.Mesh(new THREE.TubeGeometry(path, 60, 0.055, 6), threadLook(shared.uTime.value + 1 + i * 0.3)));
    });
  }

  // The map fills the part of the screen the page's own panel leaves free.
  let free = { x: 0, y: 0, width: 1, height: 1 };
  const middle = new THREE.Vector3(0, 0, 0.4);
  const base = new THREE.Vector3();
  let ratio = Math.min(devicePixelRatio, 2);
  let slow = 0;
  const resize = () => {
    const { clientWidth: width, clientHeight: height } = box;
    if (!width || !height) return;
    const wide = width >= 1024;
    free = wide ? { x: 0, y: 60, width: width - 440, height: height - 80 } : { x: 0, y: 160, width, height: height * 0.62 - 150 };
    renderer.setPixelRatio(ratio);
    renderer.setSize(width, height, false);
    camera.aspect = free.width / free.height;
    camera.setViewOffset(free.width, free.height, -free.x, -free.y, width, height);
    const tall = 2 * Math.tan(THREE.MathUtils.degToRad(camera.fov / 2));
    const distance = Math.max(28 / tall, 30 / (tall * camera.aspect));
    base.set(0, Math.sin(0.92) * distance, Math.cos(0.92) * distance).add(middle);
    landLook.uniforms.uPixels.value = (free.height * ratio) / tall;
  };
  resize();
  const watcher = new ResizeObserver(resize);
  watcher.observe(box);

  const pointer = { x: 0, y: 0 };
  const move = (event: PointerEvent) => {
    pointer.x = event.clientX / innerWidth - 0.5;
    pointer.y = event.clientY / innerHeight - 0.5;
  };
  addEventListener("pointermove", move);

  const lean = { x: 0, y: 0 };
  const target = new THREE.Vector3();
  const spot = new THREE.Vector3();
  let divedAt = 0;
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
    const { people, diving, hour, spots, festive } = latest.current;
    shared.uTime.value += passed;
    lights.children.forEach((child) => {
      const look = (child as import("three").Mesh).material as import("three").ShaderMaterial;
      if (look !== glowLook) look.uniforms.uTime.value = still ? 2 : look.uniforms.uTime.value + passed;
    });
    light(people);
    const sky = skyAt(hour ?? hourInIndia(new Date()));
    shared.uNight.value = sky.night;
    landLook.uniforms.uLand.value.set(...sky.land);
    landLook.uniforms.uPeak.value.set(...sky.peak);
    landLook.uniforms.uSun.value.set(...sky.sun);
    fireworks.pixels(landLook.uniforms.uPixels.value);
    fireworks.draw(passed, !still && !diving && (festive ?? newYearAt(new Date()) !== null), () => {
      const home = homes[Math.floor(Math.random() * homes.length)]?.at ?? middle; // over someone's town, more or less
      return [home.x + (Math.random() - 0.5) * 9, 4 + Math.random() * 3.5, home.z + (Math.random() - 0.5) * 7];
    });
    landLook.uniforms.uReveal.value = still ? 99 : Math.min(99, landLook.uniforms.uReveal.value + passed * 22);

    lean.x += ((still ? 0 : pointer.x) - lean.x) * Math.min(1, passed * 3);
    lean.y += ((still ? 0 : pointer.y) - lean.y) * Math.min(1, passed * 3);
    camera.position.set(base.x + lean.x * 7, base.y - lean.y * 4, base.z);
    target.copy(middle);
    if (diving && homes[0]) {
      divedAt ||= now;
      const down = ease(Math.min(1, (now - divedAt) / 1000 / DIVE_SECONDS));
      shared.uDown.value = down;
      target.lerp(homes[0].at, Math.min(1, down * 1.6));
      camera.position.lerp(spot.copy(homes[0].at).add({ x: 0, y: 2.2, z: 3.4 }), down);
    } else divedAt = shared.uDown.value = 0;
    camera.lookAt(target);
    lights.children.forEach((child) => {
      if ((child as import("three").Mesh).geometry === glowShape) child.quaternion.copy(camera.quaternion);
    });
    renderer.render(scene, camera);

    if (diving) return; // the call has taken over the faces
    const { clientWidth: width, clientHeight: height } = box;
    const towns = homes.map(({ at }) => {
      spot.copy(at).project(camera);
      return { x: ((spot.x + 1) / 2) * width, y: ((1 - spot.y) / 2) * height };
    });
    const faces = towns.map(({ x, y }, i) => ({ x: x + i * 0.01, y: y - 58, r: 33 }));
    settle(faces, free.x + free.width, height, 4);
    homes.forEach(({ id }, i) => {
      const element = box.querySelector<HTMLElement>(`[data-id="${CSS.escape(id)}"]`);
      if (!element) return;
      const [face, town] = [faces[i], towns[i]];
      element.style.transform = `translate(${face.x}px, ${face.y}px)`;
      element.style.setProperty("--reach", `${Math.hypot(town.x - face.x, town.y - face.y)}px`);
      element.style.setProperty("--turn", `${Math.atan2(face.x - town.x, town.y - face.y)}rad`);
      element.dataset.ready = "true";
      if (spots) spots.current[id] = { x: face.x, y: face.y };
    });
  };
  frame = requestAnimationFrame(draw);

  return () => {
    cancelAnimationFrame(frame);
    watcher.disconnect();
    removeEventListener("pointermove", move);
    forget();
    fireworks.close();
    [land, glowShape, landLook, glowLook].forEach((used) => used.dispose());
    renderer.dispose();
  };
}
