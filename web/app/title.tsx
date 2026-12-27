import Link from "next/link";
import type { CSSProperties } from "react";

const NAMES = { "en-IN": "Kutumb", "mr-IN": "कुटुंब", "te-IN": "కుటుంబం", "gu-IN": "કુટુંબ" };

/** The name, flickering from one language to the next. All of it is CSS, in globals.css under "title". */
export function Title() {
  return (
    <h1 className="chrome title">
      <Link href="/" aria-label="Kutumb">
        {Object.entries(NAMES).map(([language, name], n) => (
          <span key={language} aria-hidden lang={language} data-name={name} style={{ "--n": n } as CSSProperties}>{name}</span>
        ))}
      </Link>
    </h1>
  );
}
