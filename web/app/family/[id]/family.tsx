"use client";

import Link from "next/link";
import { useCallback, useEffect, useRef, useState } from "react";
import { FamilyCall } from "@/app/call";
import { HometownSelect } from "@/app/india-map";
import { IndiaWorld, type Spots } from "@/app/india-world";
import { NewYear } from "@/app/new-year";
import { api } from "@/lib/api";
import { supabase } from "@/lib/supabase";

type Details = {
  name: string;
  created_by: string;
  family_members: { user_id: string; profiles: { name: string; hometown: string | null; portrait: string | null } }[];
};

const REFRESH_MS = 5000;

/** Members, the invite link, and the family's call. */
export function Family({ id }: { id: string }) {
  const [family, setFamily] = useState<Details | null>(); // null if it isn't yours or doesn't exist
  const [me, setMe] = useState<string>();
  const [live, setLive] = useState<string[]>();
  const [inCall, setInCall] = useState(false);
  const [dived, setDived] = useState(false); // the map stays until the call has risen out of it
  const spots = useRef<Spots>({});
  const [invite, setInvite] = useState("");
  const [error, setError] = useState("");

  const refresh = useCallback(async () => {
    const [details, session, call] = await Promise.all([
      supabase().from("families").select("name, created_by, family_members(user_id, profiles(name, hometown, portrait))").eq("id", id).maybeSingle<Details>(),
      supabase().auth.getSession(),
      api(`/api/families/${id}/call`).catch(() => null),
    ]);
    setMe(session.data.session?.user.id);
    if (!details.error) setFamily(details.data);
    else if (details.error.code === "22P02") setFamily(null); // the address isn't a family id
    if (call) setLive(call.people);
    setError(details.error || !call ? "Couldn't check for a call. Trying again…" : "");
  }, [id]);

  useEffect(() => {
    if (inCall || family === null) return;
    const check = () => { if (!document.hidden) void refresh(); };
    check();
    const timer = setInterval(check, REFRESH_MS);
    document.addEventListener("visibilitychange", check);
    return () => {
      clearInterval(timer);
      document.removeEventListener("visibilitychange", check);
    };
  }, [refresh, inCall, family === null]); // eslint-disable-line react-hooks/exhaustive-deps

  const changeCall = useCallback((now: boolean) => {
    setInCall(now);
    setDived(false);
  }, []);
  useEffect(() => {
    if (!inCall) return;
    const timer = setTimeout(() => setDived(true), 2600);
    return () => clearTimeout(timer);
  }, [inCall]);

  async function saveHometown(hometown: string | null) {
    const { error } = await supabase().from("profiles").update({ hometown }).eq("id", me);
    if (error) return setError(`Couldn't save your hometown. ${error.message}`);
    await refresh();
  }

  async function makeInvite() {
    const { data, error } = await supabase().rpc("create_invite", { family: id });
    if (error) return setError(`Couldn't make an invite link. ${error.message}`);
    const url = `${location.origin}/invite/${data}`;
    setInvite(url);
    // The link stays on screen, so it doesn't matter if they cancel or the browser can't share.
    if (navigator.share) await navigator.share({ title: "Join our family on Kutumb", url }).catch(() => {});
  }

  if (family === null) {
    return (
      <>
        <p role="alert" className="problem">You aren&apos;t in this family. Ask a relative for an invite link.</p>
        <Link href="/" className="link">Your families</Link>
      </>
    );
  }
  if (!family) return error ? <p role="alert">{error}</p> : <p role="status">Loading…</p>;

  return (
    <>
      {!inCall && <Link href="/" className="link world-link self-start">Your families</Link>}
      {!inCall && <div><h2 className="world-title">{family.name}</h2><NewYear /></div>}
      {!(inCall && dived) && (
        <IndiaWorld
          diving={inCall}
          spots={spots}
          people={family.family_members.map(({ user_id, profiles }) => ({
            id: user_id,
            ...profiles,
            isMe: user_id === me,
            // shortcut: matched by name, so two relatives called the same both light up. Send ids if that happens.
            inCall: live?.includes(profiles.name) ?? false,
          }))}
        />
      )}
      {error && !inCall && <p role="alert" className="problem">{error}</p>}
      {live && <FamilyCall title={family.name} familyId={id} live={live} portraits={Object.fromEntries(family.family_members.map((m) => [m.user_id, m.profiles.portrait]))} spots={spots} onChange={changeCall} />}
      {!inCall && (
        <section aria-labelledby="members" className="card flex flex-col gap-4">
          <h3 id="members">Members</h3>
          <ul className="flex flex-col gap-1">
            {family.family_members.map(({ user_id, profiles }) => (
              <li key={user_id} className="flex justify-between gap-4">
                <span>{profiles.name}{user_id === me && " (you)"}</span>
                <span className="text-muted">{profiles.hometown}</span>
              </li>
            ))}
          </ul>
          <HometownSelect value={family.family_members.find((m) => m.user_id === me)?.profiles.hometown ?? null} onChange={saveHometown} />
          {family.created_by === me && (
            <button onClick={makeInvite} className="button-quiet">Invite someone</button>
          )}
          {invite && (
            <label className="flex flex-col gap-1">
              Send this link to your relative. Anyone who has it can join for 7 days.
              <input readOnly value={invite} onFocus={(event) => event.target.select()} className="field" />
            </label>
          )}
        </section>
      )}
    </>
  );
}
