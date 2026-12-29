"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { type CSSProperties, type FormEvent, type ReactNode, useCallback, useEffect, useState } from "react";
import { LANGUAGES } from "@/lib/languages";
import { HowItWorks } from "./how-it-works";
import { NewYear } from "./new-year";
import { isName } from "@/lib/name";
// import { toPhone } from "@/lib/phone"; // phone sign-in
import { supabase } from "@/lib/supabase";
import { Opening } from "./opening";
import { RecordVoice } from "./record-voice";
import { VoicePortrait } from "./voice-portrait";

type Profile = { name: string; portrait: string | null; voices: { user_id: string } | null };

/** Google, then name and voice the first time, then the page inside. */
export function Account({ children }: { children: ReactNode }) {
  const pathname = usePathname();
  const [userId, setUserId] = useState<string | null>(); // undefined until the saved session is read
  const [profile, setProfile] = useState<Profile | null>(); // undefined until loaded, null if they have none yet
  // const [phone, setPhone] = useState(""); // phone sign-in
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    const { data } = supabase().auth.onAuthStateChange((_event, session) => setUserId(session?.user.id ?? null));
    return () => data.subscription.unsubscribe();
  }, []);

  // Coming back from Google can restore this page as it was left, with its buttons still waiting.
  useEffect(() => {
    const restored = (event: PageTransitionEvent) => { if (event.persisted) setBusy(false); };
    addEventListener("pageshow", restored);
    return () => removeEventListener("pageshow", restored);
  }, []);

  const loadProfile = useCallback(async () => {
    if (!userId) return setProfile(undefined);
    const { data, error } = await supabase()
      .from("profiles").select("name, portrait, voices(user_id)").eq("id", userId).maybeSingle<Profile>();
    setError(error ? "Couldn't load your account. Check your internet and reload the page." : "");
    if (!error) setProfile(data);
  }, [userId]);

  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect -- loads from the network, or clears on sign-out
    void loadProfile();
  }, [loadProfile]);

  /** Runs one step and shows whatever goes wrong. */
  const step = (action: (value: string) => Promise<string | undefined>) => async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const value = String(new FormData(event.currentTarget).get("value")).trim();
    setBusy(true);
    setError("");
    setError((await action(value).catch(() => "Couldn't connect. Check your internet and try again.")) ?? "");
    setBusy(false);
  };

  /* Phone sign-in is off until real numbers can get a code.
  const sendCode = step(async (typed) => {
    const number = toPhone(typed);
    if (!number) return "Enter a 10-digit mobile number, or start with + and the country code.";
    const { error } = await supabase().auth.signInWithOtp({ phone: number });
    if (error) return error.status === 429 ? "Too many tries. Wait a minute, then try again." : "Couldn't send a code to that number. Continue with Google instead.";
    setPhone(number);
  }); */

  /** Leaves for Google, which comes back to this same page, so invite links keep working. */
  async function useGoogle() {
    setBusy(true);
    const { error } = await supabase().auth.signInWithOAuth({
      provider: "google", options: { redirectTo: location.origin + location.pathname },
    });
    if (!error) return;
    setError("Couldn't open Google. Check your internet and try again.");
    setBusy(false);
  }

  /* Phone sign-in
  const checkCode = step(async (token) => {
    const { error } = await supabase().auth.verifyOtp({ phone, token, type: "sms" });
    if (error) return error.status === 429 ? "Too many tries. Wait a minute, then try again." : "That code is wrong or has expired.";
    setPhone("");
  }); */

  const saveName = step(async (name) => {
    if (!isName(name)) return "Use up to 30 letters or numbers.";
    const { error } = await supabase().from("profiles").upsert({ id: userId, name });
    if (error) return `Couldn't save your name. ${error.message}`;
    await loadProfile();
  });

  const problem = error && <p role="alert" className="problem">{error}</p>;
  if (userId === undefined || (userId && profile === undefined)) return problem || <p role="status">Loading…</p>;

  if (userId && profile) {
    return (
      <>
        <p className="chrome flex items-center justify-between gap-3 text-base">
          <span className="flex items-center gap-2">
            {profile.portrait && <span className="size-11 shrink-0"><VoicePortrait of={profile.portrait} /></span>}
            <span>Signed in as <strong>{profile.name}</strong></span>
          </span>
          {/* "local" leaves your other devices signed in */}
          <button onClick={() => supabase().auth.signOut({ scope: "local" })} className="link world-link">Sign out</button>
        </p>
        {profile.voices ? children : <RecordVoice onSaved={loadProfile} />}
      </>
    );
  }

  return (
    <>
      {!userId && pathname === "/" && <Opening />}
      {!userId && <Welcome />}
      {problem}
      {userId ? (
        <Step key="name" onSubmit={saveName} busy={busy} label="What does your family call you?" button="Save">
          <input name="value" required maxLength={30} autoComplete="name" autoFocus className="field" />
        </Step>
      /* Phone sign-in
      ) : phone ? (
        <Step
          key="code" onSubmit={checkCode} busy={busy} label={`Enter the 6-digit code for ${phone}`} button="Sign in"
          extra={
            <button type="button" onClick={() => { setPhone(""); setError(""); }} className="link self-start">
              Use another number
            </button>
          }
        >
          <input
            name="value" required inputMode="numeric" pattern="\s*[0-9]{6}\s*" autoComplete="one-time-code" autoFocus
            className="field tracking-widest"
          />
        </Step> */
      ) : (
        <div className="mx-auto flex w-full max-w-md flex-col items-center gap-5">
          <button onClick={useGoogle} disabled={busy} className="button-quiet flex w-full items-center justify-center gap-3">
            <GoogleLogo /> Continue with Google
          </button>
          {/* Phone sign-in
          <p className="text-base text-muted">or use your phone</p>
          <Step key="phone" onSubmit={sendCode} busy={busy} label="Your mobile number" button="Send code">
            <input name="value" type="tel" required autoComplete="tel" placeholder="98765 43210" className="field" />
          </Step> */}
          <Link href="/privacy" className="link text-base">What Kutumb knows about you</Link>
        </div>
      )}
    </>
  );
}

