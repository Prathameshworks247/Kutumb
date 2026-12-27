"use client";

import { useRef, useState } from "react";
import { api } from "@/lib/api";
import { supabase } from "@/lib/supabase";

/** Asks once more, then deletes the account and signs out. */
export function DeleteAccount() {
  const dialog = useRef<HTMLDialogElement>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  async function remove() {
    setBusy(true);
    setError("");
    try {
      await api("/api/account", { method: "DELETE" });
      await supabase().auth.signOut({ scope: "local" });
    } catch (problem) {
      setError((problem as Error).message);
      setBusy(false);
    }
  }

  return (
    <>
      <button onClick={() => dialog.current?.showModal()} className="link self-start">Delete my voice and account</button>
      <dialog ref={dialog} aria-labelledby="delete-title" className="sheet">
        <h2 id="delete-title">Delete your account?</h2>
        <p className="mt-3">
          This deletes your voice, your recording, your name and your hometown. Families you created are deleted for
          everyone in them. It can&apos;t be undone.
        </p>
        {error && <p role="alert" className="problem mt-4">{error}</p>}
        <div className="mt-6 flex flex-wrap gap-3">
          <button onClick={remove} disabled={busy} className="button-stop">{busy ? "Deleting…" : "Delete everything"}</button>
          <button onClick={() => dialog.current?.close()} disabled={busy} className="button-quiet">Keep my account</button>
        </div>
      </dialog>
    </>
  );
}
