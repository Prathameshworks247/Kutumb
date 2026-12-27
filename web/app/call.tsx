"use client";

import { DisconnectReason, type Participant, type RemoteParticipant, type RemoteTrack, type RemoteTrackPublication, Room, RoomEvent, Track, TrackEvent } from "livekit-client";
import { type FormEvent, useCallback, useEffect, useRef, useState } from "react";
import { currentHost, readCallState } from "@/lib/host";
import { shouldHear } from "@/lib/should-hear";
import { api } from "@/lib/api";
import { type Keepsake, meet, newKeepsake, weave } from "@/lib/keepsake";
import { VoiceMeter } from "@/lib/voice-meter";
import { CallScreen, type Line } from "./call-screen";
import type { Spots } from "./india-world";
import { KeepsakeDialog } from "./keepsake";
import { LanguageSelect } from "./language-select";

type Status = "idle" | "translating" | "paused";

const person = (p: Participant) => ({ identity: p.identity, bubble: p.attributes.bubble, isAgent: p.isAgent });

type Portraits = Record<string, string | null>;
type FamilyCallProps = {
  title: string;
  familyId: string;
  /** Names of who is in the call now, empty if there is none. */
  live: string[];
  /** The shape of each relative's voice, by their id. */
  portraits: Portraits;
  /** Where everyone is on the map, for the way into the call. */
  spots: { current: Spots };
  /** Tells the page whether you are in the call. */
  onChange: (inCall: boolean) => void;
};

