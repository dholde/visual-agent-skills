import type { ReactNode } from "react";

interface PlaceholderProps {
  kicker: string;
  title: string;
  children: ReactNode;
}

/** Stand-in for views that are not built yet. */
export function Placeholder({ kicker, title, children }: PlaceholderProps) {
  return (
    <section className="animate-rise rounded-xxl border border-dashed border-hairline-card bg-surface-soft p-10">
      <p className="font-mono text-eyebrow text-ink-muted uppercase">{kicker}</p>
      <h1 className="mt-3 text-heading-sm text-ink-heading">{title}</h1>
      <div className="mt-3 max-w-xl text-body text-ink-muted">{children}</div>
    </section>
  );
}
