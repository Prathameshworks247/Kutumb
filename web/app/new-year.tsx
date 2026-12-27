"use client";

import { useEffect, useState } from "react";
import type { Language } from "@/lib/languages";
import { countdown, newYearAt } from "@/lib/new-year";

const WISHES: [Language, string][] = [
  ["en-IN", "Happy New Year"], ["hi-IN", "नया साल मुबारक"], ["mr-IN", "नवीन वर्षाच्या शुभेच्छा"], ["ta-IN", "புத்தாண்டு வாழ்த்துகள்"],
  ["bn-IN", "নতুন বছরের শুভেচ্ছা"], ["te-IN", "నూతన సంవత్సర శుభాకాంక్షలు"], ["gu-IN", "નવા વર્ષની શુભેચ્છાઓ"], ["kn-IN", "ಹೊಸ ವರ್ಷದ ಶುಭಾಶಯಗಳು"],
  ["pa-IN", "ਨਵਾਂ ਸਾਲ ਮੁਬਾਰਕ"], ["ml-IN", "പുതുവത്സരാശംസകൾ"], ["od-IN", "ନୂଆ ବର୍ଷର ଶୁଭେଚ୍ଛା"], ["as-IN", "নতুন বছৰৰ শুভেচ্ছা"],
];

/** Around New Year, a greeting in each language, taking turns with a countdown. Nothing for the rest of the year. */
export function NewYear({ always }: { always?: boolean }) {
  const [now, setNow] = useState<Date>();
  useEffect(() => {
    const tick = () => setNow(new Date());
    const first = setTimeout(tick);
    const timer = setInterval(tick, 1000);
    return () => {
      clearTimeout(first);
      clearInterval(timer);
    };
  }, []);
  const season = now && newYearAt(now);
  const shown = always ?? Boolean(season);
  useEffect(() => {
    if (!shown) return;
    document.body.dataset.season = "new-year";
    return () => { delete document.body.dataset.season; };
  }, [shown]);

  if (!now || !shown) return null;
  const turn = Math.floor(now.getTime() / 3000) % (WISHES.length * 2);
  const [language, wish] = WISHES[turn >> 1];
  // One line at a time, so the page never moves. In the last hour the clock stays.
  const clock = season && (turn % 2 === 1 || (season.left > 0 && season.left < 3_600_000));
  return (
    <p className="new-year">
      {clock ? <span key="clock">{countdown(season)}</span> : <span key={language} lang={language}>{wish}</span>}
    </p>
  );
}
