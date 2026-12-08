import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import type { AgentStatus, RuntimeClient } from "./client";
import { ActionSaver, type SaveState } from "./saver";

export type { SaveState } from "./saver";

/** React hooks for the runtime client (`client.ts`). */

/** Listens to the server's events while the component is mounted. The browser reconnects on its own. */
export function useRuntimeEvents(
  client: RuntimeClient,
  handlers: { state?: (state: unknown) => void; agent?: (status: AgentStatus) => void },
): void {
  const latest = useRef(handlers);
  latest.current = handlers;

  useEffect(
    () =>
      client.subscribe({
        state: (state) => latest.current.state?.(state),
        agent: (status) => latest.current.agent?.(status),
      }),
    [client],
  );
}

/** Saves what the user does through actions (see `ActionSaver`), and what is left when the page goes away. */
export function useActionSaver(client: RuntimeClient) {
  const [state, setState] = useState<SaveState>("idle");
  const saver = useMemo(() => new ActionSaver(client, setState), [client]);

  useEffect(() => {
    const onHide = () => saver.sendAll();
    window.addEventListener("pagehide", onHide);
    return () => window.removeEventListener("pagehide", onHide);
  }, [saver]);

  const save = useCallback(
    (key: string, action: string, payload: unknown, delayMs = 0) =>
      saver.save(key, action, payload, delayMs),
    [saver],
  );
  return { state, save };
}

/** The server's status: asked now, when the window gets focus again, and every `intervalMs`. */
export function useStatus<T>(client: RuntimeClient, intervalMs: number): T | undefined {
  const [status, setStatus] = useState<T>();

  useEffect(() => {
    if (!client.token) return;
    let active = true;
    const check = () => {
      client.status<T>().then(
        (next) => {
          if (active) setStatus(next);
        },
        () => {},
      );
    };
    check();
    const timer = setInterval(check, intervalMs);
    window.addEventListener("focus", check);
    return () => {
      active = false;
      clearInterval(timer);
      window.removeEventListener("focus", check);
    };
  }, [client, intervalMs]);

  return status;
}
