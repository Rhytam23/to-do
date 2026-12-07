import type { Metadata } from "next";
import { NeedsAttentionView } from "@/components/dashboard/needs-attention-view";

export const metadata: Metadata = { title: "Needs attention" };

export default function Page() {
  return <NeedsAttentionView />;
}
