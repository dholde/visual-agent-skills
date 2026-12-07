/** A request to highlight one block in a list; a new `key` restarts the highlight. */
export interface Spotlight {
  index: number;
  key: number;
}

/** Creates a spotlight for a block; call it on every click so repeated clicks restart it. */
export function spotlightOn(index: number): Spotlight {
  return { index, key: Date.now() };
}

/**
 * The highlight over a block that was jumped to: a peach frame that pulses
 * twice and fades out (still under reduced motion, see styles.css). Put it
 * inside a `relative` parent with rounded-xl corners.
 */
export function SpotlightMark({ spotlightKey }: { spotlightKey: number | undefined }) {
  if (spotlightKey === undefined) return null;
  return (
    <span
      key={spotlightKey}
      aria-hidden="true"
      className="pointer-events-none absolute inset-0 z-10 animate-spotlight rounded-xl bg-accent-peach/6 shadow-[inset_0_0_0_2px_var(--color-accent-apricot),inset_0_0_0_6px_--alpha(var(--color-accent-peach)/35%)]"
    />
  );
}
