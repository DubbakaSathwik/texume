import type { Metadata } from "next";
import { Templates } from "@/screens/templates";

export const metadata: Metadata = { title: "Templates" };

export default function Page() {
  return <Templates />;
}
