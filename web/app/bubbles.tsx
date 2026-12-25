import { type DragEvent, type ReactNode, useState } from "react";
import { isLanguage, LANGUAGES } from "@/lib/languages";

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
    <div className="flex flex-col gap-3">
      {waiting.some((p) => p.isMe) && !onMove && (
        <p role="status" className="rounded bg-sky-100 p-3 text-sky-950">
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
          onDrop={onMove && ((identity) => {
            if (people.some((p) => p.identity === identity && p.bubble !== code)) onMove(identity, code);
          })}
        >
          {people.filter((p) => p.bubble === code).map(show)}
        </Group>
      ))}
      {onMove && (
        <Group title="+ New language" onDrop={setPlacing}>
          <li className="text-sm">
            {placingPerson ? (
              <label className="flex flex-col gap-1">
                Which language for {placingPerson.name}?
                <select
                  autoFocus
                  value=""
                  className="rounded border p-3"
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
              "Drag someone here, or use the menu next to their name."
            )}
          </li>
        </Group>
      )}
    </div>
  );
}

function Group({ title, onDrop, children }: {
  title: string;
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
    <section aria-label={title} {...drop} className={`rounded-xl border-2 p-3 ${over ? "border-sky-600 bg-sky-50" : ""}`}>
      <h2 className="mb-2 font-semibold">{title}</h2>
      <ul className="flex flex-col gap-2">{children}</ul>
    </section>
  );
}

function PersonCard({ person, onMove }: { person: Person; onMove: Props["onMove"] }) {
  const placed = isLanguage(person.bubble);
  const notes = [
    person.isHost && "host",
    placed && person.isMuted && "muted",
    person.isSpeaking && "speaking",
    person.isTranslating && "translating…",
  ].filter(Boolean);
  return (
    <li
      draggable={Boolean(onMove)}
      onDragStart={(event) => event.dataTransfer.setData("text/plain", person.identity)}
      className={`flex items-center justify-between gap-3 rounded border-2 p-3 ${person.isSpeaking ? "border-green-600" : ""} ${onMove ? "cursor-grab" : ""}`}
    >
      <span>
        <strong>{person.name}</strong>
        {person.isMe && " (you)"}
        {notes.length > 0 && ` · ${notes.join(" · ")}`}
      </span>
      {onMove && (
        <select
          aria-label={`Language for ${person.name}`}
          value={placed ? person.bubble : ""}
          onChange={(event) => onMove(person.identity, event.target.value)}
          className="rounded border p-2"
        >
          {!placed && <option value="" disabled>Place in…</option>}
          {Object.entries(LANGUAGES).map(([code, { name }]) => <option key={code} value={code}>{name}</option>)}
        </select>
      )}
    </li>
  );
}
