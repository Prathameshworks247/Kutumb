"use client";

import { useRouter } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { CallScreen, type Line } from "@/app/call-screen";
import { HowItWorks } from "@/app/how-it-works";
import { isLanguage, type Language, LANGUAGES } from "@/lib/languages";
import type { Spots } from "@/app/india-world";
import { type Keepsake, meet, newKeepsake, weave } from "@/lib/keepsake";
import { VOICES } from "./voices";
import { allowSound, openVoice } from "./voice";
import CAPTIONS from "./captions.json"; // written by hand; public/demo-voices has each line in each language, in the speaker's cloned voice

const TRANSLATES_MS = 2000; // about what a real call takes
const LATECOMER = CAPTIONS.findIndex((line) => line.by === "meera");
const FAMILY = [
  { identity: "rohan", name: "Rohan", bubble: "en-IN" as string | undefined },
  { identity: "aai", name: "Aai", bubble: "mr-IN" },
  { identity: "thatha", name: "Thatha", bubble: "ta-IN" },
  { identity: "meera", name: "Meera", bubble: undefined },
];

/** The call screen with a made-up family. Their voices are recorded. No account, microphone or server. */
export function Demo({ origins, onLeave }: { origins?: Spots; onLeave?: (keepsake: Keepsake) => void }) {
  const router = useRouter();
  const [keepsake] = useState(() => newKeepsake("Demo family"));
  const [family, setFamily] = useState(FAMILY);
  const [muted, setMuted] = useState(false);
  const [ears, setEars] = useState("rohan"); // whose place you are in
  const [heard, setHeard] = useState<Partial<Record<Language, string>>>({});
  const [talking, setTalking] = useState<{ identity: string; translating: boolean } | null>(null);
  const [lines, setLines] = useState<Line[]>([]);
  const [note, setNote] = useState<{ doing: string; how: string } | null>(null);
  const latest = useRef({ family, muted, ears });
  useEffect(() => { latest.current = { family, muted, ears }; });
  const voice = useRef<ReturnType<typeof openVoice>>(null);

  useEffect(() => {
    const sound = (voice.current = openVoice());
    let gone = false;
    const wait = (ms: number) => new Promise((done) => setTimeout(done, ms));
    const bubbleOf = (identity: string) => latest.current.family.find((p) => p.identity === identity)!.bubble;
    const me = () => bubbleOf(latest.current.ears) as Language; // only people in a bubble can be chosen
    CAPTIONS.forEach(({ by }, n) => {
      sound.load(`${n}-${me()}`);
      if (bubbleOf(by)) sound.load(`${n}-${bubbleOf(by)}`);
    });

    async function talk() {
      let next = 0;
      let greeted = false;
      await wait(1500);
      while (!gone) {
        // Whoever was waiting speaks up as soon as they are placed.
        const arrived: boolean = !greeted && bubbleOf(CAPTIONS[LATECOMER].by) !== undefined;
        const turn = arrived ? LATECOMER : next++ % CAPTIONS.length;
        greeted ||= arrived;
        const line = CAPTIONS[turn];
        const from = bubbleOf(line.by);
        if (!isLanguage(from) || (latest.current.muted && line.by === latest.current.ears)) continue;

        const name = latest.current.family.find((p) => p.identity === line.by)!.name;
        const say = async (lang: Language) => {
          const clip = await sound.load(`${turn}-${lang}`);
          if (gone) return;
          // You hear only the language of the bubble you are in.
          const mine = lang === me();
          if (mine) {
            setNote(null);
            setLines((old) => [...old, {
              id: String(old.length), lang, text: line[lang],
              speaker: line.by === latest.current.ears ? "You" : `You hear ${name} in ${LANGUAGES[lang].name}`,
            }]);
          }
          const lasts = sound.play(clip, mine);
          await wait(mine ? lasts : Math.min(lasts, 2500)); // nobody needs to sit through silence
        };
        setTalking({ identity: line.by, translating: false });
        setHeard({ [from]: line[from] });
        setNote({ doing: `${name} is speaking ${LANGUAGES[from].name}`, how: "Sarvam writes down the words" });
        await say(from);
        if (gone) return;

        // Whoever is listening now decides the languages, so a move shows in the next sentence.
        const { family } = latest.current;
        meet(keepsake, family.map((p) => ({ ...p })));
        weave(keepsake, line.by, family.filter((p) => p.bubble).map((p) => p.identity), line[from].length);
        const others = [...new Set(family.map((p) => p.bubble))].filter(isLanguage).filter((lang) => lang !== from);
        if (others.length > 0) {
          setTalking({ identity: line.by, translating: true });
          setNote({ doing: `Translating into ${new Intl.ListFormat("en-GB").format(others.map((lang) => LANGUAGES[lang].name))}`, how: `Sarvam will say it in ${name}'s own voice` });
          sound.load(`${turn}-${me()}`);
          await wait(TRANSLATES_MS);
          if (gone) return;
          // Everyone gets it at once, each in their own language.
          setHeard(Object.fromEntries([from, ...others].map((lang) => [lang, line[lang]])));
          if (me() === from) {
            setNote({ doing: "The other bubbles hear it now", how: `Each in its own language, in ${name}'s voice` });
            await wait(3000);
          } else await say(me());
          if (gone) return;
        }
        setTalking(null);
        await wait(900);
        setHeard({});
      }
    }
    void talk();
    // Someone who opened this page directly hasn't clicked anything yet.
    addEventListener("click", allowSound);
    return () => {
      gone = true;
      removeEventListener("click", allowSound);
      sound.close();
    };
  }, [keepsake]);

  return (
    <CallScreen
      title="Demo call"
      people={family.map((p) => ({
        ...p,
        portrait: VOICES[p.identity],
        isMe: p.identity === ears,
        isHost: p.identity === ears,
        isSpeaking: talking?.identity === p.identity && !talking.translating,
        isTranslating: talking?.identity === p.identity && talking.translating,
        isMuted: muted && p.identity === ears,
      }))}
      lines={lines}
      origins={origins}
      heard={heard}
      note={note}
      loudness={(identity) => (identity === talking?.identity ? voice.current?.loudness() ?? 0 : 0)}
      onMove={async (identity, bubble) => {
        setFamily((old) => old.map((p) => (p.identity === identity ? { ...p, bubble } : p)));
        return true;
      }}
      onMute={() => setMuted(!muted)}
      onLeave={() => (onLeave ? onLeave({ ...keepsake, ended: Date.now() }) : router.push("/demo/family"))}
    >
      <div className="flex flex-wrap items-center justify-between gap-x-3 gap-y-1.5 text-base sm:justify-center">
        <span id="listen-as">Listen as</span>
        <div role="group" aria-labelledby="listen-as" className="flex justify-center gap-1.5 max-sm:order-1 max-sm:w-full">
          {family.map(({ identity, name, bubble }) => (
            <button
              key={identity} aria-pressed={identity === ears} disabled={!bubble}
              onClick={() => { setEars(identity); setMuted(false); }}
              className="min-h-11 rounded-full border border-ink/20 bg-white px-3.5 transition-colors hover:border-peacock disabled:opacity-45 aria-pressed:border-ink aria-pressed:bg-ink aria-pressed:text-white"
            >
              {name}
            </button>
          ))}
        </div>
        <HowItWorks />
      </div>
    </CallScreen>
  );
}
