"use client";

import { useRef } from "react";

const STEPS: [what: string, how: string, seconds?: string][] = [
  ["You record your voice once", "Sarvam makes a copy of it, used only in your own family's calls."],
  ["The host puts everyone in a bubble", "Say Aai is in Marathi, Thatha in Tamil and Rohan in English. Each person speaks and hears only the language of their bubble."],
  ["Aai speaks Marathi", "Saaras, Sarvam's speech model, writes down what she said.", "0.4 s"],
  ["Her words are translated", "Mayura, Sarvam's translation model, puts them into English for Rohan and Tamil for Thatha.", "0.6 s"],
  ["Her own voice says them", "Sarvam's voice cloning speaks the English and the Tamil, and both sound like Aai.", "0.5 s"],
  ["Each bubble gets only its own sound", "LiveKit carries the call. Rohan's phone plays the English and Thatha's plays the Tamil."],
];

/** A link that opens the whole idea, one step at a time. */
export function HowItWorks({ className = "link" }: { className?: string }) {
  const dialog = useRef<HTMLDialogElement>(null);
  const open = () => {
    dialog.current?.showModal();
    dialog.current?.scrollTo(0, 0); // the browser scrolls down to the Close button
  };
  return (
    <>
      <button type="button" onClick={open} className={className}>How it works</button>
      <dialog
        ref={dialog} aria-labelledby="how-title" className="sheet max-h-[88dvh] overflow-y-auto text-left"
        onClick={(event) => event.target === event.currentTarget && event.currentTarget.close()}
      >
        <h2 id="how-title">How Kutumb works</h2>
        <p className="mt-2 text-base">Every bubble is a language. You hear the whole family in the language of your bubble and no other, still in their own voices.</p>
        <ol className="mt-5 flex flex-col gap-4 text-base">
          {STEPS.map(([what, how, seconds], n) => (
            <li key={what} className="grid grid-cols-[2rem_1fr_auto] gap-x-2">
              <span aria-hidden className="font-display text-xl leading-6 text-peacock">{n + 1}</span>
              <span><strong className="block">{what}</strong><span className="text-muted">{how}</span></span>
              {seconds && <span className="text-peacock">{seconds}</span>}
            </li>
          ))}
        </ol>
        <p className="mt-5 text-base">It takes about 2 seconds from when Aai stops speaking to when Rohan hears her.</p>
        <p className="mt-2 text-base text-muted">The demo call plays lines recorded earlier with Sarvam&apos;s cloned voices. A real call does all of this live.</p>
        <button onClick={() => dialog.current?.close()} className="button mt-5">Close</button>
      </dialog>
    </>
  );
}
