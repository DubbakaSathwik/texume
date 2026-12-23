import type { Metadata } from "next";
import { Editor } from "@/screens/editor";

export const metadata: Metadata = { title: "Editor" };

export default function Page() {
  return <Editor />;
}
