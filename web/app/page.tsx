import { SignIn } from "./sign-in";

export default function Home() {
  return (
    <main className="mx-auto flex min-h-dvh w-full max-w-xl flex-col gap-6 p-6">
      <h1 className="text-2xl font-semibold">Kutumb</h1>
      <SignIn />
    </main>
  );
}
