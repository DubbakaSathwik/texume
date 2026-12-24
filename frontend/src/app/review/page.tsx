import type { Metadata } from "next";
import { Review } from "@/screens/ats-review";

export const metadata: Metadata = { title: "ATS score" };

export default function Page() {
  return <Review />;
}
