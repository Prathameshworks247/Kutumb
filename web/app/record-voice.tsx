"use client";

import Link from "next/link";
import { type FormEvent, useEffect, useRef, useState } from "react";
import { api } from "@/lib/api";
import { CONSENT } from "@/lib/consent";
import { supabase } from "@/lib/supabase";
import { fire, newClay, press } from "@/lib/voice-shape";
import { recordingToWav } from "@/lib/wav";
import { LanguageSelect } from "./language-select";
import { VoicePortrait } from "./voice-portrait";

const MIN_SECONDS = 8; // Sarvam needs 5 with 4 of speech, and prefers 10 to 15
const MAX_SECONDS = 20;

/** Consent, record while your voice shapes its portrait, listen back, then make the cloned voice. */
export function RecordVoice({ onSaved }: { onSaved: () => void }) {
  const [agreed, setAgreed] = useState(false);
  const [recorder, setRecorder] = useState<MediaRecorder | null>(null);
  const [seconds, setSeconds] = useState(0);
  const [clip, setClip] = useState<{ wav: Blob; url: string } | null>(null);
  const [clay, setClay] = useState(newClay);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const microphone = useRef<MediaStream>(null);
  const gone = useRef(false);

  useEffect(() => { import("three").catch(() => {}); }, []); // so the clay is there from the first word

  const closeMicrophone = () => microphone.current?.getTracks().forEach((track) => track.stop());
  useEffect(() => {
    gone.current = false;
    return () => {
      gone.current = true;
      closeMicrophone();
    };
  }, []);
  useEffect(() => () => { if (clip) URL.revokeObjectURL(clip.url); }, [clip]);

  useEffect(() => {
    if (!recorder) return;
    const timer = setInterval(() => setSeconds((n) => n + 1), 1000);
    const limit = setTimeout(() => recorder.stop(), MAX_SECONDS * 1000);
    return () => {
      clearInterval(timer);
      clearTimeout(limit);
    };
  }, [recorder]);

  // The voice shapes the clay as it turns.
  useEffect(() => {
    if (!recorder) return;
    const context = new AudioContext();
    void context.resume();
    const ear = new AnalyserNode(context, { fftSize: 2048, smoothingTimeConstant: 0.5 });
    context.createMediaStreamSource(recorder.stream).connect(ear);
    const sound = new Uint8Array(ear.frequencyBinCount);
    const began = performance.now();
    let before = began;
    let frame = 0;
    const listen = (now: number) => {
      frame = requestAnimationFrame(listen);
      ear.getByteFrequencyData(sound);
      press(clay, sound, context.sampleRate / ear.fftSize, Math.max(0, now - began) / 1000, Math.min(0.1, Math.max(0, now - before) / 1000));
      before = now;
    };
    frame = requestAnimationFrame(listen);
    return () => {
      cancelAnimationFrame(frame);
      void context.close();
    };
  }, [recorder, clay]);

  async function record() {
    setError("");
    setClip(null);
    setClay(newClay());
    setSeconds(0);
    try {
      microphone.current = await navigator.mediaDevices.getUserMedia({ audio: true });
    } catch {
      return setError("Allow the microphone for this page, then try again.");
    }
    if (gone.current) return closeMicrophone();
    const next = new MediaRecorder(microphone.current);
    const parts: Blob[] = [];
    next.ondataavailable = (event) => parts.push(event.data);
    next.onstop = async () => {
      closeMicrophone();
      setRecorder(null);
      try {
        const wav = await recordingToWav(new Blob(parts, { type: next.mimeType }));
        if (!gone.current) setClip({ wav, url: URL.createObjectURL(wav) });
      } catch {
        setError("That recording didn't work. Record again.");
      }
    };
    next.start();
    setRecorder(next);
  }

  async function save(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!clip) return;
    const form = new FormData(event.currentTarget);
    form.set("consent", CONSENT);
    form.set("file", clip.wav, "voice.wav");
    setSaving(true);
    setError("");
    try {
      await api("/api/voice", { method: "POST", body: form });
      const { data } = await supabase().auth.getSession();
      const { error } = await supabase().from("profiles").update({ portrait: fire(clay) }).eq("id", data.session?.user.id);
      if (error) console.warn("The voice is saved, but its portrait isn't.", error); // your initial shows instead
      onSaved();
    } catch (problem) {
      setError((problem as Error).message);
    } finally {
      setSaving(false);
    }
  }

  return (
    <form onSubmit={save} className="card flex flex-col gap-5">
      <h2>Record your voice</h2>
      {(recorder || clip) && (
        <figure className="flex flex-col items-center text-center">
          <VoicePortrait of={recorder ? clay : fire(clay) ?? clay} pixels={560} />
          <figcaption className="text-base text-muted">
            {recorder ? "Your voice is shaping this as you talk." : "This is what your voice looks like. Your family will see it as your picture."}
          </figcaption>
        </figure>
      )}
      {/* Out of the way while they talk, but still there for the form */}
      <div className="flex flex-col gap-5" hidden={recorder !== null}>
        <p>
          Your family will hear your words in their language, in your voice. Find a quiet place and talk for about 15
          seconds, the way you talk at home. You could say what you ate today, or describe the room you are in.
        </p>
        <label className="flex flex-col gap-1">
          The language you will speak in this recording
          <LanguageSelect />
        </label>
        <label className="flex items-start gap-3">
          <input type="checkbox" checked={agreed} onChange={(event) => setAgreed(event.target.checked)} className="mt-1 size-5 shrink-0" />
          {CONSENT}
        </label>
        <Link href="/privacy" className="link self-start text-base">What Kutumb knows about you</Link>
      </div>
      {error && <p role="alert" className="problem">{error}</p>}
      {recorder ? (
        <>
          <p role="timer">Recording… {seconds} of {MAX_SECONDS} seconds</p>
          <button
            type="button" onClick={() => recorder.stop()} disabled={seconds < MIN_SECONDS}
            className="button-stop"
          >
            {seconds < MIN_SECONDS ? "Keep talking…" : "Stop"}
          </button>
        </>
      ) : (
        <button
          type="button" onClick={record} disabled={!agreed || saving}
          className="button-quiet"
        >
          {clip ? "Record again" : "Start recording"}
        </button>
      )}
      {clip && (
        <>
          <audio controls src={clip.url} aria-label="Your recording" className="w-full" />
          <button disabled={!agreed || saving} className="button">
            {saving ? "Making your voice…" : "Use this recording"}
          </button>
        </>
      )}
    </form>
  );
}
