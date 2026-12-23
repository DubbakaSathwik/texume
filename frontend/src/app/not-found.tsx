import { ButtonLink, Wordmark } from "@/components/ui";

export default function NotFound() {
  return (
    <main className="mx-auto flex min-h-dvh max-w-460 flex-col items-start justify-center gap-18 px-24">
      <Wordmark />
      <h1 className="text-[30px] font-semibold tracking-[-0.035em]">This page does not exist</h1>
      <ButtonLink look="gold" href="/">
        Go to the start
      </ButtonLink>
    </main>
  );
}
