import type { Metadata } from "next";
import { MyDetails } from "@/screens/my-details";

export const metadata: Metadata = { title: "My details" };

export default function Page() {
  return <MyDetails />;
}
