"use client";

import { type Participant, type RemoteTrack, Room, RoomEvent, Track } from "livekit-client";
import { type FormEvent, useEffect, useRef, useState } from "react";
import { isLanguage, LANGUAGES } from "@/lib/languages";
import { shouldHear } from "@/lib/should-hear";

type Line = { utteranceId: string; speakerId: string; lang: string; text: string };
type Status = "idle" | "translating" | "paused";

const person = (p: Participant) => ({ identity: p.identity, bubble: p.attributes.bubble, isAgent: p.isAgent });

export function TestCall() {
  const [room, setRoom] = useState<Room | null>(null);
  const [error, setError] = useState("");
  const [joining, setJoining] = useState(false);

  async function join(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = Object.fromEntries(new FormData(event.currentTarget));
    setJoining(true);
    setError("");
    const next = new Room();
    try {
      const response = await fetch("/api/test-call/token", { method: "POST", body: JSON.stringify(form) });
      const answer = await response.json();
      if (!response.ok) throw new Error(answer.error);
      // Subscribing by hand is what keeps each person to their own language.
      await next.connect(answer.url, answer.token, { autoSubscribe: false });
      setRoom(next);
      await next.localParticipant.setMicrophoneEnabled(true);
    } catch (problem) {
      const denied = problem instanceof DOMException && problem.name === "NotAllowedError";
      setError(denied ? "Allow the microphone for this page, then unmute." : (problem as Error).message);
    } finally {
      setJoining(false);
    }
  }

  return (
    <>
      {error && <p role="alert" className="rounded bg-red-100 p-3 text-red-900">{error}</p>}
      {room ? (
        <Call room={room} onEnd={() => setRoom(null)} />
      ) : (
        <form onSubmit={join} className="flex flex-col gap-4">
          <label className="flex flex-col gap-1">
            Your name
            <input name="name" required maxLength={30} autoComplete="off" className="rounded border p-3" />
          </label>
          <label className="flex flex-col gap-1">
            Your language
            <select name="language" required className="rounded border p-3">
              {Object.entries(LANGUAGES).map(([code, { name, native }]) => (
                <option key={code} value={code}>{name === native ? name : `${native} (${name})`}</option>
              ))}
            </select>
          </label>
          <label className="flex flex-col gap-1">
            Call code
            <input name="code" type="password" required className="rounded border p-3" />
          </label>
          <p>Wear headphones, or your microphone will pick up the translations.</p>
          <button disabled={joining} className="rounded bg-black p-3 text-white disabled:opacity-50">
            {joining ? "Joining…" : "Join call"}
          </button>
        </form>
      )}
    </>
  );
}

