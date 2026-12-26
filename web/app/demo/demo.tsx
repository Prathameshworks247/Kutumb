"use client";

import { useRouter } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { CallScreen, type Line } from "@/app/call-screen";
import { isLanguage } from "@/lib/languages";
import CAPTIONS from "./captions.json"; // made with the translation calls use, then corrected by hand in Marathi

const TURN_MS = 5000;
const FAMILY = [
  { identity: "rohan", name: "Rohan", bubble: "en-IN" as string | undefined },
  { identity: "aai", name: "आई", bubble: "mr-IN" },
  { identity: "thatha", name: "தாத்தா", bubble: "ta-IN" },
  { identity: "meera", name: "Meera", bubble: undefined },
];

/** The call screen with a made-up family. No account, microphone or server. */
export function Demo() {
  const router = useRouter();
  const [family, setFamily] = useState(FAMILY);
  const [muted, setMuted] = useState(false);
  const [talking, setTalking] = useState<{ identity: string; translating: boolean } | null>(null);
  const [lines, setLines] = useState<Line[]>([]);
  const latest = useRef({ family, muted });
  useEffect(() => { latest.current = { family, muted }; });

  useEffect(() => {
    let turn = 0;
    const later: ReturnType<typeof setTimeout>[] = [];
    const speak = () => {
      const { family, muted } = latest.current;
      const able = family.filter((p) => p.bubble && !(muted && p.identity === "rohan"));
      if (able.length === 0) return;
      const { identity, name, bubble } = able[++turn % able.length];
      const said = CAPTIONS[turn % CAPTIONS.length] as Record<string, string>;
      setTalking({ identity, translating: false });
      later.push(setTimeout(() => {
        // Whoever is listening now decides the language, so a move shows in the next sentence.
        const mine = latest.current.family[0].bubble;
        const lang = isLanguage(mine) ? mine : bubble!;
        setTalking({ identity, translating: true });
        setLines((old) => [...old, { id: String(turn), speaker: name, lang, text: said[lang] }]);
      }, 1300), setTimeout(() => setTalking(null), TURN_MS - 700));
    };
    later.push(setTimeout(speak, 800));
    const timer = setInterval(speak, TURN_MS);
    return () => {
      clearInterval(timer);
      later.forEach(clearTimeout);
    };
  }, []);

  return (
    <CallScreen
      title="Demo family, no sound"
      people={family.map((p) => ({
        ...p,
        isMe: p.identity === "rohan",
        isHost: p.identity === "rohan",
        isSpeaking: talking?.identity === p.identity && !talking.translating,
        isTranslating: talking?.identity === p.identity && talking.translating,
        isMuted: muted && p.identity === "rohan",
      }))}
      lines={lines}
      onMove={async (identity, bubble) => {
        setFamily((old) => old.map((p) => (p.identity === identity ? { ...p, bubble } : p)));
        return true;
      }}
      onMute={() => setMuted(!muted)}
      onLeave={() => router.push("/")}
    />
  );
}
