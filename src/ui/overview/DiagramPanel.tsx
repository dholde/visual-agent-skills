/**
 * Placeholder for the change diagram. Its data format is still open
 * (docs/decisions.md, "Open, decide later").
 */
export function DiagramPanel() {
  return (
    <section
      aria-labelledby="diagram-title"
      className="animate-rise rounded-xxl bg-surface-soft p-4 sm:p-5"
      style={{ animationDelay: "320ms" }}
    >
      <p className="font-mono text-eyebrow text-ink-muted uppercase">Diagram</p>
      <h2 id="diagram-title" className="mt-1 text-heading-sm text-ink-heading">
        How the pieces connect
      </h2>
      <div className="mt-3 grid h-32 place-items-center rounded-xl border border-dashed border-hairline-card">
        <p className="max-w-sm text-center text-body text-ink-muted">
          The agent's diagram of the change will appear here.
        </p>
      </div>
    </section>
  );
}
