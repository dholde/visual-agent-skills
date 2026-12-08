import { useCallback, useEffect, useRef, useState } from "react";
import { type Session, SessionSchema } from "../shared/session";
import { api, token } from "./api";

/**
 * The reviewer's session in the page: loaded from the server and saved back
 * change by change. Without a server (the dev sample) nothing is saved.
 */

export async function loadSession(): Promise<Session | undefined> {
  if (!token) return undefined;
  return SessionSchema.parse(await api("GET", "/api/state"));
}

export type SaveState = "idle" | "saving" | "saved" | "error";

interface Pending {
  /** The server action, e.g. "set-box". */
  action: string;
  payload: unknown;
}

const RETRY_MS = 3000;

/**
 * Saves session changes through the server's actions. Each change has a key;
 * a newer change with the same key replaces one that is still waiting. Failed
 * saves are retried.
 */
export function useSessionSaver() {
  const [state, setState] = useState<SaveState>("idle");
  const pending = useRef(new Map<string, Pending>());
  const timers = useRef(new Map<string, ReturnType<typeof setTimeout>>());
  const running = useRef(0);

  const flush = useCallback(async (key: string) => {
    timers.current.delete(key);
    const change = pending.current.get(key);
    if (!change) return;
    pending.current.delete(key);
    running.current++;
    setState("saving");
    try {
      await api("POST", `/api/actions/${change.action}`, change.payload);
      running.current--;
      if (running.current === 0 && pending.current.size === 0) setState("saved");
    } catch {
      running.current--;
      setState("error");
      // Retry unless a newer change for the same key is already waiting.
      if (!pending.current.has(key)) {
        pending.current.set(key, change);
        timers.current.set(
          key,
          setTimeout(() => void flush(key), RETRY_MS),
        );
      }
    }
  }, []);

  const save = useCallback(
    (key: string, action: string, payload: unknown, delayMs = 0) => {
      if (!token) return;
      pending.current.set(key, { action, payload });
      const timer = timers.current.get(key);
      if (timer) clearTimeout(timer);
      timers.current.set(
        key,
        setTimeout(() => void flush(key), delayMs),
      );
      if (delayMs > 0) setState("saving");
    },
    [flush],
  );

  // Send what is still waiting when the page goes away.
  useEffect(() => {
    const onHide = () => {
      for (const [key, change] of pending.current) {
        clearTimeout(timers.current.get(key));
        void api("POST", `/api/actions/${change.action}`, change.payload, true).catch(() => {});
      }
      pending.current.clear();
    };
    window.addEventListener("pagehide", onHide);
    return () => window.removeEventListener("pagehide", onHide);
  }, []);

  return { state, save };
}
