import type { Metadata } from "next";

export const metadata: Metadata = { title: "Privacy | Kutumb" };

export default function PrivacyPage() {
  return (
    <article className="flex flex-col gap-4 pt-6 [&_h2]:pt-4">
      <h2>What Kutumb knows about you</h2>
      <p>Kutumb is a hackathon project. It keeps only what a translated family call needs, has no ads, and sells nothing.</p>
      <h2>What we keep</h2>
      <ul className="flex list-disc flex-col gap-2 pl-5">
        <li>How you sign in: your phone number, or the name, email address and picture your Google account shares.</li>
        <li>The name your family calls you, your hometown if you pick one, and the families you are in.</li>
        <li>The recording you make of your voice, a computer copy of that voice, and when you agreed to it.</li>
        <li>The shape your voice made as you recorded, which is your picture. It is 192 numbers, too coarse to hear or copy you from.</li>
      </ul>
      <p>Relatives in your families see your name, picture and hometown. They can&apos;t download your recording or your voice.</p>
      <h2>What happens in a call</h2>
      <p>
        What you say is turned into text, translated, and spoken in the copy of your voice, as you speak. Kutumb
        doesn&apos;t record calls or save what was said. The transcript is on your screen only, and is gone when you leave.
      </p>
      <h2>Who helps us do it</h2>
      <ul className="flex list-disc flex-col gap-2 pl-5">
        <li>Sarvam AI makes the copy of your voice, and turns speech into text, translations and new speech.</li>
        <li>LiveKit carries the call.</li>
        <li>Supabase stores your account and recording.</li>
        <li>Vercel runs this website.</li>
        <li>Google, if you sign in with it.</li>
      </ul>
      <p>Each handles your data under its own privacy policy.</p>
      <h2>Deleting it</h2>
      <p>
        Sign in and choose &ldquo;Delete my voice and account&rdquo; under your families. It deletes your voice, your
        recording and your account straight away. Copies in our providers&apos; backups can take longer to go.
      </p>
    </article>
  );
}
