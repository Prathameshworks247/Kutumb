"use client";

import { type FormEvent, useEffect, useRef, useState } from "react";
import { api } from "@/lib/api";
import { CONSENT } from "@/lib/consent";
import { recordingToWav } from "@/lib/wav";
import { LanguageSelect } from "./language-select";

const MIN_SECONDS = 8; // Sarvam needs 5 with 4 of speech, and prefers 10 to 15
const MAX_SECONDS = 20;

/** Consent, record, listen back, then make the cloned voice. */
export function RecordVoice({ onSaved }: { onSaved: () => void }) {
  const [agreed, setAgreed] = useState(false);
  const [recorder, setRecorder] = useState<MediaRecorder | null>(null);
  const [seconds, setSeconds] = useState(0);
  const [clip, setClip] = useState<{ wav: Blob; url: string } | null>(null);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const microphone = useRef<MediaStream>(null);
  const gone = useRef(false);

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

  async function record() {
    setError("");
    setClip(null);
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
      onSaved();
    } catch (problem) {
      setError((problem as Error).message);
    } finally {
      setSaving(false);
    }
  }

  return (
    <form onSubmit={save} className="flex flex-col gap-4">
      <h2 className="text-xl font-semibold">Record your voice</h2>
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
      {error && <p role="alert" className="rounded bg-red-100 p-3 text-red-900">{error}</p>}
      {recorder ? (
        <>
          <p role="timer">Recording… {seconds} of {MAX_SECONDS} seconds</p>
          <button
            type="button" onClick={() => recorder.stop()} disabled={seconds < MIN_SECONDS}
            className="rounded bg-red-700 p-3 text-white disabled:opacity-50"
          >
            {seconds < MIN_SECONDS ? "Keep talking…" : "Stop"}
          </button>
        </>
      ) : (
        <button
          type="button" onClick={record} disabled={!agreed || saving}
          className="rounded border-2 border-black p-3 disabled:opacity-50"
        >
          {clip ? "Record again" : "Start recording"}
        </button>
      )}
      {clip && (
        <>
          <audio controls src={clip.url} aria-label="Your recording" className="w-full" />
          <button disabled={!agreed || saving} className="rounded bg-black p-3 text-white disabled:opacity-50">
            {saving ? "Making your voice…" : "Use this recording"}
          </button>
        </>
      )}
    </form>
  );
}
