"use client";

import Link from "next/link";
import { type CSSProperties, type FormEvent, type ReactNode, useCallback, useEffect, useState } from "react";
import { LANGUAGES } from "@/lib/languages";
import { isName } from "@/lib/name";
import { toPhone } from "@/lib/phone";
import { supabase } from "@/lib/supabase";
import { RecordVoice } from "./record-voice";

type Profile = { name: string; voices: { user_id: string } | null };

/** Phone, then code, then name and voice the first time, then the page inside. */
export function Account({ children }: { children: ReactNode }) {
  const [userId, setUserId] = useState<string | null>(); // undefined until the saved session is read
  const [profile, setProfile] = useState<Profile | null>(); // undefined until loaded, null if they have none yet
  const [phone, setPhone] = useState("");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    const { data } = supabase().auth.onAuthStateChange((_event, session) => setUserId(session?.user.id ?? null));
    return () => data.subscription.unsubscribe();
  }, []);

  const loadProfile = useCallback(async () => {
    if (!userId) return setProfile(undefined);
    const { data, error } = await supabase()
      .from("profiles").select("name, voices(user_id)").eq("id", userId).maybeSingle<Profile>();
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

  const sendCode = step(async (typed) => {
    const number = toPhone(typed);
    if (!number) return "Enter a 10-digit mobile number, or start with + and the country code.";
    const { error } = await supabase().auth.signInWithOtp({ phone: number });
    if (error) return error.status === 429 ? "Too many tries. Wait a minute, then try again." : `Couldn't send a code. ${error.message}`;
    setPhone(number);
  });

  const checkCode = step(async (token) => {
    const { error } = await supabase().auth.verifyOtp({ phone, token, type: "sms" });
    if (error) return error.status === 429 ? "Too many tries. Wait a minute, then try again." : "That code is wrong or has expired.";
    setPhone("");
  });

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
          <span>Signed in as <strong>{profile.name}</strong></span>
          {/* "local" leaves your other devices signed in */}
          <button onClick={() => supabase().auth.signOut({ scope: "local" })} className="link world-link">Sign out</button>
        </p>
        {profile.voices ? children : <RecordVoice onSaved={loadProfile} />}
      </>
    );
  }

  return (
    <>
      {!userId && <Welcome />}
      {problem}
      {userId ? (
        <Step key="name" onSubmit={saveName} busy={busy} label="What does your family call you?" button="Save">
          <input name="value" required maxLength={30} autoComplete="name" autoFocus className="field" />
        </Step>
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
        </Step>
      ) : (
        <Step key="phone" onSubmit={sendCode} busy={busy} label="Your mobile number" button="Send code">
          <input name="value" type="tel" required autoComplete="tel" placeholder="98765 43210" className="field" />
        </Step>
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
      <p className="max-w-md text-balance text-muted">Speak the way you do at home. Your family hears you in their own language, still in your voice.</p>
      <Link href="/demo/family" className="button-quiet">Meet a demo family</Link>
      <ul aria-label="Languages" className="pearls">
        {Object.entries(LANGUAGES).map(([code, { native }], n) => {
          const [x, y, size] = PEARLS[n];
          return (
            <li key={code} lang={code} className="pearl" style={{ "--n": n, "--x": `${x}%`, "--y": `${y}%`, "--size": size } as CSSProperties}>
              {native}
            </li>
          );
        })}
      </ul>
    </div>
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
