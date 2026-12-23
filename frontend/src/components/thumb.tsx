/** The small page drawings from the Templates screen. */

const INK = "bg-umber";
const LINE = "bg-sheet-line";
const HEAD = "bg-taupe";

function Bar({ h, w, className }: { h: number; w: number; className: string }) {
  return <div className={`flex-none ${className}`} style={{ height: h, width: `${w}%` }} />;
}

/** Widths of the lines under each heading, repeated down the page. */
const GROUPS = {
  classic: [
    [100, 92, 78],
    [96, 100, 64],
    [88, 70],
  ],
  centered: [
    [100, 90],
    [100, 84, 96],
    [92, 80],
  ],
  banner: [[100, 88, 94], [96, 70], [90]],
  dated: [
    [100, 84],
    [94, 72],
    [98, 60],
  ],
};

export type ThumbLook = keyof typeof GROUPS;

export const thumbLook = (id: string): ThumbLook => (id in GROUPS ? (id as ThumbLook) : "dated");

export function Thumb({ look, repeat = true }: { look: ThumbLook; repeat?: boolean }) {
  const groups = repeat ? [...GROUPS[look], ...GROUPS[look]] : GROUPS[look];
  const centred = look === "centered";
  return (
    <>
      {look === "banner" ? (
        <div className="-mx-14 -mt-16 mb-4 flex flex-col gap-6 bg-umber px-14 py-16">
          <Bar h={7} w={50} className="bg-cream" />
          <Bar h={3} w={72} className="bg-mauve" />
        </div>
      ) : (
        <>
          <Bar h={7} w={centred ? 50 : 46} className={`${INK} ${centred ? "mx-auto" : ""}`} />
          <Bar h={3} w={centred ? 70 : 62} className={`${LINE} ${centred ? "mx-auto" : ""}`} />
        </>
      )}
      {groups.map((lines, i) => (
        <div key={i} className="contents">
          {look === "dated" ? (
            <div className="mt-8 flex flex-none justify-between">
              <Bar h={4} w={34} className={HEAD} />
              <Bar h={4} w={18} className="bg-mauve" />
            </div>
          ) : (
            <Bar
              h={4}
              w={centred ? 24 : 26}
              className={`${HEAD} ${centred ? "mx-auto mt-8" : look === "banner" ? "mt-6" : "mt-8"}`}
            />
          )}
          {lines.map((w, j) => (
            <Bar key={j} h={3} w={w} className={LINE} />
          ))}
        </div>
      ))}
    </>
  );
}

/** The tilted page beside "Pick up where you left off". */
export const MiniPage = () => (
  <div
    aria-hidden
    className="flex h-80 w-62 flex-none -rotate-3 flex-col gap-4 overflow-hidden bg-paper p-9 shadow-[0_14px_20px_-14px_rgba(75,66,55,.7)] web:h-118 web:w-92"
  >
    <Bar h={5} w={50} className={INK} />
    <Bar h={3} w={80} className={LINE} />
    {[[100, 84], [94, 100], [88]].map((lines, i) => (
      <div key={i} className="contents">
        <Bar h={3} w={30} className={`${HEAD} mt-4`} />
        {lines.map((w, j) => (
          <Bar key={j} h={3} w={w} className={LINE} />
        ))}
      </div>
    ))}
  </div>
);