/** Where each language floats around the headline on wide screens: left %, top %, and size. */
const PEARLS = [
  [12, 24, 1.25], [84, 16, 1.1], [23, 50, 1.45], [93, 42, 0.85], [77, 47, 1.5], [5, 58, 0.9],
  [88, 74, 1.2], [14, 82, 1.1], [27, 17, 0.8], [73, 80, 0.8], [28, 79, 0.75], [71, 24, 0.75],
];

/** What Kutumb is, and every language it speaks. */
function Welcome() {
  return (
    <div className="flex flex-col items-center gap-6 pb-4 pt-16 text-center sm:pt-24">
      <p className="text-balance font-display text-4xl leading-[1.08] tracking-tight sm:text-6xl">Every voice, every language, one family call</p>
      <NewYear />
      <p className="max-w-md text-balance text-muted">Speak the way you do at home. Your family hears you in their own language, still in your voice.</p>
      <div className="flex flex-wrap items-center justify-center gap-x-5 gap-y-3">
        <Link href="/demo/family" className="button-quiet">Meet a demo family</Link>
        <HowItWorks />
      </div>
      <ul aria-label="Languages" className="pearls">
        {Object.entries(LANGUAGES).map(([code, { native }], n) => {
          const [x, y, size] = PEARLS[n];
          return <Pearl key={code} lang={code} name={native} style={{ "--n": n, "--x": `${x}%`, "--y": `${y}%`, "--size": size } as CSSProperties} />;
        })}
      </ul>
    </div>
  );
}

/** Wobbles under the pointer and pops when tapped, then grows back. Only for fun, so the keyboard skips it. */
function Pearl({ lang, name, style }: { lang: string; name: string; style: CSSProperties }) {
  const [popped, setPopped] = useState(false);
  return (
    <li
      lang={lang} data-popped={popped} style={style}
      onClick={() => setPopped(true)}
      onAnimationEnd={(event) => event.animationName === "pearl-pop" && setPopped(false)}
    >
      <span className="pearl">{name}</span>
      {popped && Array.from({ length: 10 }, (_, drop) => <i key={drop} aria-hidden style={{ "--drop": drop } as CSSProperties} />)}
    </li>
  );
}

function GoogleLogo() {
  return (
    <svg aria-hidden viewBox="0 0 48 48" className="size-5">
      <path fill="#EA4335" d="M24 9.5c3.54 0 6.71 1.22 9.21 3.6l6.85-6.85C35.9 2.38 30.47 0 24 0 14.62 0 6.51 5.38 2.56 13.22l7.98 6.19C12.43 13.72 17.74 9.5 24 9.5z" />
      <path fill="#4285F4" d="M46.98 24.55c0-1.57-.15-3.09-.38-4.55H24v9.02h12.94c-.58 2.96-2.26 5.48-4.78 7.18l7.73 6c4.51-4.18 7.09-10.36 7.09-17.65z" />
      <path fill="#FBBC05" d="M10.53 28.59c-.48-1.45-.76-2.99-.76-4.59s.27-3.14.76-4.59l-7.98-6.19C.92 16.46 0 20.12 0 24c0 3.88.92 7.54 2.56 10.78l7.97-6.19z" />
      <path fill="#34A853" d="M24 48c6.48 0 11.93-2.13 15.89-5.81l-7.73-6c-2.15 1.45-4.92 2.3-8.16 2.3-6.26 0-11.57-4.22-13.47-9.91l-7.98 6.19C6.51 42.62 14.62 48 24 48z" />
    </svg>
  );
}

type StepProps = {
  label: string;
  button: string;
  busy: boolean;
  onSubmit: (event: FormEvent<HTMLFormElement>) => void;
  children: ReactNode; // the input
  extra?: ReactNode;
};

function Step({ label, button, busy, onSubmit, extra, children }: StepProps) {
  return (
    <form onSubmit={onSubmit} className="card mx-auto flex w-full max-w-md flex-col gap-4">
      <label className="flex flex-col gap-2">
        {label}
        {children}
      </label>
      <button disabled={busy} className="button">
        {busy ? "One moment…" : button}
      </button>
      {extra}
    </form>
  );
}
