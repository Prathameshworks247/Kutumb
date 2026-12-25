"use client";

import { DisconnectReason, type Participant, type RemoteTrack, Room, RoomEvent, Track } from "livekit-client";
import { type FormEvent, useCallback, useEffect, useRef, useState } from "react";
import { currentHost, readCallState } from "@/lib/host";
import { shouldHear } from "@/lib/should-hear";
import { api } from "@/lib/api";
import { Bubbles } from "./bubbles";
import { LanguageSelect } from "./language-select";

type Line = { utteranceId: string; speakerId: string; speaker: string; lang: string; text: string };
type Status = "idle" | "translating" | "paused";

const person = (p: Participant) => ({ identity: p.identity, bubble: p.attributes.bubble, isAgent: p.isAgent });

type FamilyCallProps = {
  familyId: string;
  /** Names of who is in the call now, empty if there is none. */
  live: string[];
  /** Tells the page whether you are in the call. */
  onChange: (inCall: boolean) => void;
};

/** Starts or joins a family's call, then shows it. */
export function FamilyCall({ familyId, live, onChange }: FamilyCallProps) {
  const [call, setCall] = useState<{ room: Room; token: string } | null>(null);
  const [error, setError] = useState("");
  const [ended, setEnded] = useState(false);
  const [joining, setJoining] = useState(false);
  const gone = useRef(false);

  async function join(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = Object.fromEntries(new FormData(event.currentTarget));
    setJoining(true);
    setError("");
    const next = new Room();
    try {
      const answer = await api(`/api/families/${familyId}/call`, { method: "POST", body: JSON.stringify(form) });
      // Subscribing by hand is what keeps each person to their own language.
      await next.connect(answer.url, answer.token, { autoSubscribe: false });
      if (gone.current) return void next.disconnect();
      setCall({ room: next, token: answer.token });
      onChange(true);
    } catch (problem) {
      setError((problem as Error).message);
    } finally {
      setJoining(false);
    }
  }

  const end = useCallback((reason?: DisconnectReason) => {
    setCall(null);
    onChange(false);
    setEnded(reason === DisconnectReason.ROOM_DELETED);
    if (reason !== DisconnectReason.ROOM_DELETED && reason !== DisconnectReason.CLIENT_INITIATED) setError("You were disconnected. Join again to get back in.");
  }, [onChange]);

  // Signing out, here or in another tab, or opening another page takes this screen away.
  // Don't leave the microphone live behind it.
  // Next.js keeps a page's state while you're on another one, so forget the call too.
  useEffect(() => {
    if (!call) return;
    return () => {
      void call.room.disconnect();
      setCall(null);
      onChange(false);
    };
  }, [call, onChange]);
  useEffect(() => {
    gone.current = false;
    return () => { gone.current = true; };
  }, []);

  if (call) return <Call room={call.room} token={call.token} onEnd={end} />;
  return (
    <form onSubmit={join} className="flex flex-col gap-4 rounded-xl border-2 p-4">
      {error && <p role="alert" className="rounded bg-red-100 p-3 text-red-900">{error}</p>}
      {ended && live.length === 0 && <p role="status">The call has ended.</p>}
      {live.length > 0 ? (
        <p role="status"><strong>Call live:</strong> {live.join(", ")}</p>
      ) : (
        <label className="flex flex-col gap-1">
          Your language in the call
          <LanguageSelect />
        </label>
      )}
      <p>Wear headphones, or your microphone will pick up the translations.</p>
      <button disabled={joining} className="rounded bg-black p-3 text-white disabled:opacity-50">
        {joining ? "Joining…" : live.length > 0 ? "Join call" : "Start call"}
      </button>
    </form>
  );
}

type CallProps = { room: Room; token: string; onEnd: (reason?: DisconnectReason) => void };

