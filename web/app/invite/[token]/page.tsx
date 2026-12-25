import { Suspense } from "react";
import { Account } from "@/app/account";
import { AcceptInvite } from "./accept-invite";

export default function InvitePage({ params }: PageProps<"/invite/[token]">) {
  return (
    <Suspense fallback={<p role="status">Loading…</p>}>
      {params.then(({ token }) => <Account><AcceptInvite token={token} /></Account>)}
    </Suspense>
  );
}
