import { useStatus } from "../sdk/react";
import { client } from "./api";

/** Whether the review still matches the code (src/review/freshness.ts). */
export type Freshness = "current" | "outdated" | "unknown";

const CHECK_EVERY_MS = 60_000;

/** Asks the server now, when the window gets focus again, and once a minute. */
export function useFreshness(): Freshness {
  return useStatus<{ freshness: Freshness }>(client, CHECK_EVERY_MS)?.freshness ?? "unknown";
}
