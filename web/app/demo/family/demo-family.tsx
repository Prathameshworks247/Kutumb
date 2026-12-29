"use client";

import { useEffect, useRef, useState } from "react";
import { HometownSelect } from "@/app/india-map";
import { HowItWorks } from "@/app/how-it-works";
import { IndiaWorld, type Spots } from "@/app/india-world";
import { KeepsakeDialog } from "@/app/keepsake";
import type { Keepsake } from "@/lib/keepsake";
import { hourInIndia } from "@/lib/sky";
import { NewYear } from "@/app/new-year";
import { newYearAt } from "@/lib/new-year";
import { Demo } from "../demo";
import { allowSound } from "../voice";
import { VOICES } from "../voices";

const RELATIVES = [
  { id: "aai", name: "Aai", hometown: "Pune", isMe: false, inCall: true },
  { id: "thatha", name: "Thatha", hometown: "Madurai", isMe: false, inCall: true },
  { id: "meera", name: "Meera", hometown: "Kolkata", isMe: false, inCall: false },
];

/** The family page and call with a made-up family. No account, microphone or server. */
export function DemoFamily() {
  const [hometown, setHometown] = useState<string | null>("Delhi");
  const [hour, setHour] = useState<number>(); // the real time until someone moves the slider
  const [festive, setFestive] = useState<boolean>(); // the real date until someone ticks the box
  const [origins, setOrigins] = useState<Spots | null>(null); // set while in the call
  const [dived, setDived] = useState(false);
  const [keepsake, setKeepsake] = useState<Keepsake | null>(null);
  const spots = useRef<Spots>({});

  useEffect(() => {
    if (!origins) return;
    const timer = setTimeout(() => setDived(true), 2600);
    return () => clearTimeout(timer);
  }, [origins]);

  return (
    <>
      {!origins && (
        <div>
          <h2 className="world-title">Demo family</h2>
          <NewYear always={festive} />
          <p className="world-text">Aai and Thatha are on a call now.</p>
        </div>
      )}
      {!(origins && dived) && (
        <IndiaWorld
          people={[{ id: "rohan", name: "Rohan", hometown, isMe: true, inCall: false }, ...RELATIVES].map((p) => ({ ...p, portrait: VOICES[p.id] }))}
          diving={origins !== null} spots={spots} hour={hour} festive={festive}
        />
      )}
      {origins ? (
        <Demo
          origins={origins}
          onLeave={(made) => {
            setOrigins(null);
            setDived(false);
            if (made.said.length > 0) setKeepsake(made);
          }}
        />
      ) : (
        <div className="card flex flex-col gap-4">
          <button onClick={() => { allowSound(); setOrigins({ ...spots.current }); }} className="button">Join the demo call</button>
          <p className="text-base text-muted">
            Turn your sound on. Everyone hears the call only in the language of the bubble they are in. Listen as each person to hear what they hear. This family and their voices are made by computer.
          </p>
          <HowItWorks className="link self-start text-base" />
          <HometownSelect value={hometown} onChange={setHometown} />
          <label className="flex flex-col gap-2">
            Time in India
            <input
              type="range" min="0" max="24" step="0.25" value={hour ?? 12} className="accent-ink"
              ref={(slider) => { if (slider && hour === undefined) slider.value = String(hourInIndia(new Date())); }}
              onChange={(event) => setHour(Number(event.target.value))}
            />
          </label>
          <label className="flex items-center gap-3">
            <input
              type="checkbox" className="size-5 shrink-0 accent-ink"
              ref={(box) => { if (box && festive === undefined) box.checked = newYearAt(new Date()) !== null; }}
              onChange={(event) => setFestive(event.target.checked)}
            />
            New Year sky
          </label>
        </div>
      )}
      {keepsake && <KeepsakeDialog keepsake={keepsake} onClose={() => setKeepsake(null)} />}
    </>
  );
}
