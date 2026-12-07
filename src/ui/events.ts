import { useEffect, useRef } from "react";
import { type Session, SessionSchema } from "../shared/session";
import { token } from "./api";

/** What the server says about the agent (src/server/agent-channel.ts). */
export interface AgentStatus {
  listening: boolean;
  name?: string;
}

interface Handlers {
  onSession: (session: Session) => void;
  onAgent: (status: AgentStatus) => void;
}

/**
 * Listens to the server's event stream: the session after each change and
 * whether an agent is listening. The browser reconnects on its own.
 */
export function useServerEvents(handlers: Handlers): void {
  const latest = useRef(handlers);
  latest.current = handlers;

  useEffect(() => {
    if (!token) return;
    const source = new EventSource(`/api/events?token=${encodeURIComponent(token)}`);
    source.addEventListener("session", (event) => {
      const parsed = SessionSchema.safeParse(JSON.parse((event as MessageEvent<string>).data));
      if (parsed.success) latest.current.onSession(parsed.data);
    });
    source.addEventListener("agent", (event) => {
      latest.current.onAgent(JSON.parse((event as MessageEvent<string>).data) as AgentStatus);
    });
    return () => source.close();
  }, []);
}
