"use client";

import { type ReactNode, useEffect, useRef, useState } from "react";
import { isLanguage, type Language, LANGUAGES } from "@/lib/languages";
import { subtitles } from "@/lib/subtitles";
import type { Spots } from "./india-world";
import { type Person, Stage } from "./stage";

export type Line = { id: string; speaker: string; lang: string; text: string };

type Props = {
  title: string;
  people: Person[];
  lines: Line[];
  /** Problems to show, already styled. */
  children?: ReactNode;
  onMove?: (identity: string, bubble: Language) => Promise<boolean>;
  onMute: () => void;
  /** How loud someone is right now, 0 to 1. */
  loudness: (identity: string) => number;
  /** Where people were on the map, to start from there. */
  origins?: Spots;
  onLeave: () => void;
  /** What each bubble is hearing, in its own language. */
  heard?: Partial<Record<Language, string>>;
  /** What is happening right now, shown in place of the caption. */
  note?: { doing: string; how: string } | null;
  /** Only the host gets this. */
  onEnd?: () => void;
};

/** The whole call. Its light rises when someone speaks. */
export function CallScreen({ title, people, lines, children, onMove, onMute, onLeave, onEnd, loudness, origins, heard, note }: Props) {
  const me = people.find((p) => p.isMe);
  const mine = isLanguage(me?.bubble) ? me.bubble : undefined;
  const transcript = useRef<HTMLDialogElement>(null);
  const leaving = useRef<HTMLDialogElement>(null);
  const lastLine = useRef<HTMLLIElement>(null);
  const recent = lines.at(-1);

  useEffect(() => {
    lastLine.current?.scrollIntoView({ block: "nearest" });
  }, [lines]);

  return (
    <div className="call" data-arriving={Object.keys(origins ?? {}).length > 0}>
      <div key={mine} aria-hidden className="glow" data-voice={people.some((p) => p.isSpeaking || p.isTranslating)} />
      <header className="relative flex items-baseline justify-between gap-4 px-5 pt-4 sm:px-8 sm:pt-6">
        <h2 className="truncate text-xl sm:text-2xl">{title}</h2>
        <p role="status" className="shrink-0">
          {mine ? <>You hear <strong>{LANGUAGES[mine].name}</strong></> : "You hear everyone's own voice"}
        </p>
      </header>
      {children && <div className="relative mx-auto flex w-full max-w-xl flex-col gap-2 px-5 pt-3">{children}</div>}
      {!mine && !onMove && (
        <p role="status" className="relative px-5 pt-3 text-center text-lg">The host will place you in a language. Until then, listen in.</p>
      )}
      <div className="relative mx-3 mt-3 flex min-h-0 flex-1 sm:mx-8"><Stage people={people} onMove={onMove} loudness={loudness} origins={origins} heard={heard} /></div>
      <div aria-live="polite" className="caption">
        {note ? (
          <p key={note.doing}>
            <span className="mb-1 block font-sans text-base text-muted">{note.how}</span>
            {note.doing}
          </p>
        ) : recent && (
          <p key={recent.id + recent.lang} lang={recent.lang}>
            <span className="mb-1 block font-sans text-base text-muted">{recent.speaker}</span>
            <Subtitles text={recent.text} />
          </p>
        )}
      </div>
      <div className="call-controls relative flex justify-center gap-2 px-4 pb-5 sm:gap-3 sm:pb-7">
        <button onClick={onMute} disabled={!mine} aria-pressed={me?.isMuted} className="control">
          <Microphone off={me?.isMuted} />{me?.isMuted ? "Unmute" : "Mute"}
        </button>
        <button onClick={() => transcript.current?.showModal()} className="control">Transcript</button>
        <button onClick={() => (onEnd ? leaving.current?.showModal() : onLeave())} className="control control-leave">Leave</button>
      </div>

      <dialog
        ref={transcript} aria-labelledby="transcript-title" className="sheet"
        onClick={(event) => event.target === event.currentTarget && event.currentTarget.close()}
      >
        <h2 id="transcript-title">Transcript</h2>
        {lines.length === 0 && <p className="mt-3">Nothing said yet.</p>}
        <ol className="mt-4 flex max-h-[55dvh] flex-col gap-3 overflow-y-auto">
          {lines.map((line, index) => (
            <li key={line.id + line.lang} lang={line.lang} ref={index === lines.length - 1 ? lastLine : null}>
              <strong>{line.speaker}:</strong> {line.text}
            </li>
          ))}
        </ol>
        <button onClick={() => transcript.current?.close()} className="button mt-5">Close</button>
      </dialog>
      <dialog
        ref={leaving} aria-labelledby="leaving-title" className="sheet"
        onClick={(event) => event.target === event.currentTarget && event.currentTarget.close()}
      >
        <h2 id="leaving-title">Leave the call?</h2>
        <p className="mt-2">If you only leave, the others keep talking and someone else becomes host.</p>
        <div className="mt-5 flex flex-wrap gap-3">
          <button onClick={onLeave} className="button-quiet">Just me</button>
          <button onClick={onEnd} className="button-stop">End for everyone</button>
          <button onClick={() => leaving.current?.close()} className="link px-3">Stay</button>
        </div>
      </dialog>
    </div>
  );
}

/** Shows long speech a sentence at a time, at about the pace it is spoken. */
function Subtitles({ text }: { text: string }) {
  const [shown, setShown] = useState(0);
  const parts = subtitles(text);
  const wait = shown < parts.length - 1 ? Math.max(1500, parts[shown].length * 70) : 0;
  useEffect(() => {
    if (!wait) return;
    const timer = setTimeout(() => setShown(shown + 1), wait);
    return () => clearTimeout(timer);
  }, [shown, wait]);
  return parts[shown];
}

function Microphone({ off }: { off?: boolean }) {
  return (
    <svg aria-hidden viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round">
      <path d="M12 4a3 3 0 0 0-3 3v4a3 3 0 0 0 6 0V7a3 3 0 0 0-3-3ZM6 11a6 6 0 0 0 12 0M12 17v3" />
      {off && <path d="M4 4l16 16" />}
    </svg>
  );
}
