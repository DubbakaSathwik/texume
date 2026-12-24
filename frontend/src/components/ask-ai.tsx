"use client";

import { useEffect, useRef, useState, type FormEvent } from "react";
import type { Ask } from "@/lib/api";
import { Dialog } from "./dialog";
import { Flags } from "./flags";
import { Close } from "./icons";
import { Button, iconButton, Problem, WaitingBar } from "./ui";

export type Message =
  | { who: "you"; text: string }
  | {
      who: "ai";
      text: string;
      answer: Ask;
      /** The revision that the answer was written for */
      base: number;
      state: "none" | "offered" | "applied" | "declined";
    };

const IDEAS = [
  "What can I improve?",
  "Make my points stronger",
  "Fit it on one page",
  "Fix spelling and grammar",
];

type Props = {
  messages: Message[];
  thinking: boolean;
  failure: string;
  hasError: boolean;
  left: number;
  locked: boolean;
  onAsk: (text: string) => void;
  onApply: (index: number) => void;
  onDecline: (index: number) => void;
  onClose: () => void;
};

/** Beside the preview on wide screens, over the page on smaller ones. */
export function AskAi({ beside, ...props }: Props & { beside: boolean }) {
  if (!beside)
    return (
      <Dialog title="AI help" onClose={props.onClose}>
        <Talk {...props} beside={beside} />
      </Dialog>
    );
  return (
    <aside
      aria-label="AI help"
      onKeyDown={(event) => event.key === "Escape" && props.onClose()}
      className="flex w-380 flex-none flex-col gap-14 bg-ground px-24 pt-10 pb-24"
    >
      <div className="-mr-12 flex items-center justify-between">
        <h2 className="text-[21px] font-semibold tracking-[-0.02em]">AI help</h2>
        <button
          type="button"
          aria-label="Close AI help"
          onClick={props.onClose}
          className={iconButton}
        >
          <Close />
        </button>
      </div>
      <Talk {...props} beside={beside} />
    </aside>
  );
}

