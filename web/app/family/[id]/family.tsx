"use client";

import Link from "next/link";
import { useCallback, useEffect, useState } from "react";
import { FamilyCall } from "@/app/call";
import { api } from "@/lib/api";
import { supabase } from "@/lib/supabase";

type Details = {
  name: string;
  created_by: string;
  family_members: { user_id: string; profiles: { name: string } }[];
};

const REFRESH_MS = 5000;

/** Members, the invite link, and the family's call. */
export function Family({ id }: { id: string }) {
  const [family, setFamily] = useState<Details | null>(); // null if it isn't yours or doesn't exist
  const [me, setMe] = useState<string>();
  const [live, setLive] = useState<string[]>();
  const [inCall, setInCall] = useState(false);
  const [invite, setInvite] = useState("");
  const [error, setError] = useState("");

  const refresh = useCallback(async () => {
    const [details, session, call] = await Promise.all([
      supabase().from("families").select("name, created_by, family_members(user_id, profiles(name))").eq("id", id).maybeSingle<Details>(),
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
        <p role="alert" className="rounded bg-red-100 p-3 text-red-900">You aren&apos;t in this family. Ask a relative for an invite link.</p>
        <Link href="/" className="underline">Your families</Link>
      </>
    );
  }
  if (!family) return error ? <p role="alert">{error}</p> : <p role="status">Loading…</p>;

  return (
    <>
      {!inCall && <Link href="/" className="self-start underline">Your families</Link>}
      <h2 className="text-xl font-semibold">{family.name}</h2>
      {error && !inCall && <p role="alert" className="rounded bg-red-100 p-3 text-red-900">{error}</p>}
      {live && <FamilyCall familyId={id} live={live} onChange={setInCall} />}
      {!inCall && (
        <section aria-labelledby="members" className="flex flex-col gap-3">
          <h3 id="members" className="font-semibold">Members</h3>
          <ul className="flex flex-col gap-1">
            {family.family_members.map(({ user_id, profiles }) => (
              <li key={user_id}>{profiles.name}{user_id === me && " (you)"}</li>
            ))}
          </ul>
          {family.created_by === me && (
            <button onClick={makeInvite} className="rounded border-2 border-black p-3">Invite someone</button>
          )}
          {invite && (
            <label className="flex flex-col gap-1">
              Send this link to your relative. Anyone who has it can join for 7 days.
              <input readOnly value={invite} onFocus={(event) => event.target.select()} className="rounded border p-3" />
            </label>
          )}
        </section>
      )}
    </>
  );
}