function Call({ room, token, onEnd }: CallProps) {
  const [, redraw] = useState(0);
  const [lines, setLines] = useState<Line[]>([]);
  const [status, setStatus] = useState<Record<string, Status>>({});
  const [error, setError] = useState("");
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
    // Waiting people may not speak. The mic opens once, when the host places them; after that, mute is theirs.
    const openMic = () => {
      const me = room.localParticipant;
      if (!me.permissions?.canPublish || me.getTrackPublication(Track.Source.Microphone)) return;
      me.setMicrophoneEnabled(true).catch(() => setError("Allow the microphone for this page, then unmute."));
    };
    const play = (track: RemoteTrack) => {
      if (track.kind === Track.Kind.Audio) holder?.append(track.attach());
    };
    const stop = (track: RemoteTrack) => track.detach().forEach((element) => element.remove());
    const receive = (payload: Uint8Array, _from: unknown, _kind: unknown, topic?: string) => {
      const message = JSON.parse(new TextDecoder().decode(payload));
      if (topic === "transcript") {
        // Looked up now, because they may have left by the time this is drawn again.
        const speaker = room.getParticipantByIdentity(message.speakerId)?.name ?? "Someone";
        setLines((old) => [...old, { ...message, speaker }]);
      }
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
      RoomEvent.RoomMetadataChanged,
    ] as const;
    for (const change of changes) room.on(change, update);
    room.on(RoomEvent.TrackSubscribed, play);
    room.on(RoomEvent.TrackUnsubscribed, stop);
    room.on(RoomEvent.DataReceived, receive);
    room.on(RoomEvent.Disconnected, onEnd);
    room.on(RoomEvent.ParticipantPermissionsChanged, openMic);
    update();
    openMic();
    return () => {
      for (const change of changes) room.off(change, update);
      room.off(RoomEvent.TrackSubscribed, play);
      room.off(RoomEvent.TrackUnsubscribed, stop);
      room.off(RoomEvent.DataReceived, receive);
      room.off(RoomEvent.Disconnected, onEnd);
      room.off(RoomEvent.ParticipantPermissionsChanged, openMic);
    };
  }, [room, onEnd]);

  useEffect(() => {
    lastLine.current?.scrollIntoView({ block: "nearest" });
  }, [lines]);

  const me = room.localParticipant;
  const everyone = [me, ...room.remoteParticipants.values()];
  const people = everyone.filter((p) => !p.isAgent);
  const host = currentHost(
    readCallState(room.metadata).host,
    people.map((p) => ({ identity: p.identity, joinedAt: p.joinedAt?.getTime() ?? 0 })),
  );
  const translatorHere = everyone.some((p) => p.isAgent);

  async function asHost(action: "move" | "end", details = {}) {
    setError("");
    await api(`/api/call/${action}`, { method: "POST", body: JSON.stringify({ token, ...details }) })
      .catch((problem: Error) => setError(problem.message));
  }

  return (
    <>
      <div ref={audio} hidden />
      {error && <p role="alert" className="rounded bg-red-100 p-3 text-red-900">{error}</p>}
      {!translatorHere && (
        <p role="status" className="rounded bg-amber-100 p-3 text-amber-950">
          Translation isn&apos;t running. You can still hear people who share your language.
        </p>
      )}
      {people.some((p) => status[p.identity] === "paused") && (
        <p role="alert" className="rounded bg-amber-100 p-3 text-amber-950">
          Translation is paused: the Sarvam account is out of credit or over its limit.
        </p>
      )}
      <Bubbles
        people={people.map((p) => ({
          identity: p.identity,
          name: p.name || "Someone",
          bubble: p.attributes.bubble,
          isMe: p === me,
          isHost: p.identity === host,
          isSpeaking: p.isSpeaking,
          isMuted: !p.isMicrophoneEnabled,
          isTranslating: status[p.identity] === "translating",
        }))}
        onMove={host === me.identity ? (identity, bubble) => asHost("move", { identity, bubble }) : undefined}
      />
      <div className="flex gap-3">
        <button
          onClick={() => me.setMicrophoneEnabled(!me.isMicrophoneEnabled).then(() => setError(""), () => setError("Allow the microphone for this page, then unmute."))}
          disabled={!me.permissions?.canPublish}
          className="flex-1 rounded border-2 border-black p-3 disabled:opacity-50"
        >
          {me.isMicrophoneEnabled ? "Mute" : "Unmute"}
        </button>
        <button onClick={() => room.disconnect()} className="flex-1 rounded bg-red-700 p-3 text-white">
          Leave
        </button>
      </div>
      {host === me.identity && (
        <button onClick={() => confirm("End the call for everyone?") && asHost("end")} className="self-center underline">
          End call for everyone
        </button>
      )}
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
              <strong>{line.speaker}:</strong> {line.text}
            </li>
          ))}
        </ol>
      </section>
    </>
  );
}
