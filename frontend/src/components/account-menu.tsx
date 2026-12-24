"use client";

import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import type { Me } from "@/lib/api";
import { useSession } from "@/lib/session";

const item =
  "flex min-h-44 w-full items-center rounded-[9px] px-12 text-left text-[15px] font-semibold text-ink no-underline hover:bg-cream";

export const initials = (name: string) => {
  const words = name.trim().split(/\s+/).filter(Boolean);
  const picked = words.length > 1 ? [words[0], words.at(-1)] : words;
  return picked.map((word) => [...(word ?? "")][0]?.toUpperCase() ?? "").join("");
};

export function AccountMenu({ me }: { me: Me }) {
  const { signOut } = useSession();
  const [open, setOpen] = useState(false);
  const holder = useRef<HTMLDivElement>(null);
  const opener = useRef<HTMLButtonElement>(null);

  useEffect(() => {
    if (!open) return;
    const away = (event: Event) => {
      if (!holder.current?.contains(event.target as Node)) setOpen(false);
    };
    const key = (event: KeyboardEvent) => {
      if (event.key !== "Escape") return;
      setOpen(false);
      opener.current?.focus();
    };
    document.addEventListener("pointerdown", away);
    document.addEventListener("focusin", away);
    document.addEventListener("keydown", key);
    return () => {
      document.removeEventListener("pointerdown", away);
      document.removeEventListener("focusin", away);
      document.removeEventListener("keydown", key);
    };
  }, [open]);

  const name = me.profile?.profile_name ?? me.email;
  return (
    <div ref={holder} className="relative">
      <button
        ref={opener}
        type="button"
        aria-expanded={open}
        onClick={() => setOpen(!open)}
        className="btn inline-flex min-h-48 items-center gap-10 px-8 text-[15px] font-semibold"
      >
        <span
          aria-hidden
          className="inline-flex size-30 flex-none items-center justify-center rounded-full bg-mauve text-[13px]"
        >
          {initials(me.profile?.full_name ?? me.email)}
        </span>
        <span className="max-w-140 truncate">
          <span className="sr-only">Account, </span>
          {name}
        </span>
      </button>
      {open && (
        <div className="pop absolute top-full right-0 z-20 mt-6 w-250 rounded-[16px] bg-ground p-10 shadow-panel">
          <p className="px-12 pt-6 pb-8 text-[14px] leading-[1.4] text-muted">
            <span className="block truncate">{me.email}</span>
            {me.ai_actions_left} of {me.ai_actions_per_day} AI actions left today
          </p>
          <Link href="/create-profile" className={item}>
            Edit profile
          </Link>
          <Link href="/history" className={item}>
            History
          </Link>
          <button type="button" className={item} onClick={() => void signOut()}>
            Sign out
          </button>
        </div>
      )}
    </div>
  );
}
