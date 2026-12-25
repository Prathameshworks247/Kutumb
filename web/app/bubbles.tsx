import { type CSSProperties, type DragEvent, type ReactNode, useState } from "react";
import { isLanguage, type Language, LANGUAGES, languageColor } from "@/lib/languages";

type Person = {
  identity: string;
  name: string;
  bubble: string | undefined;
  isMe: boolean;
  isHost: boolean;
  isSpeaking: boolean;
  isMuted: boolean;
  isTranslating: boolean;
};

type Props = {
  people: Person[];
  /** Only the host gets this. */
  onMove?: (identity: string, bubble: string) => void;
};

export function Bubbles({ people, onMove }: Props) {
  // Dropped on "New language", so we still need to ask which one.
  const [placing, setPlacing] = useState<string>();
  const waiting = people.filter((p) => !isLanguage(p.bubble));
  const languages = Object.entries(LANGUAGES);
  const open = languages.filter(([code]) => people.some((p) => p.bubble === code));
  const unopened = languages.filter(([code]) => !people.some((p) => p.bubble === code));
  const placingPerson = people.find((p) => p.identity === placing);

  const show = (person: Person) => <PersonCard key={person.identity} person={person} onMove={onMove} />;

  return (
    <div className="grid gap-3 sm:grid-cols-2">
      {waiting.some((p) => p.isMe) && !onMove && (
        <p role="status" className="notice sm:col-span-2">
          Waiting for the host to place you. You can listen until then.
        </p>
      )}
      {waiting.length > 0 && (
        <Group title="Waiting">{waiting.map(show)}</Group>
      )}
      {open.map(([code, { name, native }]) => (
        <Group
          key={code}
          title={name === native ? name : `${native} (${name})`}
          heading={<><span lang={code}>{native}</span>{name !== native && <span className="ml-3 text-lg font-medium">{name}</span>}</>}
          color={languageColor(code as Language)}
          onDrop={onMove && ((identity) => {
            if (people.some((p) => p.identity === identity && p.bubble !== code)) onMove(identity, code);
          })}
        >
          {people.filter((p) => p.bubble === code).map(show)}
        </Group>
      ))}
      {onMove && (
        <Group title="+ New language" empty onDrop={setPlacing}>
          <li>
            {placingPerson ? (
              <label className="flex flex-col gap-1">
                Which language for {placingPerson.name}?
                <select
                  autoFocus
                  value=""
                  className="field"
                  onChange={(event) => {
                    onMove(placingPerson.identity, event.target.value);
                    setPlacing(undefined);
                  }}
                >
                  <option value="" disabled>Choose…</option>
                  {unopened.map(([code, { name }]) => <option key={code} value={code}>{name}</option>)}
                </select>
              </label>
            ) : (
              "Drag someone here, or use the menu under their name."
            )}
          </li>
        </Group>
      )}
    </div>
  );
}

function Group({ title, heading = title, color, empty = false, onDrop, children }: {
  title: string;
  heading?: ReactNode;
  color?: CSSProperties;
  empty?: boolean;
  onDrop?: (identity: string) => void;
  children: ReactNode;
}) {
  const [over, setOver] = useState(false);
  const drop = onDrop && {
    onDragOver: (event: DragEvent) => {
      event.preventDefault(); // allows dropping
      setOver(true);
    },
    onDragLeave: () => setOver(false),
    onDrop: (event: DragEvent) => {
      event.preventDefault();
      setOver(false);
      onDrop(event.dataTransfer.getData("text/plain"));
    },
  };
  return (
    <section
      aria-label={title} {...drop} style={color}
      className={`${empty ? "border-2 border-dashed border-ink/50" : "bubble"} rounded-[2.5rem] p-6 outline-ink ${over ? "outline-4" : ""}`}
    >
      <h3 className="mb-5 text-3xl font-bold leading-tight">{heading}</h3>
      <ul className="flex flex-wrap gap-5">{children}</ul>
    </section>
  );
}

function PersonCard({ person, onMove }: { person: Person; onMove: Props["onMove"] }) {
  const placed = isLanguage(person.bubble);
  const notes = [
    person.isHost && "Host",
    placed && person.isMuted && "Muted",
    person.isSpeaking && "Speaking",
    person.isTranslating && "Translating…",
  ].filter(Boolean);
  return (
    <li
      draggable={Boolean(onMove)}
      onDragStart={(event) => event.dataTransfer.setData("text/plain", person.identity)}
      className={`flex w-28 flex-col items-center gap-1 text-center ${onMove ? "cursor-grab" : ""}`}
    >
      <span
        aria-hidden data-speaking={person.isSpeaking}
        className="avatar mb-2 grid size-20 place-items-center rounded-full text-4xl font-bold text-white"
      >
        {firstLetter(person.name)}
      </span>
      <span className="max-w-full wrap-break-word leading-tight">
        <strong>{person.name}</strong>
        {person.isMe && " (you)"}
      </span>
      <span className="min-h-9 text-sm leading-tight">{notes.join(", ")}</span>
      {onMove && (
        <select
          aria-label={`Language for ${person.name}`}
          value={placed ? person.bubble : ""}
          onChange={(event) => onMove(person.identity, event.target.value)}
          className="w-full rounded-full border-2 border-ink/50 bg-white px-2 py-1.5 text-sm"
        >
          {!placed && <option value="" disabled>Place in…</option>}
          {Object.entries(LANGUAGES).map(([code, { name }]) => <option key={code} value={code}>{name}</option>)}
        </select>
      )}
    </li>
  );
}

/** The first letter with its vowel sign, so मीरा gives मी and not म. */
function firstLetter(name: string) {
  return [...new Intl.Segmenter().segment(name)][0]?.segment.toUpperCase();
}
