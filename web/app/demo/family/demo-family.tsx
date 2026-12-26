"use client";

import { useEffect, useRef, useState } from "react";
import { HometownSelect } from "@/app/india-map";
import { IndiaWorld, type Spots } from "@/app/india-world";
import { KeepsakeDialog } from "@/app/keepsake";
import type { Keepsake } from "@/lib/keepsake";
import { hourInIndia } from "@/lib/sky";
import { Demo } from "../demo";

const RELATIVES = [
  { id: "aai", name: "आई", hometown: "Pune", isMe: false, inCall: true },
  { id: "thatha", name: "தாத்தா", hometown: "Madurai", isMe: false, inCall: true },
  { id: "meera", name: "Meera", hometown: "Kolkata", isMe: false, inCall: false },
];

/** The family page and call with a made-up family. No account, microphone or server. */
export function DemoFamily() {
  const [hometown, setHometown] = useState<string | null>("Delhi");
  const [hour, setHour] = useState<number>(); // the real time until someone moves the slider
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
          <p className="world-text">आई and தாத்தா are on a call now.</p>
        </div>
      )}
      {!(origins && dived) && (
        <IndiaWorld
          people={[{ id: "rohan", name: "Rohan", hometown, isMe: true, inCall: false }, ...RELATIVES]}
          diving={origins !== null} spots={spots} hour={hour}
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
          <button onClick={() => setOrigins({ ...spots.current })} className="button">Join the demo call</button>
          <HometownSelect value={hometown} onChange={setHometown} />
          <label className="flex flex-col gap-2">
            Time in India
            <input
              type="range" min="0" max="24" step="0.25" value={hour ?? 12} className="accent-ink"
              ref={(slider) => { if (slider && hour === undefined) slider.value = String(hourInIndia(new Date())); }}
              onChange={(event) => setHour(Number(event.target.value))}
            />
          </label>
        </div>
      )}
      {keepsake && <KeepsakeDialog keepsake={keepsake} onClose={() => setKeepsake(null)} />}
    </>
  );
}
