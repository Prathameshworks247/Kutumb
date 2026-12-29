"use client";

import { useRouter } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { CallScreen, type Line } from "@/app/call-screen";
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
  const [talking, setTalking] = useState<{ identity: string; translating: boolean } | null>(null);
  const [lines, setLines] = useState<Line[]>([]);
  const latest = useRef({ family, muted });
  useEffect(() => { latest.current = { family, muted }; });
  const voice = useRef<ReturnType<typeof openVoice>>(null);

  useEffect(() => {
    const sound = (voice.current = openVoice());
    let gone = false;
    const wait = (ms: number) => new Promise((done) => setTimeout(done, ms));
    const bubbleOf = (identity: string) => latest.current.family.find((p) => p.identity === identity)!.bubble;
    const me = () => bubbleOf("rohan")!;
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
        if (!isLanguage(from) || (latest.current.muted && line.by === "rohan")) continue;

        const say = async (lang: Language) => {
          const clip = await sound.load(`${turn}-${lang}`);
          if (gone) return;
          setLines((old) => [...old, {
            id: String(old.length), lang, text: line[lang],
            speaker: `${latest.current.family.find((p) => p.identity === line.by)!.name} in ${LANGUAGES[lang].name}`,
          }]);
          await wait(sound.play(clip));
        };
        setTalking({ identity: line.by, translating: false });
        await say(from);
        if (gone) return;

        // Whoever is listening now decides the language, so a move shows in the next sentence.
        const { family } = latest.current;
        meet(keepsake, family.map((p) => ({ ...p })));
        weave(keepsake, line.by, family.filter((p) => p.bubble).map((p) => p.identity), line[from].length);
        const to = [me(), ...family.map((p) => p.bubble)].find((lang) => isLanguage(lang) && lang !== from);
        if (isLanguage(to)) {
          setTalking({ identity: line.by, translating: true });
          sound.load(`${turn}-${to}`);
          await wait(TRANSLATES_MS);
          if (gone) return;
          await say(to);
          if (gone) return;
        }
        setTalking(null);
        await wait(900);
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
        isMe: p.identity === "rohan",
        isHost: p.identity === "rohan",
        isSpeaking: talking?.identity === p.identity && !talking.translating,
        isTranslating: talking?.identity === p.identity && talking.translating,
        isMuted: muted && p.identity === "rohan",
      }))}
      lines={lines}
      origins={origins}
      loudness={(identity) => (identity === talking?.identity ? voice.current?.loudness() ?? 0 : 0)}
      onMove={async (identity, bubble) => {
        setFamily((old) => old.map((p) => (p.identity === identity ? { ...p, bubble } : p)));
        return true;
      }}
      onMute={() => setMuted(!muted)}
      onLeave={() => (onLeave ? onLeave({ ...keepsake, ended: Date.now() }) : router.push("/demo/family"))}
    />
  );
}
