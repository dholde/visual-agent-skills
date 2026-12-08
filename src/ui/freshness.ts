import { useEffect, useState } from "react";
import { api, token } from "./api";

/** Whether the review still matches the code (src/review/freshness.ts). */
export type Freshness = "current" | "outdated" | "unknown";

const CHECK_EVERY_MS = 60_000;

/** Asks the server now, when the window gets focus again, and once a minute. */
export function useFreshness(): Freshness {
  const [freshness, setFreshness] = useState<Freshness>("unknown");

  useEffect(() => {
    if (!token) return;
    let active = true;
    const check = () => {
      api<{ freshness: Freshness }>("GET", "/api/status").then(
        (status) => {
          if (active) setFreshness(status.freshness);
        },
        () => {},
      );
    };
    check();
    const timer = setInterval(check, CHECK_EVERY_MS);
    window.addEventListener("focus", check);
    return () => {
      active = false;
      clearInterval(timer);
      window.removeEventListener("focus", check);
    };
  }, []);

  return freshness;
}
