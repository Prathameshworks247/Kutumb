"use client";

import { useEffect, useRef, useState } from "react";
import { drawKeepsake, type Keepsake } from "@/lib/keepsake";

/** Opens after a call with a picture of it to save or share. The picture is made here and sent nowhere. */
export function KeepsakeDialog({ keepsake, onClose }: { keepsake: Keepsake; onClose: () => void }) {
  const dialog = useRef<HTMLDialogElement>(null);
  const canvas = useRef<HTMLCanvasElement>(null);
  const [picture, setPicture] = useState<{ url: string; file: File }>();

  useEffect(() => {
    let url = "";
    let gone = false;
    dialog.current?.showModal();
    void drawKeepsake(canvas.current!, keepsake).then(() => canvas.current?.toBlob((blob) => {
      if (!blob || gone) return;
      url = URL.createObjectURL(blob);
      setPicture({ url, file: new File([blob], "kutumb-call.png", { type: "image/png" }) });
    }));
    return () => {
      gone = true;
      URL.revokeObjectURL(url);
    };
  }, [keepsake]);

  const canShare = picture && typeof navigator.canShare === "function" && navigator.canShare({ files: [picture.file] });
  return (
    <dialog ref={dialog} onClose={onClose} aria-labelledby="keepsake-title" className="sheet keepsake">
      <h2 id="keepsake-title">Your call, woven</h2>
      <p className="mt-1 text-base text-muted">Each thread is something one of you said. The words aren&apos;t kept.</p>
      <canvas ref={canvas} role="img" aria-label="Threads between everyone on the call" className="mx-auto mt-4 max-h-[58dvh] max-w-full rounded-xl" />
      <div className="mt-5 flex flex-wrap items-center gap-3">
        {canShare && (
          <button onClick={() => navigator.share({ files: [picture.file] }).catch(() => {})} className="button">Share</button>
        )}
        {picture && <a href={picture.url} download="kutumb-call.png" className={canShare ? "button-quiet" : "button"}>Save picture</a>}
        <button onClick={() => dialog.current?.close()} className="link px-3">Close</button>
      </div>
    </dialog>
  );
}