/** Starts or joins a family's call, then shows it. */
export function FamilyCall({ title, familyId, live, portraits, spots, onChange }: FamilyCallProps) {
  const [call, setCall] = useState<{ room: Room; token: string; origins: Spots } | null>(null);
  const [keepsake, setKeepsake] = useState<Keepsake | null>(null);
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
      setCall({ room: next, token: answer.token, origins: { ...spots.current } });
      onChange(true);
    } catch (problem) {
      setError((problem as Error).message);
    } finally {
      setJoining(false);
    }
  }

  const end = useCallback((reason: DisconnectReason | undefined, made: Keepsake) => {
    setCall(null);
    if (made.said.length > 0) setKeepsake({ ...made, ended: Date.now() });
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

  if (call) return <Call title={title} room={call.room} token={call.token} origins={call.origins} portraits={portraits} onEnd={end} />;
  return (
    <>
    {keepsake && <KeepsakeDialog keepsake={keepsake} onClose={() => setKeepsake(null)} />}
    <form onSubmit={join} className="card flex flex-col gap-4">
      {error && <p role="alert" className="problem">{error}</p>}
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
      <button disabled={joining} className="button">
        {joining ? "Joining…" : live.length > 0 ? "Join call" : "Start call"}
      </button>
    </form>
    </>
  );
}

type CallProps = { title: string; room: Room; token: string; origins: Spots; portraits: Portraits; onEnd: (reason: DisconnectReason | undefined, keepsake: Keepsake) => void };

function Call({ title, room, token, origins, portraits, onEnd }: CallProps) {
  const [meter] = useState(() => new VoiceMeter());
  const [keepsake] = useState(() => newKeepsake(title));
  const [, redraw] = useState(0);
  const [lines, setLines] = useState<Line[]>([]);
  const [status, setStatus] = useState<Record<string, Status>>({});
  const [error, setError] = useState("");
  const audio = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const holder = audio.current;
    const heard = new Set<string>();
    const here = () => [room.localParticipant, ...room.remoteParticipants.values()].filter((p) => !p.isAgent);
    const update = () => {
      for (const participant of room.remoteParticipants.values()) {
        for (const publication of participant.trackPublications.values()) {
          const wanted = shouldHear(person(room.localParticipant), person(participant), publication.trackName);
          if (publication.isDesired !== wanted) publication.setSubscribed(wanted);
        }
      }
      meet(keepsake, here().map((p) => ({ identity: p.identity, name: p.name || "Someone", bubble: p.attributes.bubble })));
      const mine = room.localParticipant.getTrackPublication(Track.Source.Microphone)?.track;
      if (mine) meter.listen(room.localParticipant.identity, mine.mediaStreamTrack);
      redraw((n) => n + 1);
    };
    // Waiting people may not speak. The mic opens once, when the host places them; after that, mute is theirs.
    const openMic = () => {
      const me = room.localParticipant;
      if (!me.permissions?.canPublish || me.getTrackPublication(Track.Source.Microphone)) return;
      me.setMicrophoneEnabled(true).catch(() => setError("Allow the microphone for this page, then unmute."));
    };
    const play = (track: RemoteTrack, publication: RemoteTrackPublication, from: RemoteParticipant) => {
      if (track.kind !== Track.Kind.Audio) return;
      holder?.append(track.attach());
      // By the time TrackUnsubscribed fires, LiveKit has already let go of the element.
      track.on(TrackEvent.ElementDetached, (element) => {
        element.remove();
        meter.forget(track.mediaStreamTrack);
      });
      meter.listen(/^tr:(.+):[^:]+$/.exec(publication.trackName)?.[1] ?? from.identity, track.mediaStreamTrack);
    };
    const receive = (payload: Uint8Array, _from: unknown, _kind: unknown, topic?: string) => {
      const message = JSON.parse(new TextDecoder().decode(payload));
      if (topic === "transcript") {
        // Looked up now, because they may have left by the time this is drawn again.
        const speaker = room.getParticipantByIdentity(message.speakerId)?.name ?? "Someone";
        setLines((old) => [...old, { id: message.utteranceId, speaker, lang: message.lang, text: message.text }]);
        if (!heard.has(message.utteranceId)) {
          heard.add(message.utteranceId);
          weave(keepsake, message.speakerId, here().map((p) => p.identity), message.text.length);
        }
      }
      if (topic === "status") setStatus((old) => ({ ...old, [message.speakerId]: message.state }));
    };
    const finish = (reason?: DisconnectReason) => onEnd(reason, keepsake);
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
    room.on(RoomEvent.DataReceived, receive);
    room.on(RoomEvent.Disconnected, finish);
    room.on(RoomEvent.ParticipantPermissionsChanged, openMic);
    update();
    openMic();
    return () => {
      for (const change of changes) room.off(change, update);
      room.off(RoomEvent.TrackSubscribed, play);
      room.off(RoomEvent.DataReceived, receive);
      room.off(RoomEvent.Disconnected, finish);
      room.off(RoomEvent.ParticipantPermissionsChanged, openMic);
      meter.close();
    };
  }, [room, onEnd, meter, keepsake]);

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
    try {
      await api(`/api/call/${action}`, { method: "POST", body: JSON.stringify({ token, ...details }) });
      return true;
    } catch (problem) {
      setError((problem as Error).message);
      return false;
    }
  }

  return (
    <>
      <div ref={audio} hidden />
      <CallScreen
        title={title}
        people={people.map((p) => ({
          identity: p.identity,
          name: p.name || "Someone",
          portrait: portraits[p.identity],
          bubble: p.attributes.bubble,
          isMe: p === me,
          isHost: p.identity === host,
          isSpeaking: p.isSpeaking,
          isMuted: !p.isMicrophoneEnabled,
          isTranslating: status[p.identity] === "translating",
        }))}
        lines={lines}
        origins={origins}
        loudness={(identity) => meter.level(identity)}
        onMove={host === me.identity ? (identity, bubble) => asHost("move", { identity, bubble }) : undefined}
        onMute={() => me.setMicrophoneEnabled(!me.isMicrophoneEnabled).then(() => setError(""), () => setError("Allow the microphone for this page, then unmute."))}
        onLeave={() => room.disconnect()}
        onEnd={host === me.identity ? () => asHost("end") : undefined}
      >
        {error && <p role="alert" className="problem">{error}</p>}
        {!translatorHere && (
          <p role="status" className="notice">Translation isn&apos;t running. You can still hear people who share your language.</p>
        )}
        {people.some((p) => status[p.identity] === "paused") && (
          <p role="alert" className="notice">Translation is paused: the Sarvam account is out of credit or over its limit.</p>
        )}
        {!room.canPlaybackAudio && <button onClick={() => room.startAudio()} className="control self-center">Turn on sound</button>}
      </CallScreen>
    </>
  );
}
