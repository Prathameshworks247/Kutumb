"use client";

import { type CSSProperties, type PointerEvent, useEffect, useRef, useState } from "react";
import { isLanguage, type Language, LANGUAGES } from "@/lib/languages";
import { firstLetter } from "@/lib/name";
import { bubbleAt, layoutStage, TINY } from "@/lib/stage-layout";
import type { Spots } from "./india-world";
import { Pearls } from "./pearls";
import { Ribbons } from "./ribbons";
import { VoicePortrait } from "./voice-portrait";

export type Person = {
  identity: string;
  name: string;
  /** The shape of their voice, if they have one. */
  portrait?: string | null;
  bubble: string | undefined;
  isMe: boolean;
  isHost: boolean;
  isSpeaking: boolean;
  isMuted: boolean;
  isTranslating: boolean;
};

type Props = {
  people: Person[];
  /** Only the host gets this. Resolves to false if it didn't work. */
  onMove?: (identity: string, bubble: Language) => Promise<boolean>;
  /** How loud someone is right now, 0 to 1. */
  loudness: (identity: string) => number;
  /** Where people's lamps were on the map, in the window. They lift off from there. */
  origins?: Spots;
  /** What each bubble is hearing, in its own language. */
  heard?: Partial<Record<Language, string>>;
};

const LIFT_OFF_MS = 750;

const ALL = Object.keys(LANGUAGES) as Language[];

