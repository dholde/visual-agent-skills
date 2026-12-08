import type { AgentStatus } from "../sdk/client";
import { useRuntimeEvents } from "../sdk/react";
import { type Session, SessionSchema } from "../shared/session";
import { client } from "./api";

export type { AgentStatus } from "../sdk/client";

interface Handlers {
  onState: (session: Session) => void;
  onAgent: (status: AgentStatus) => void;
}

/** The session after each change and whether an agent is listening, from the server's events. */
export function useServerEvents(handlers: Handlers): void {
  useRuntimeEvents(client, {
    state: (state) => {
      const parsed = SessionSchema.safeParse(state);
      if (parsed.success) handlers.onState(parsed.data);
    },
    agent: handlers.onAgent,
  });
}
