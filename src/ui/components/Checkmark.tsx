/** A green circle with a checkmark that draws itself when `animate` is set. */
export function Checkmark({ animate = false }: { animate?: boolean }) {
  return (
    <span
      aria-hidden="true"
      className={`grid size-[18px] place-items-center rounded-full bg-diff-add text-diff-add-ink ring-1 ring-diff-add-ink/30 ring-inset ${
        animate ? "animate-check-pop" : ""
      }`}
    >
      <svg viewBox="0 0 16 16" className="size-3" fill="none">
        <title>Approved</title>
        <path
          d="M3.5 8.5l3 3 6-7"
          stroke="currentColor"
          strokeWidth="2.2"
          strokeLinecap="round"
          strokeLinejoin="round"
          pathLength={1}
          strokeDasharray={1}
          className={animate ? "animate-check-draw" : ""}
        />
      </svg>
    </span>
  );
}
