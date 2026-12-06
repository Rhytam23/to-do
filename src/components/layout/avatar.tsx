"use client";

import Image from "next/image";
import { useState } from "react";
import { isGoogleAvatarUrl } from "@/types/user";
import { initialsFor } from "./initials";

interface AvatarProps {
  name: string | null;
  email: string;
  avatarUrl: string | null;
  size?: number;
}

/** Profile photo when it is an allowed Google URL and loads; otherwise initials. */
export function Avatar({ name, email, avatarUrl, size = 32 }: AvatarProps) {
  const [failed, setFailed] = useState(false);
  const style = { width: size, height: size };

  if (avatarUrl && isGoogleAvatarUrl(avatarUrl) && !failed) {
    return (
      <Image
        src={avatarUrl}
        alt=""
        width={size}
        height={size}
        style={style}
        className="shrink-0 rounded-full object-cover"
        onError={() => setFailed(true)}
      />
    );
  }

  return (
    <span
      aria-hidden="true"
      style={style}
      className="flex shrink-0 select-none items-center justify-center rounded-full bg-accent-soft text-xs font-semibold text-accent"
    >
      {initialsFor(name, email)}
    </span>
  );
}
