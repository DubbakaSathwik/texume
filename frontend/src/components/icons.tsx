/** The drawings from design/assets/icons. */

type Props = { size?: number; className?: string };

function Icon({
  d,
  size = 20,
  width = 1.8,
  className = "",
}: Props & { d: string; width?: number }) {
  return (
    <svg
      aria-hidden
      width={size}
      height={size}
      viewBox="0 0 20 20"
      fill="none"
      stroke="currentColor"
      strokeWidth={width}
      strokeLinecap="round"
      strokeLinejoin="round"
      className={`flex-none ${className}`}
    >
      <path d={d} />
    </svg>
  );
}

export const ArrowLeft = (p: Props) => <Icon {...p} d="M12 4l-6 6 6 6" />;
export const Close = (p: Props) => <Icon {...p} d="M5 5l10 10M15 5L5 15" />;
export const Plus = (p: Props) => <Icon {...p} d="M10 4v12M4 10h12" />;
export const Minus = (p: Props) => <Icon {...p} d="M4 10h12" />;
export const Check = (p: Props) => <Icon {...p} width={2} d="M4 10l4 4 8-8" />;
export const Alert = (p: Props) => <Icon {...p} width={2} d="M10 4v8M10 16v.1" />;
export const ArrowUp = (p: Props) => <Icon {...p} d="M10 16V4M5 9l5-5 5 5" />;
export const ArrowDown = (p: Props) => <Icon {...p} d="M10 4v12M5 11l5 5 5-5" />;
export const Grip = (p: Props) => (
  <Icon {...p} width={2.4} d="M7 5v.01M13 5v.01M7 10v.01M13 10v.01M7 15v.01M13 15v.01" />
);
export const FileIcon = (p: Props) => (
  <Icon {...p} width={1.6} d="M5 2.5h6.5L16 7v10.5H5z M11.5 2.5V7H16" />
);
export const ChevronDown = (p: Props) => <Icon {...p} d="M4.5 8l5.5 5.5L15.5 8" />;