function Call({ room, onEnd }: { room: Room; onEnd: () => void }) {
  const [, redraw] = useState(0);
  const [lines, setLines] = useState<Line[]>([]);
  const [status, setStatus] = useState<Record<string, Status>>({});
  const audio = useRef<HTMLDivElement>(null);
  const lastLine = useRef<HTMLLIElement>(null);

  useEffect(() => {
    const holder = audio.current;
    const update = () => {
      for (const participant of room.remoteParticipants.values()) {
        for (const publication of participant.trackPublications.values()) {
          const wanted = shouldHear(person(room.localParticipant), person(participant), publication.trackName);
          if (publication.isDesired !== wanted) publication.setSubscribed(wanted);
        }
      }
      redraw((n) => n + 1);
    };
    const play = (track: RemoteTrack) => {
      if (track.kind === Track.Kind.Audio) holder?.append(track.attach());
    };
    const stop = (track: RemoteTrack) => track.detach().forEach((element) => element.remove());
    const receive = (payload: Uint8Array, _from: unknown, _kind: unknown, topic?: string) => {
      const message = JSON.parse(new TextDecoder().decode(payload));
      if (topic === "transcript") setLines((old) => [...old, message]);
      if (topic === "status") setStatus((old) => ({ ...old, [message.speakerId]: message.state }));
    };
    const changes = [
      RoomEvent.ParticipantConnected,
      RoomEvent.ParticipantDisconnected,
      RoomEvent.ParticipantAttributesChanged,
      RoomEvent.TrackPublished,
      RoomEvent.LocalTrackPublished,
      RoomEvent.TrackMuted,
      RoomEvent.TrackUnmuted,
      RoomEvent.ActiveSpeakersChanged,
      RoomEvent.Reconnected,
      RoomEvent.AudioPlaybackStatusChanged,
    ] as const;
    for (const change of changes) room.on(change, update);
    room.on(RoomEvent.TrackSubscribed, play);
    room.on(RoomEvent.TrackUnsubscribed, stop);
    room.on(RoomEvent.DataReceived, receive);
    room.on(RoomEvent.Disconnected, onEnd);
    update();
    return () => {
      for (const change of changes) room.off(change, update);
      room.off(RoomEvent.TrackSubscribed, play);
      room.off(RoomEvent.TrackUnsubscribed, stop);
      room.off(RoomEvent.DataReceived, receive);
      room.off(RoomEvent.Disconnected, onEnd);
    };
  }, [room, onEnd]);

  useEffect(() => {
    lastLine.current?.scrollIntoView({ block: "nearest" });
  }, [lines]);

  const me = room.localParticipant;
  const everyone = [me, ...room.remoteParticipants.values()];
  const people = everyone.filter((p) => !p.isAgent);
  const translatorHere = everyone.some((p) => p.isAgent);

  return (
    <>
      <div ref={audio} hidden />
      {!translatorHere && (
        <p role="status" className="rounded bg-amber-100 p-3 text-amber-950">
          Translation isn&apos;t running. You can still hear people who share your language.
        </p>
      )}
      {Object.values(status).includes("paused") && (
        <p role="alert" className="rounded bg-amber-100 p-3 text-amber-950">
          Translation is paused: the Sarvam account is out of credit or over its limit.
        </p>
      )}
      <ul aria-label="People in this call" className="flex flex-col gap-2">
        {people.map((p) => {
          const { bubble } = p.attributes;
          const notes = [
            !p.isMicrophoneEnabled && "muted",
            p.isSpeaking && "speaking",
            status[p.identity] === "translating" && "translating…",
          ].filter(Boolean);
          return (
            <li key={p.identity} className={`rounded border-2 p-3 ${p.isSpeaking ? "border-green-600" : ""}`}>
              <strong>{p.name || p.identity}</strong>
              {p === me && " (you)"} · {isLanguage(bubble) ? LANGUAGES[bubble].name : "Waiting"}
              {notes.length > 0 && ` · ${notes.join(" · ")}`}
            </li>
          );
        })}
      </ul>
      <div className="flex gap-3">
        <button
          onClick={() => me.setMicrophoneEnabled(!me.isMicrophoneEnabled)}
          className="flex-1 rounded border-2 border-black p-3"
        >
          {me.isMicrophoneEnabled ? "Mute" : "Unmute"}
        </button>
        <button onClick={() => room.disconnect()} className="flex-1 rounded bg-red-700 p-3 text-white">
          Leave
        </button>
      </div>
      {!room.canPlaybackAudio && (
        <button onClick={() => room.startAudio()} className="rounded bg-black p-3 text-white">
          Turn on sound
        </button>
      )}
      <section aria-labelledby="transcript" className="flex flex-col gap-2">
        <h2 id="transcript" className="font-semibold">Transcript</h2>
        <ol aria-live="polite" className="flex max-h-80 flex-col gap-2 overflow-y-auto">
          {lines.map((line, index) => (
            <li key={`${line.utteranceId}-${line.lang}`} lang={line.lang} ref={index === lines.length - 1 ? lastLine : null}>
              <strong>{line.speakerId}:</strong> {line.text}
            </li>
          ))}
        </ol>
      </section>
    </>
  );
}
