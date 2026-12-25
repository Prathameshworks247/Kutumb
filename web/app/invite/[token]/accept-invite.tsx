"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { supabase } from "@/lib/supabase";

/** Joins the family the link belongs to, then opens its page. Joining twice does nothing. */
export function AcceptInvite({ token }: { token: string }) {
  const router = useRouter();
  const [error, setError] = useState("");

  useEffect(() => {
    supabase().rpc("accept_invite", { invite: token }).then(({ data, error }) => {
      if (!error) router.replace(`/family/${data}`);
      // P0001 is our own message. Anything else is a mangled link or a lost connection.
      else setError(error.code === "P0001" ? error.message : "This invite link didn't work. Check it, or ask for a new one.");
    });
  }, [token, router]);

  if (!error) return <p role="status">Joining the family…</p>;
  return (
    <>
      <p role="alert" className="rounded bg-red-100 p-3 text-red-900">{error}</p>
      <Link href="/" className="underline">Your families</Link>
    </>
  );
}
