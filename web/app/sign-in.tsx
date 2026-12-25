"use client";

import type { User } from "@supabase/supabase-js";
import { type FormEvent, type ReactNode, useEffect, useState } from "react";
import { isName } from "@/lib/name";
import { toPhone } from "@/lib/phone";
import { supabase } from "@/lib/supabase";
import { TestCall } from "./test-call";

/** Phone, then code, then name the first time, then the app. */
export function SignIn() {
  const [user, setUser] = useState<User | null>(); // undefined until the saved session is read
  const [phone, setPhone] = useState("");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    const { data } = supabase().auth.onAuthStateChange((_event, session) => setUser(session?.user ?? null));
    return () => data.subscription.unsubscribe();
  }, []);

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
    const { error } = await supabase().auth.updateUser({ data: { name } });
    if (error) return `Couldn't save your name. ${error.message}`;
  });

  if (user === undefined) return <p role="status">Loading…</p>;
  const name = user?.user_metadata.name;

  if (user && isName(name)) {
    return (
      <>
        <p className="flex items-center justify-between gap-3">
          <span>Signed in as <strong>{name}</strong></span>
          {/* "local" leaves your other devices signed in */}
          <button onClick={() => supabase().auth.signOut({ scope: "local" })} className="rounded border p-2">Sign out</button>
        </p>
        <TestCall />
      </>
    );
  }

  return (
    <>
      {error && <p role="alert" className="rounded bg-red-100 p-3 text-red-900">{error}</p>}
      {user ? (
        <Step key="name" onSubmit={saveName} busy={busy} label="What does your family call you?" button="Save">
          <input name="value" required maxLength={30} autoComplete="name" autoFocus className="rounded border p-3" />
        </Step>
      ) : phone ? (
        <Step
          key="code" onSubmit={checkCode} busy={busy} label={`Enter the 6-digit code for ${phone}`} button="Sign in"
          extra={
            <button type="button" onClick={() => { setPhone(""); setError(""); }} className="self-start underline">
              Use another number
            </button>
          }
        >
          <input
            name="value" required inputMode="numeric" pattern="\s*[0-9]{6}\s*" autoComplete="one-time-code" autoFocus
            className="rounded border p-3 tracking-widest"
          />
        </Step>
      ) : (
        <Step key="phone" onSubmit={sendCode} busy={busy} label="Your mobile number" button="Send code">
          <input name="value" type="tel" required autoComplete="tel" placeholder="98765 43210" className="rounded border p-3" />
        </Step>
      )}
    </>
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
    <form onSubmit={onSubmit} className="flex flex-col gap-4">
      <label className="flex flex-col gap-1">
        {label}
        {children}
      </label>
      <button disabled={busy} className="rounded bg-black p-3 text-white disabled:opacity-50">
        {busy ? "One moment…" : button}
      </button>
      {extra}
    </form>
  );
}
