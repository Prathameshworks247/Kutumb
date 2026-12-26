import type { Metadata } from "next";
import { Demo } from "./demo";

export const metadata: Metadata = { title: "Kutumb demo" };

export default function DemoPage() {
  return <Demo />;
}
