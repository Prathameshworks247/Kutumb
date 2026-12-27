/** The page's colours, for canvases and shaders. globals.css has the same ones, and a test keeps them equal. */
export const PALETTE = {
  paper: "#fafcfb",
  ink: "#0e2428",
  peacock: "#00786f", // where a voice is heard
  mint: "#a4e4d6",
  rani: "#e6246f", // where someone speaks
  gold: "#f2b53a", // New Year
};

/** A colour as it is written in a shader. */
export const glsl = (hex: string) => `vec3(${[1, 3, 5].map((i) => (parseInt(hex.slice(i, i + 2), 16) / 255).toFixed(3)).join(", ")})`;
