"use client";

import { type CSSProperties, type ReactNode, useEffect, useRef, useState } from "react";
import { isLanguage, type Language, LANGUAGES, languageHue } from "@/lib/languages";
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
  onLeave: () => void;
  /** Only the host gets this. */
  onEnd?: () => void;
};

/** The whole call. The screen takes the colour and script of the language you hear. */
export function CallScreen({ title, people, lines, children, onMove, onMute, onLeave, onEnd }: Props) {
  const me = people.find((p) => p.isMe);
  const mine = isLanguage(me?.bubble) ? me.bubble : undefined;
  const transcript = useRef<HTMLDialogElement>(null);
  const leaving = useRef<HTMLDialogElement>(null);
  const lastLine = useRef<HTMLLIElement>(null);
  const recent = lines.at(-1);

  // The world you came from stays underneath while the new one floods over it.
  const [worlds, setWorlds] = useState([{ key: 0, language: mine }]);
  const world = worlds.at(-1)!;
  if (world.language !== mine) setWorlds([world, { key: world.key + 1, language: mine }]);

  useEffect(() => {
    lastLine.current?.scrollIntoView({ block: "nearest" });
  }, [lines]);

  return (
    <div className="call">
      {worlds.map(({ key, language }) => (
        <div
          key={key} aria-hidden className="world" data-first={key === 0}
          style={{ "--hue": language ? languageHue(language) : 285 } as CSSProperties}
        >
          {language && (
            <span lang={language} className="world-name" style={{ "--letters": [...new Intl.Segmenter().segment(LANGUAGES[language].native)].length } as CSSProperties}>
              {LANGUAGES[language].native}
            </span>
          )}
        </div>
      ))}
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
      <div className="relative mx-3 mt-3 flex min-h-0 flex-1 sm:mx-8"><Stage people={people} onMove={onMove} /></div>
      <div aria-live="polite" className="caption">
        {recent && (
          <p key={recent.id + recent.lang} lang={recent.lang}>
            <span className="block text-base font-semibold opacity-80">{recent.speaker}</span>
            {recent.text}
          </p>
        )}
      </div>
      <div className="relative flex justify-center gap-2 px-4 pb-5 sm:gap-3 sm:pb-7">
        <button onClick={onMute} disabled={!mine} aria-pressed={me?.isMuted} className="control">
          {me?.isMuted ? "Unmute" : "Mute"}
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
