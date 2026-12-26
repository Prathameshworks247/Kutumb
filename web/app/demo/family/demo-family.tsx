"use client";

import Link from "next/link";
import { useState } from "react";
import { HometownSelect, IndiaMap } from "@/app/india-map";

const RELATIVES = [
  { id: "aai", name: "आई", hometown: "Pune", isMe: false, inCall: true },
  { id: "thatha", name: "தாத்தா", hometown: "Madurai", isMe: false, inCall: true },
  { id: "meera", name: "Meera", hometown: "Kolkata", isMe: false, inCall: false },
];

/** The family page with the made-up family from the demo call. */
export function DemoFamily() {
  const [hometown, setHometown] = useState<string | null>("Delhi");
  return (
    <>
      <div className="text-center">
        <h2 className="text-4xl sm:text-5xl">Demo family</h2>
        <p className="mt-2 text-muted">आई and தாத்தா are on a call now.</p>
      </div>
      <IndiaMap people={[{ id: "rohan", name: "Rohan", hometown, isMe: true, inCall: false }, ...RELATIVES]} />
      <div className="card flex flex-col gap-4">
        <HometownSelect value={hometown} onChange={setHometown} />
        <Link href="/demo" className="button">Join the demo call</Link>
      </div>
    </>
  );
}