function Talk({
  messages,
  thinking,
  failure,
  hasError,
  left,
  locked,
  onAsk,
  onApply,
  onDecline,
  beside,
}: Props & { beside: boolean }) {
  const [text, setText] = useState("");
  const box = useRef<HTMLTextAreaElement>(null);
  const end = useRef<HTMLDivElement>(null);
  const canAsk = !thinking && !locked && left > 0;
  const ideas = hasError ? ["Explain the error and fix it", ...IDEAS] : IDEAS;

  useEffect(() => {
    if (beside) box.current?.focus(); // on phones this would open the keyboard over the panel
  }, [beside]);
  useEffect(() => {
    if (messages.length) end.current?.scrollIntoView({ block: "nearest" });
  }, [messages, thinking, failure]);

  const send = (event?: FormEvent) => {
    event?.preventDefault();
    if (!text.trim() || !canAsk) return;
    onAsk(text.trim());
    setText("");
  };

  return (
    <>
      <div
        role="region"
        aria-label="Messages"
        tabIndex={0} // so the arrow keys can scroll it
        className={`flex flex-col gap-14 ${beside ? "min-h-0 flex-1 overflow-y-auto" : ""}`}
      >
        {messages.length === 0 && (
          <p className="text-[15px] leading-[1.5] text-muted">
            Ask a question, or say what to change. You see every change before it is made.
          </p>
        )}
        <ol aria-label="Conversation" className="flex flex-col gap-14 text-[15px] leading-[1.5]">
          {messages.map((message, i) =>
            message.who === "you" ? (
              <li
                key={i}
                className="ml-auto max-w-[88%] rounded-[12px] bg-cream px-14 py-10 wrap-anywhere"
              >
                {message.text}
              </li>
            ) : (
              <li key={i} className="flex flex-col gap-10">
                <p className="wrap-anywhere whitespace-pre-line">{message.text}</p>
                {message.answer.changes.length > 0 && (
                  <Offer
                    message={message}
                    locked={locked || thinking}
                    onApply={() => onApply(i)}
                    onDecline={() => onDecline(i)}
                  />
                )}
              </li>
            ),
          )}
        </ol>
        <div role="status">
          {thinking && (
            <span className="flex flex-col gap-8 text-[15px]">
              Thinking. This can take up to a minute.
              <WaitingBar />
            </span>
          )}
        </div>
        {failure && <Problem>{failure}</Problem>}
        <div ref={end} />
      </div>

      <div className="mt-auto flex flex-col gap-10">
        {(messages.length === 0 || hasError) && (
          <div className="flex flex-wrap gap-8">
            {ideas.map((idea) => (
              <button
                key={idea}
                type="button"
                disabled={!canAsk}
                onClick={() => onAsk(idea)}
                className="btn min-h-44 rounded-[11px] bg-cream px-13 text-[14px] font-medium disabled:opacity-60"
              >
                {idea}
              </button>
            ))}
          </div>
        )}
        <form onSubmit={send} className="flex flex-col gap-10">
          <textarea
            ref={box}
            aria-label="Ask AI for help or a change"
            rows={3}
            maxLength={1000}
            value={text}
            placeholder="For example: move Education above Projects"
            onChange={(event) => setText(event.target.value)}
            onKeyDown={(event) => {
              if (event.key === "Enter" && !event.shiftKey && !event.nativeEvent.isComposing)
                send(event);
            }}
            className="field w-full resize-y rounded-[11px] border-[1.5px] border-hairline bg-paper px-14 py-11 text-[16px] leading-[1.45] placeholder:text-muted"
          />
          <div className="flex items-center justify-between gap-12">
            <span className="text-[13px] text-muted">
              {left < 1 ? "No AI actions left today" : `${left} AI actions left today`}
            </span>
            <Button look="gold" type="submit" disabled={!canAsk || !text.trim()}>
              Ask AI
            </Button>
          </div>
        </form>
      </div>
    </>
  );
}

function Offer({
  message: { answer, state },
  locked,
  onApply,
  onDecline,
}: {
  message: Extract<Message, { who: "ai" }>;
  locked: boolean;
  onApply: () => void;
  onDecline: () => void;
}) {
  const count = answer.changes.length;
  return (
    <div className="flex flex-col gap-12 rounded-[12px] bg-cream p-14">
      <details open={count <= 3}>
        <summary className="min-h-32 text-[14px] font-semibold">
          {count === 1 ? "One change" : `${count} changes`}
          {answer.pages !== null &&
            `, ${answer.pages} ${answer.pages === 1 ? "page" : "pages"} afterwards`}
        </summary>
        <ul className="flex flex-col gap-10 pt-6 font-code text-[12.5px] leading-[1.6]">
          {answer.changes.map((change, i) => (
            <li key={i} className="overflow-hidden rounded-[8px]">
              <del className="block bg-paper px-10 py-6 wrap-anywhere whitespace-pre-wrap text-muted">
                <span className="sr-only">Old: </span>
                {change.old}
              </del>
              <ins className="block bg-highlight px-10 py-6 wrap-anywhere whitespace-pre-wrap no-underline">
                <span className="sr-only">New: </span>
                {change.new || "(removed)"}
              </ins>
            </li>
          ))}
        </ul>
      </details>
      {answer.flags.length > 0 && (
        <Flags flags={answer.flags} title="Not in your details. Is it true?" />
      )}
      {state === "offered" ? (
        <div className="flex flex-wrap gap-8">
          <Button look="dark" disabled={locked} onClick={onApply}>
            Apply
          </Button>
          <Button className="bg-paper" disabled={locked} onClick={onDecline}>
            No thanks
          </Button>
        </div>
      ) : (
        <p className="text-[14px] font-semibold">
          {state === "applied" ? "Applied" : "Not applied"}
        </p>
      )}
    </div>
  );
}
