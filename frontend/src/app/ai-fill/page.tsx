import type { Metadata } from "next";
import { AiFill } from "@/screens/ai-fill";

export const metadata: Metadata = { title: "AI fill" };

export default function Page() {
  return <AiFill />;
}
