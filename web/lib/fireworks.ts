import { glsl, PALETTE } from "./palette";

export const BURSTS = 6; // in the air at once
const SPARKS = 520;
const LIFE = 2.6; // seconds from launch to dark
const COLOURS = [PALETTE.gold, PALETTE.rani, "#5fe0c8", "#b48cff", "#fff1c9"];

const VERTEX = `
  attribute vec3 aWay; attribute float aBurst, aSeed;
  uniform vec4 uBursts[${BURSTS}]; uniform vec3 uColours[${BURSTS}]; uniform float uPixels;
  varying vec4 vColour;
  void main() {
    int which = int(aBurst + 0.5);
    vec4 burst = uBursts[which];
    float age = burst.w;
    float climb = clamp(age / 0.55, 0.0, 1.0), open_ = max(0.0, age - 0.55);
    vec3 place = burst.xyz;
    float size = 0.13, bright = 1.0;
    if (open_ <= 0.0) {
      // A few sparks trail behind the rocket on its way up.
      float behind = aSeed * 0.3;
      place.y *= 1.0 - pow(1.0 - max(0.0, climb - behind), 2.0);
      bright = aSeed < 0.12 ? 1.0 - behind * 2.0 : 0.0;
    } else {
      float reach = (1.0 - exp(-open_ * 3.4)) * (3.1 + 0.9 * sin(burst.x * 7.0));
      place += aWay * reach - vec3(0.0, open_ * open_ * 0.42, 0.0);
      bright = pow(max(0.0, 1.0 - open_ / ${(LIFE - 0.55).toFixed(2)}), 1.3);
      bright *= 0.75 + 0.25 * sin(open_ * 30.0 + aSeed * 40.0); // crackle
      size = 0.24 * (0.6 + 0.8 * aSeed);
    }
    vColour = vec4(mix(uColours[which], ${glsl("#fff8ea")}, max(0.0, 0.8 - open_ * 2.5) + step(0.93, aSeed) * 0.5), age < ${LIFE.toFixed(2)} ? bright : 0.0);
    vec4 seen = modelViewMatrix * vec4(place, 1.0);
    gl_Position = projectionMatrix * seen;
    gl_PointSize = uPixels * size / -seen.z;
  }`;
const FRAGMENT = `
  varying vec4 vColour;
  void main() {
    float glow = 1.0 - smoothstep(0.1, 0.5, length(gl_PointCoord - 0.5));
    gl_FragColor = vec4(vColour.rgb, vColour.a * glow);
    if (gl_FragColor.a < 0.02) discard;
  }`;

/** Fireworks for a 3D scene, and the light they throw on what is below. */
export function makeFireworks(THREE: typeof import("three")) {
  const ways: number[] = [];
  const bursts: number[] = [];
  const seeds: number[] = [];
  for (let burst = 0; burst < BURSTS; burst++) {
    for (let spark = 0; spark < SPARKS; spark++) {
      // Evenly over a ball, a little uneven in how far they fly
      const [up, turn] = [1 - (2 * (spark + 0.5)) / SPARKS, spark * 2.39996];
      const flat = Math.sqrt(1 - up * up);
      const far = burst % 2 ? 0.82 + Math.random() * 0.2 : 0.35 + Math.random() * 0.75;
      ways.push(Math.cos(turn) * flat * far, up * far, Math.sin(turn) * flat * far);
      bursts.push(burst);
      seeds.push(Math.random());
    }
  }
  const shape = new THREE.BufferGeometry();
  shape.setAttribute("position", new THREE.Float32BufferAttribute(ways, 3)); // three needs one, whatever its values
  shape.setAttribute("aWay", new THREE.Float32BufferAttribute(ways, 3));
  shape.setAttribute("aBurst", new THREE.Float32BufferAttribute(bursts, 1));
  shape.setAttribute("aSeed", new THREE.Float32BufferAttribute(seeds, 1));
  const flying = Array.from({ length: BURSTS }, () => new THREE.Vector4(0, 0, 0, LIFE));
  const colours = Array.from({ length: BURSTS }, () => new THREE.Vector3());
  const flashes = flying.map(() => new THREE.Vector4());
  const look = new THREE.ShaderMaterial({
    vertexShader: VERTEX, fragmentShader: FRAGMENT, transparent: true, depthWrite: false, depthTest: false,
    uniforms: { uBursts: { value: flying }, uColours: { value: colours }, uPixels: { value: 1 } },
  });
  const points = new THREE.Points(shape, look);
  points.frustumCulled = false; // the sparks aren't where three thinks they are
  points.renderOrder = 1;
  let wait = 0.6;
  let count = 0;

  return {
    points,
    /** For the shader of whatever the fireworks light up. */
    light: { uFlashes: { value: flashes }, uFlashColours: { value: colours } },
    pixels(value: number) { look.uniforms.uPixels.value = value; },
    /** Moves on by `passed` seconds. While `on`, sends up new ones to wherever `spot` says. */
    draw(passed: number, on: boolean, spot: () => [x: number, y: number, z: number]) {
      wait -= passed;
      if (on && wait <= 0) {
        const next = count++ % BURSTS;
        if (flying[next].w >= LIFE) {
          flying[next].set(...spot(), 0);
          const hex = COLOURS[Math.floor(Math.random() * COLOURS.length)];
          colours[next].fromArray([1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16) / 255));
        }
        wait = 0.2 + Math.random() * 0.6;
      }
      flying.forEach((burst, i) => {
        burst.w = Math.min(LIFE, burst.w + passed);
        const open = burst.w - 0.55;
        flashes[i].set(burst.x, burst.y, burst.z, open > 0 ? Math.exp(-open * 2.4) * (1 - burst.w / LIFE) : 0);
      });
      points.visible = flying.some((burst) => burst.w < LIFE);
    },
    close() {
      shape.dispose();
      look.dispose();
    },
  };
}
