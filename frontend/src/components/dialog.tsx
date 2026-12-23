"use client";

import { useEffect, useId, useRef, type ReactNode } from "react";
import { Close } from "./icons";
import { iconButton } from "./ui";

/** A panel over the page: a bottom sheet on phones, a centred card on wider screens. */
export function Dialog({
  title,
  onClose,
  wide = false,
  children,
}: {
  title: string;
  onClose: () => void;
  wide?: boolean;
  children: ReactNode;
}) {
  const ref = useRef<HTMLDialogElement>(null);
  const id = useId();

  useEffect(() => {
    const dialog = ref.current;
    dialog?.showModal(); // the browser keeps focus inside and returns it afterwards
    return () => dialog?.close();
  }, []);

  return (
    <dialog
      ref={ref}
      aria-labelledby={id}
      onCancel={(event) => {
        event.preventDefault();
        onClose();
      }}
      onClick={(event) => event.target === ref.current && onClose()}
      className={`fixed inset-x-0 top-auto bottom-0 m-0 max-h-[92dvh] w-full max-w-none overflow-y-auto rounded-t-[20px] bg-ground p-0 text-ink shadow-panel backdrop:bg-ink/45 web:inset-0 web:m-auto web:h-fit web:rounded-[16px] ${
        wide ? "web:w-[min(900px,calc(100%-48px))]" : "web:w-440"
      }`}
    >
      <div className="flex flex-col gap-14 px-24 pt-14 pb-28">
        <div className="-mr-12 flex items-center justify-between">
          <h2 id={id} className="text-[21px] font-semibold tracking-[-0.02em]">
            {title}
          </h2>
          <button type="button" aria-label="Close" onClick={onClose} className={iconButton}>
            <Close />
          </button>
        </div>
        {children}
      </div>
    </dialog>
  );
}
