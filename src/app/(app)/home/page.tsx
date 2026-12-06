import type { Metadata } from "next";
import { HomeView } from "@/components/dashboard/home-view";

export const metadata: Metadata = { title: "Home" };

export default function Page() {
  return <HomeView />;
}
