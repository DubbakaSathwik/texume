import type { Metadata } from "next";
import { CreateProfile } from "@/screens/create-profile";

export const metadata: Metadata = { title: "Your profile" };

export default function Page() {
  return <CreateProfile />;
}
