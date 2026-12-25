import { Suspense } from "react";
import { Account } from "@/app/account";
import { Family } from "./family";

export default function FamilyPage({ params }: PageProps<"/family/[id]">) {
  return (
    <Suspense fallback={<p role="status">Loading…</p>}>
      {params.then(({ id }) => <Account><Family key={id} id={id} /></Account>)}
    </Suspense>
  );
}
