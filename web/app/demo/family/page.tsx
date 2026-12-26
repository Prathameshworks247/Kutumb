import type { Metadata } from "next";
import { DemoFamily } from "./demo-family";

export const metadata: Metadata = { title: "Demo family | Kutumb" };

export default function DemoFamilyPage() {
  return <DemoFamily />;
}
