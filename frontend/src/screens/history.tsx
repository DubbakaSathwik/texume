"use client";

import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { Suspense, useState } from "react";
import { Dialog } from "@/components/dialog";
import { Gate, LoadFailed, Loading } from "@/components/gate";
import { ArrowLeft } from "@/components/icons";
import { PdfView } from "@/components/pdf-view";
import { Button, ButtonLink, iconButton, Problem, textLink, WaitingBar } from "@/components/ui";
import { ago } from "@/lib/ago";
import { api, type ResumeVersion } from "@/lib/api";
import { explain } from "@/lib/errors";
import { useLoad } from "@/lib/use-load";

export const History = () => (
  <Suspense fallback={<Loading />}>
    <Gate>{() => <Load />}</Gate>
  </Suspense>
);

const REASON: Record<ResumeVersion["reason"], string> = {
  start: "How it was at first",
  edit: "Edited by you",
  change: "Change applied",
  fill: "Filled from your details",
  repair: "Error fixed by AI",
  undo: "Undo",
  restore: "Brought back from history",
};

const day = (when: string) =>
  new Date(when).toLocaleDateString([], { weekday: "long", day: "numeric", month: "long" });

function Load() {
  const id = useSearchParams().get("id");
  return <Versions key={id} id={id} />;
}

function Versions({ id }: { id: string | null }) {
  const router = useRouter();
  const first = useLoad(() => api.versions(id, 1));
  const [more, setMore] = useState<ResumeVersion[]>([]);
  const [page, setPage] = useState(1);
  const [end, setEnd] = useState(false);
  const [busy, setBusy] = useState("");
  const [failure, setFailure] = useState("");
  const [shown, setShown] = useState<{ version: ResumeVersion; blob: Blob } | null>(null);

  if (first.error !== null) return <LoadFailed error={first.error} retry={first.retry} />;
  if (!first.data) return <Loading label="Opening your history" />;
  const items = [...first.data.items, ...more];
  const days = [...new Set(items.map((item) => day(item.saved_at)))];

  const act = async (what: string, work: () => Promise<void>) => {
    setBusy(what);
    setFailure("");
    try {
      await work();
    } catch (error) {
      setFailure(explain(error));
    }
    setBusy("");
  };
  const older = () =>
    act("more", async () => {
      const next = await api.versions(id, page + 1);
      const known = new Set(items.map((item) => item.id)); // new versions shift the pages
      setMore([...more, ...next.items.filter((item) => !known.has(item.id))]);
      setPage(page + 1);
      setEnd(!next.has_more);
    });
  const view = (version: ResumeVersion) =>
    act(version.id, async () => setShown({ version, blob: await api.versionPdf(version.id) }));
  const bringBack = (version: ResumeVersion) =>
    act(version.id, async () => {
      setShown(null);
      const now = await api.resume(version.resume_id);
      await api.restoreVersion(version.resume_id, version.id, now.revision);
      router.push(`/editor?id=${version.resume_id}`);
    });

  return (
    <div className="mx-auto flex min-h-dvh w-full max-w-780 flex-col gap-24 px-24 pt-10 pb-56 web:pt-20">
      <header className="-ml-14 flex items-center gap-4">
        <Link
          href={id ? `/editor?id=${id}` : "/templates"}
          aria-label={id ? "Back to editor" : "Back to templates"}
          className={iconButton}
        >
          <ArrowLeft />
        </Link>
        <span className="text-[18px] font-semibold">History</span>
      </header>
      <main className="flex flex-col gap-24">
        <div className="flex flex-col gap-10">
          <h1 className="text-[30px] leading-[1.08] font-semibold tracking-[-0.035em] web:text-[46px]">
            Go back to earlier work
          </h1>
          <p className="text-[16px] leading-[1.5] text-muted">
            Earlier versions are kept for 30 days. Your resumes themselves stay until you delete
            them.
          </p>
        </div>
        {failure && <Problem>{failure}</Problem>}
        {items.length === 0 && (
          <div className="flex flex-col items-start gap-14">
            <p className="text-[16px]">
              Nothing here yet. A version is added each time you change a resume.
            </p>
            <ButtonLink look="gold" href={id ? `/editor?id=${id}` : "/templates"}>
              {id ? "Back to editor" : "Go to templates"}
            </ButtonLink>
          </div>
        )}
        {days.map((name) => (
          <section key={name} aria-label={name}>
            <h2 className="border-b-2 border-mauve pb-8 text-[17px] font-semibold">{name}</h2>
            <ul>
              {items
                .filter((item) => day(item.saved_at) === name)
                .map((item) => (
                  <li
                    key={item.id}
                    className="flex min-h-64 flex-wrap items-center gap-x-18 border-b border-hairline py-8"
                  >
                    <div className="min-w-180 flex-1 text-[16px] leading-[1.35] font-semibold">
                      {REASON[item.reason]}
                      <span className="block text-[14px] font-normal text-muted">
                        {id ? "" : `${item.template_name}, `}
                        {ago(item.saved_at)}
                      </span>
                    </div>
                    {busy === item.id ? (
                      <div role="status" className="w-120 text-[14px]">
                        Opening
                        <WaitingBar />
                      </div>
                    ) : (
                      <>
                        <button
                          type="button"
                          className={textLink}
                          disabled={busy !== ""}
                          onClick={() => void view(item)}
                        >
                          View
                        </button>
                        <button
                          type="button"
                          className={textLink}
                          disabled={busy !== ""}
                          onClick={() => void bringBack(item)}
                        >
                          Bring back
                        </button>
                      </>
                    )}
                  </li>
                ))}
            </ul>
          </section>
        ))}
        {first.data.has_more && !end && (
          <Button className="self-start" disabled={busy !== ""} onClick={() => void older()}>
            {busy === "more" ? "Loading" : "Show older"}
          </Button>
        )}
      </main>
      {shown && (
        <Dialog wide title={REASON[shown.version.reason]} onClose={() => setShown(null)}>
          <p className="text-[15px] text-muted">
            {shown.version.template_name}, {ago(shown.version.saved_at)}
          </p>
          <div className="mx-auto w-full max-w-560">
            <PdfView blob={shown.blob} label="Earlier version" />
          </div>
          <Button look="gold" onClick={() => void bringBack(shown.version)}>
            Bring back this version
          </Button>
        </Dialog>
      )}
    </div>
  );
}
