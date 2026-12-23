"use client";

import { Button, Problem, Wordmark } from "@/components/ui";

export default function ScreenError({ reset }: { reset: () => void }) {
  return (
    <main className="mx-auto flex min-h-dvh max-w-460 flex-col justify-center gap-18 px-24">
      <Wordmark />
      <Problem action={<Button onClick={reset}>Try again</Button>}>
        Something went wrong on this page. Your saved work is safe.
      </Problem>
    </main>
  );
}
