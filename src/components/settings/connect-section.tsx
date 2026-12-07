"use client";

import { useSyncExternalStore } from "react";
import { CopyField } from "@/components/ui/copy-field";

/** The origin never changes while the page is open, so there is nothing to subscribe to. */
const noSubscribe = () => () => {};

/**
 * Values the user may want to copy: the address of this app and the email they sign in with.
 * The server snapshot is empty, so the server and the first client render match and the real origin
 * appears on the client.
 */
export function ConnectSection({ email }: { email: string }) {
  const origin = useSyncExternalStore(
    noSubscribe,
    () => window.location.origin,
    () => "",
  );

  return (
    <div className="space-y-4">
      <CopyField label="App address" value={origin || " "} />
      <CopyField label="Sign-in email" value={email} />
    </div>
  );
}
