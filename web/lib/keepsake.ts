import { isLanguage, type Language, LANGUAGES } from "./languages";
import { firstLetter } from "./name";
import { PALETTE } from "./palette";

/** What a call leaves behind: who spoke to whom, and never what they said. */
export type Keepsake = {
  title: string;
  began: number;
  ended: number;
  people: Record<string, { name: string; language?: Language }>;
  languages: Language[];
  said: { from: string; to: string[]; length: number }[];
};

export const newKeepsake = (title: string): Keepsake => ({ title, began: 0, ended: 0, people: {}, languages: [], said: [] });

/** Remembers who is here and which languages have been used. */
export function meet(keepsake: Keepsake, people: { identity: string; name: string; bubble: string | undefined }[]) {
  keepsake.began ||= Date.now();
  for (const { identity, name, bubble } of people) {
    const language = isLanguage(bubble) ? bubble : keepsake.people[identity]?.language;
    keepsake.people[identity] = { name, language };
    if (language && !keepsake.languages.includes(language)) keepsake.languages.push(language);
  }
}

/** Remembers that someone spoke to everyone else who is here. */
export function weave(keepsake: Keepsake, from: string, here: string[], length: number) {
  if (keepsake.people[from]) keepsake.said.push({ from, to: here.filter((id) => id !== from && keepsake.people[id]), length });
}

const count = (n: number, one: string, many = `${one}s`) => `${n} ${n === 1 ? one : many}`;

export function summary({ began, ended, languages, said }: Keepsake) {
  const minutes = Math.max(1, Math.round((ended - began) / 60_000));
  return [`${count(minutes, "minute")} together`, `${count(said.length, "thing")} said in ${count(languages.length, "language")}`];
}

const [WIDTH, HEIGHT] = [1080, 1350];

/** Draws the call as threads between the people in it, ready to share. */
export async function drawKeepsake(canvas: HTMLCanvasElement, keepsake: Keepsake) {
  canvas.width = WIDTH;
  canvas.height = HEIGHT;
  const context = canvas.getContext("2d")!;
  const style = getComputedStyle(document.documentElement);
  const indic = "anek-devanagari anek-bangla anek-tamil anek-telugu anek-kannada anek-malayalam anek-gujarati anek-gurmukhi anek-odia"
    .split(" ").map((name) => style.getPropertyValue(`--${name}`)).join();
  const display = `${style.getPropertyValue("--hedvig")},${indic},serif`;
  const plain = `${style.getPropertyValue("--hanken")},${indic},sans-serif`;
  const people = Object.entries(keepsake.people).filter(([id, { language }]) => language || keepsake.said.some((s) => s.from === id));
  const words = [keepsake.title, ...people.flatMap(([, p]) => [p.name, p.language ? LANGUAGES[p.language].native : ""])].join(" ");
  // Fonts for other scripts only download when asked for. Without them the system's own are used.
  await Promise.all([`400 90px ${display}`, `500 40px ${plain}`].map((font) => document.fonts.load(font, words).catch(() => [])));

  const night = context.createLinearGradient(0, 0, 0, HEIGHT);
  night.addColorStop(0, "#03171c");
  night.addColorStop(0.7, "#0d4a4f");
  night.addColorStop(1, "#4a2a5e");
  context.fillStyle = night;
  context.fillRect(0, 0, WIDTH, HEIGHT);
  const dawn = context.createRadialGradient(WIDTH / 2, HEIGHT + 260, 60, WIDTH / 2, HEIGHT + 260, 760);
  dawn.addColorStop(0, PALETTE.rani);
  dawn.addColorStop(0.45, "rgb(230 36 111 / 0.45)");
  dawn.addColorStop(1, "rgb(230 36 111 / 0)");
  context.fillStyle = dawn;
  context.fillRect(0, 0, WIDTH, HEIGHT);

  const middle = { x: WIDTH / 2, y: 660 };
  const spots = Object.fromEntries(people.map(([id], i) => {
    const turn = (i / people.length) * Math.PI * 2 - Math.PI / 2 + 0.35;
    return [id, { x: middle.x + Math.cos(turn) * 350, y: middle.y + Math.sin(turn) * 330 }];
  }));
  context.globalCompositeOperation = "lighter"; // where threads cross, they glow
  const said = keepsake.said.slice(-400);
  const strands = Math.max(2, Math.min(14, Math.round(260 / Math.max(1, said.length))));
  said.forEach(({ from, to, length }, n) => {
    for (const listener of to) {
      const [a, b] = [spots[from], spots[listener]];
      if (!a || !b) continue;
      const colour = context.createLinearGradient(a.x, a.y, b.x, b.y);
      colour.addColorStop(0, PALETTE.rani);
      colour.addColorStop(1, "#4fd6bf");
      context.strokeStyle = colour;
      for (let strand = 0; strand < strands; strand++) {
        // Every thing said takes its own path. Longer ones swing wider.
        const swing = Math.sin(n * 2.4 + strand * 0.45) * (90 + Math.min(260, length * 1.6));
        const away = Math.hypot(b.x - a.x, b.y - a.y) || 1;
        const [nx, ny] = [-(b.y - a.y) / away, (b.x - a.x) / away];
        context.globalAlpha = 0.16 + 0.3 * (1 - strand / strands);
        context.lineWidth = strand === 0 ? 2.6 : 1.2;
        context.beginPath();
        context.moveTo(a.x, a.y);
        context.bezierCurveTo(
          a.x + (b.x - a.x) * 0.3 + nx * swing, a.y + (b.y - a.y) * 0.3 + ny * swing,
          a.x + (b.x - a.x) * 0.7 - nx * swing * 0.6, a.y + (b.y - a.y) * 0.7 - ny * swing * 0.6, b.x, b.y,
        );
        context.stroke();
      }
    }
  });
  context.globalCompositeOperation = "source-over";
  context.globalAlpha = 1;

  context.textAlign = "center";
  for (const [id, { name, language }] of people) {
    const { x, y } = spots[id];
    const glow = context.createRadialGradient(x, y, 30, x, y, 130);
    glow.addColorStop(0, "rgb(230 36 111 / 0.6)");
    glow.addColorStop(1, "rgb(230 36 111 / 0)");
    context.fillStyle = glow;
    context.fillRect(x - 130, y - 130, 260, 260);
    context.fillStyle = PALETTE.paper;
    context.beginPath();
    context.arc(x, y, 52, 0, Math.PI * 2);
    context.fill();
    context.fillStyle = PALETTE.ink;
    context.font = `500 46px ${plain}`;
    context.fillText(firstLetter(name) ?? "", x, y + 16);
    context.fillStyle = "white";
    context.font = `500 34px ${plain}`;
    context.fillText(name, x, y + 98, 260);
    if (language) {
      context.fillStyle = PALETTE.mint;
      context.font = `400 28px ${plain}`;
      context.fillText(LANGUAGES[language].native, x, y + 136, 260);
    }
  }
  context.fillStyle = "white";
  context.font = `400 84px ${display}`;
  context.fillText(keepsake.title, WIDTH / 2, 150, 960);
  const [together, things] = summary(keepsake);
  context.font = `400 46px ${display}`;
  context.fillText(together, WIDTH / 2, 1216, 960);
  context.font = `400 32px ${plain}`;
  context.fillText(things, WIDTH / 2, 1264, 960);
  context.fillText(`Kutumb, ${new Date(keepsake.began).toLocaleDateString("en-IN", { day: "numeric", month: "long", year: "numeric" })}`, WIDTH / 2, 1310, 960);
}
