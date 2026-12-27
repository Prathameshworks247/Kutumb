import { type CSSProperties } from "react";
import { firstLetter } from "@/lib/name";
import { DOTS, HOMETOWNS, hometownOnMap, MAP } from "@/lib/india";
import { settle } from "@/lib/stage-layout";

export type Relative = { id: string; name: string; hometown: string | null; portrait?: string | null; isMe: boolean; inCall: boolean };

/** Where everyone is from, with a thread from you to each of them. */
export function IndiaMap({ people }: { people: Relative[] }) {
  const placed = people
    .toSorted((a, b) => Number(b.isMe) - Number(a.isMe))
    .flatMap((person) => {
      const home = hometownOnMap(person.hometown);
      return home ? [{ ...person, home }] : [];
    });
  // Faces float above their town and make room for each other. A stem shows which town is whose.
  const faces = placed.map(({ home }, i) => ({ x: home.x + i * 0.01, y: home.y - 48, r: 36 }));
  settle(faces, MAP.width, MAP.height, 4);
  const from = placed[0]?.home;

  return (
    <figure className="map">
      <svg viewBox={`0 -30 ${MAP.width} ${MAP.height + 30}`} role="img" aria-label={describe(placed)}>
        <defs>
          <radialGradient id="reveal"><stop offset="0.75" stopColor="white" /><stop offset="1" stopColor="black" /></radialGradient>
          <mask id="spread" maskUnits="userSpaceOnUse" x="-50" y="-50" width="700" height="750">
            <circle className="map-spread" cx={from?.x ?? 250} cy={from?.y ?? 320} fill="url(#reveal)" />
          </mask>
          <radialGradient id="warmth"><stop stopColor="var(--color-rani)" stopOpacity="0.5" /><stop offset="1" stopColor="var(--color-rani)" stopOpacity="0" /></radialGradient>
        </defs>
        <g mask="url(#spread)">
          {placed.map(({ id, home }) => <circle key={id} cx={home.x} cy={home.y} r="75" fill="url(#warmth)" />)}
          <path d={DOTS} className="map-dots" />
        </g>
        {placed.slice(1).map(({ id, home }, i) => {
          const distance = Math.hypot(home.x - from.x, home.y - from.y);
          if (distance < 1) return null; // the same town
          const path = `M${from.x} ${from.y}Q${(from.x + home.x) / 2} ${(from.y + home.y) / 2 - distance * 0.35} ${home.x} ${home.y}`;
          return (
            <g key={id} style={{ "--n": i } as CSSProperties}>
              <linearGradient id={`thread-${id}`} gradientUnits="userSpaceOnUse" x1={from.x} y1={from.y} x2={home.x} y2={home.y}>
                <stop offset="0.1" stopColor="var(--color-rani)" /><stop offset="0.9" stopColor="var(--color-peacock)" />
              </linearGradient>
              <path d={path} pathLength="1" className="map-thread" stroke={`url(#thread-${id})`} />
              <path d={path} pathLength="1" className="map-spark" />
            </g>
          );
        })}
        {placed.map(({ id, name, home, isMe, inCall }, i) => {
          const { x, y } = faces[i];
          return (
            <g key={id} className="map-person" data-hometown-of={name} data-live={inCall} style={{ "--n": i } as CSSProperties}>
              <line x1={x} y1={y} x2={home.x} y2={home.y} className="map-stem" />
              <circle cx={home.x} cy={home.y} r="5" className="map-town" />
              <circle cx={x} cy={y - 8} r="23" className="map-ring" />
              <circle cx={x} cy={y - 8} r="23" className="map-face" />
              <text x={x} y={y - 1} className="map-letter">{firstLetter(name)}</text>
              <text x={x} y={y + 33} className="map-name">{isMe ? "You" : name}</text>
            </g>
          );
        })}
      </svg>
    </figure>
  );
}

export function describe(placed: Relative[]) {
  if (placed.length === 0) return "Map of India. Nobody has added a hometown yet.";
  return `Map of India. ${placed.map((p) => `${p.isMe ? "You are" : `${p.name} is`} from ${p.hometown}`).join(". ")}.`;
}

/** Lets you say where you are from. */
export function HometownSelect({ value, onChange }: { value: string | null; onChange: (town: string | null) => void }) {
  return (
    <label className="flex flex-col gap-2">
      Where are you from?
      <select value={value ?? ""} onChange={(event) => onChange(event.target.value || null)} className="field">
        <option value="">Not on the map</option>
        {Object.entries(HOMETOWNS).map(([state, towns]) => (
          <optgroup key={state} label={state}>
            {Object.keys(towns).sort().map((town) => <option key={town}>{town}</option>)}
          </optgroup>
        ))}
      </select>
    </label>
  );
}