/** Everyone in their language bubble. The host drags people between bubbles, or taps someone to choose. */
export function Stage({ people, onMove, loudness, origins = {}, heard = {} }: Props) {
  const box = useRef<HTMLDivElement>(null);
  const picker = useRef<HTMLDialogElement>(null);
  const press = useRef<{ x: number; y: number } | null>(null);
  const [size, setSize] = useState({ width: 0, height: 0, left: 0, top: 0 });
  const [arrival, setArrival] = useState<"held" | "landing" | "done">(Object.keys(origins).length > 0 ? "held" : "done");
  const [drag, setDrag] = useState<{ identity: string; x: number; y: number } | null>(null);
  const [picking, setPicking] = useState<string>();
  // Shown right away while the server moves them, so a drop never springs back.
  const [moved, setMoved] = useState<{ identity: string; from: string | undefined; to: Language } | null>(null);

  useEffect(() => {
    const observer = new ResizeObserver(([entry]) => {
      const { left, top } = entry.target.getBoundingClientRect();
      setSize({ width: entry.contentRect.width, height: entry.contentRect.height, left, top });
    });
    observer.observe(box.current!);
    return () => observer.disconnect();
  }, []);

  useEffect(() => {
    if (arrival === "done") return;
    const timer = setTimeout(() => setArrival(arrival === "held" ? "landing" : "done"), arrival === "held" ? LIFT_OFF_MS : 1500);
    return () => clearTimeout(timer);
  }, [arrival]);

  const languageOf = (person: Person): Language | undefined => {
    const bubble = moved?.identity === person.identity && moved.from === person.bubble ? moved.to : person.bubble;
    return isLanguage(bubble) ? bubble : undefined;
  };
  const groups = ALL.map((language) => ({ language, people: people.filter((p) => languageOf(p) === language).map((p) => p.identity) }));
  const open = groups.filter((g) => g.people.length > 0);
  const waiting = people.filter((p) => !languageOf(p)).map((p) => p.identity);
  const closed = onMove ? groups.filter((g) => g.people.length === 0).map((g) => g.language) : [];
  const settled = layoutStage({ width: size.width, height: size.height, open, waiting, closed });
  const places = arrival === "held" ? liftOff(settled, open, origins, size) : settled;

  const dragged = people.find((p) => p.identity === drag?.identity);
  const over = drag ? bubbleAt(places.bubbles, drag.x, drag.y) : undefined;
  const pickingPerson = people.find((p) => p.identity === picking);

  // From whoever is being translated to everyone who hears the translation.
  const ribbons = people.flatMap((speaker) => {
    const from = languageOf(speaker);
    if (!speaker.isTranslating || !from || !size.width) return [];
    return people.flatMap((listener) => {
      const to = languageOf(listener);
      if (!to || to === from) return [];
      return [{ from: places.people[speaker.identity], to: places.people[listener.identity] }];
    });
  });

  async function place(person: Person, to: Language) {
    if (!onMove || languageOf(person) === to) return;
    const move = { identity: person.identity, from: person.bubble, to };
    setMoved(move);
    const worked = await onMove(person.identity, to);
    // LiveKit tells everyone separately, usually by now.
    setTimeout(() => setMoved((now) => (now === move ? null : now)), worked ? 3000 : 0);
  }

  const at = (event: PointerEvent) => {
    const { left, top } = box.current!.getBoundingClientRect();
    return { x: event.clientX - left, y: event.clientY - top };
  };
  const dragging = (person: Person) => onMove && {
    onPointerDown: (event: PointerEvent) => {
      if (event.button !== 0) return;
      event.currentTarget.setPointerCapture(event.pointerId);
      press.current = at(event);
    },
    onPointerMove: (event: PointerEvent) => {
      const { x, y } = at(event);
      if (!press.current || (!drag && Math.hypot(x - press.current.x, y - press.current.y) < 6)) return;
      setDrag({ identity: person.identity, x, y });
    },
    onPointerUp: () => {
      press.current = null;
      if (over) void place(person, over);
      // The click that follows a drag must not open the picker.
      if (drag) setTimeout(() => setDrag(null));
    },
    onPointerCancel: () => {
      press.current = null;
      setDrag(null);
    },
    onClick: () => {
      if (drag) return;
      setPicking(person.identity);
      picker.current?.showModal();
    },
  };

  const hint = dragged
    ? over ? `${dragged.name} will hear only ${LANGUAGES[over].name}` : `Drop ${dragged.name} into a language`
    : waiting.length > 0 ? `Drag ${waiting.length === 1 ? people.find((p) => p.identity === waiting[0])!.name : "them"} into a language` : "Drag anyone to change what they hear";

  return (
    <div ref={box} className="stage relative min-h-0 flex-1 select-none" data-dragging={Boolean(drag)} data-arrival={arrival}>
      <Pearls
        loudness={(language) => Math.max(0, ...people.filter((p) => languageOf(p) === language).map((p) => loudness(p.identity)))}
      />
      {/* Sound rings around each open bubble. They travel outwards while someone in it speaks. */}
      <div aria-hidden className="ring-layer"><div className="absolute left-16 top-24">
      {open.map(({ language, people: inside }) => {
        const place = places.bubbles[language];
        return place && (
          <div
            key={language} className="rings"
            data-voice={people.some((p) => inside.includes(p.identity) && (p.isSpeaking || p.isTranslating))}
            style={{ "--x": `${place.x}px`, "--y": `${place.y}px`, "--r": `${place.r}px` } as CSSProperties}
          >
            {[1, 2, 3, 4, 5].map((ring) => <i key={ring} style={{ "--ring": ring } as CSSProperties} />)}
          </div>
        );
      })}
      </div></div>
      <ul aria-label="Languages">
        {ALL.map((language) => {
          const place = places.bubbles[language];
          const isOpen = groups.some((g) => g.language === language && g.people.length > 0);
          const { name, native } = LANGUAGES[language];
          return (
            <li
              key={language}
              aria-hidden={!isOpen}
              data-language={language} data-open={isOpen} data-over={over === language} data-small={isOpen && (place?.r ?? 0) < 100}
              data-voice={people.some((p) => languageOf(p) === language && (p.isSpeaking || p.isTranslating))}
              className="orb"
              style={{
                opacity: place ? 1 : 0,
                "--n": ALL.indexOf(language),
                "--x": `${place?.x ?? size.width / 2}px`,
                "--y": `${place?.y ?? size.height}px`,
                "--r": `${place?.r ?? 0}px`,
              } as CSSProperties}
            >
              <span lang={language} className="orb-name">{native}</span>
              {isOpen && name !== native && <span className="orb-english">{name}</span>}
            </li>
          );
        })}
      </ul>
      <Ribbons lines={ribbons} width={size.width} height={size.height} />
      {waiting.length > 0 && <p className="waiting absolute inset-x-0 top-0 text-center text-base">Waiting</p>}
      <ul aria-label="People">
        {people.map((person) => {
          const language = languageOf(person);
          const isDragged = drag?.identity === person.identity;
          const place = isDragged ? { ...places.people[person.identity], x: drag.x, y: drag.y } : places.people[person.identity];
          if (!place) return null;
          const Tag = onMove ? "button" : "div";
          const status = [
            language ? `in ${LANGUAGES[language].name}` : "waiting",
            person.isHost && "host",
            language && person.isMuted && "muted",
            person.isSpeaking && "speaking",
            person.isTranslating && "being translated",
          ].filter(Boolean).join(", ");
          return (
            <li
              key={person.identity}
              data-person={person.name} data-in={language ?? "waiting"} data-dragged={isDragged}
              data-tiny={!isDragged && arrival !== "held" && language !== undefined && (places.bubbles[language]?.r ?? 0) < TINY}
              data-voice={person.isSpeaking || person.isTranslating}
              className="face"
              style={{
                "--n": language ? ALL.indexOf(language) : 0,
                "--x": `${place.x}px`,
                "--y": `${place.y}px`,
                "--r": `${place.r}px`,
              } as CSSProperties}
            >
              <Tag {...dragging(person)} className="face-disc">
                {person.portrait && (
                  <VoicePortrait of={person.portrait} pixels={240} loudness={() => loudness(person.identity)}>{firstLetter(person.name)}</VoicePortrait>
                )}
                <span aria-hidden className="face-letter" data-behind={Boolean(person.portrait)}>{firstLetter(person.name)}</span>
                <span className="sr-only">{person.name}, {status}{onMove && ". Choose a language"}</span>
                {language && person.isMuted && <MutedIcon />}
              </Tag>
              <span aria-hidden className="face-name">{person.isMe ? "You" : person.name}</span>
            </li>
          );
        })}
      </ul>
      {open.map(({ language }) => {
        const place = places.bubbles[language];
        return place && heard[language] && (
          <p
            key={language + heard[language]} aria-hidden lang={language} className="heard"
            data-mine={people.some((p) => p.isMe && languageOf(p) === language)}
            style={{ left: place.x, top: place.y + place.r * 1.08, width: place.r * 2 }}
          >
            <span>{heard[language]}</span>
          </p>
        );
      })}
      {onMove && (
        <p role="status" className="hint" data-active={Boolean(drag)}>{hint}</p>
      )}
      <dialog
        ref={picker} aria-labelledby="picker-title" className="sheet"
        onClick={(event) => event.target === event.currentTarget && event.currentTarget.close()}
      >
        <h2 id="picker-title">What should {pickingPerson?.name} hear?</h2>
        <div className="mt-5 grid grid-cols-3 gap-2 sm:grid-cols-4">
          {ALL.map((language) => (
            <button
              key={language}
              aria-pressed={pickingPerson && languageOf(pickingPerson) === language}
              className="choice"
              onClick={() => {
                picker.current?.close();
                if (pickingPerson) void place(pickingPerson, language);
              }}
            >
              <span lang={language} className="block text-xl font-medium text-ink">{LANGUAGES[language].native}</span>
              {LANGUAGES[language].name !== LANGUAGES[language].native && LANGUAGES[language].name}
            </button>
          ))}
        </div>
        <button onClick={() => picker.current?.close()} className="link mt-5">Cancel</button>
      </dialog>
    </div>
  );
}

function MutedIcon() {
  return (
    <svg aria-hidden viewBox="0 0 24 24" className="face-muted" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round">
      <path d="M9 9v3a3 3 0 0 0 5 2.2M15 11V6a3 3 0 0 0-5.7-1.3M6 11a6 6 0 0 0 9.5 4.9M12 18v3M4 4l16 16" />
    </svg>
  );
}

type Places = ReturnType<typeof layoutStage>;

/** Everyone still at their hometown, with their bubble no bigger than its lamp. */
function liftOff(places: Places, open: { language: Language; people: string[] }[], origins: Spots, { left, top }: { left: number; top: number }): Places {
  const people = Object.fromEntries(Object.entries(places.people).map(([id, place]) => {
    const from = origins[id];
    return [id, from ? { x: from.x - left, y: from.y - top, r: 23 } : place];
  }));
  const bubbles: Places["bubbles"] = {};
  for (const { language, people: [first] } of open) if (people[first]) bubbles[language] = { ...people[first], r: 14 };
  return { bubbles, people };
}
