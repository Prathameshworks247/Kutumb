"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { type FormEvent, useEffect, useState } from "react";
import { isName } from "@/lib/name";
import { supabase } from "@/lib/supabase";
import { DeleteAccount } from "./delete-account";
import { RecordVoice } from "./record-voice";

/** Your families, a form to add one, and a way to redo your voice. */
export function Families() {
  const router = useRouter();
  const [families, setFamilies] = useState<{ id: string; name: string }[]>();
  const [error, setError] = useState("");
  const [recording, setRecording] = useState(false);

  useEffect(() => {
    supabase().from("families").select("id, name").order("name").then(({ data, error }) => {
      if (error) setError("Couldn't load your families. Check your internet and reload the page.");
      else setFamilies(data);
    });
  }, []);

  async function create(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const name = String(new FormData(event.currentTarget).get("name")).trim();
    if (!isName(name)) return setError("Use up to 30 letters or numbers.");
    const { data, error } = await supabase().rpc("create_family", { family_name: name });
    if (error) setError(`Couldn't create the family. ${error.message}`);
    else router.push(`/family/${data}`);
  }

  if (recording) return <RecordVoice onSaved={() => setRecording(false)} />;
  return (
    <>
      {error && <p role="alert" className="problem">{error}</p>}
      <section aria-labelledby="families" className="flex flex-col gap-3">
        <h2 id="families">Your families</h2>
        {families?.length === 0 && <p>None yet. Create one, or open an invite link from a relative.</p>}
        <ul className="flex flex-col gap-3">
          {families?.map((family) => (
            <li key={family.id}>
              <Link href={`/family/${family.id}`} className="card block font-display text-2xl transition-colors hover:border-indigo">{family.name}</Link>
            </li>
          ))}
        </ul>
      </section>
      <form onSubmit={create} className="card flex flex-col gap-4">
        <label className="flex flex-col gap-1">
          New family name
          <input name="name" required maxLength={30} className="field" />
        </label>
        <button className="button">Create family</button>
      </form>
      <button onClick={() => setRecording(true)} className="link self-start">Record my voice again</button>
      <DeleteAccount />
    </>
  );
}
