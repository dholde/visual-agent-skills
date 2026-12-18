import { useActionSaver } from "../sdk/react";
import { type Session, SessionSchema } from "../shared/session";
import { client, token } from "./api";

/**
 * The reviewer's session in the page: loaded from the server and saved back
 * change by change. Without a server (the dev sample) nothing is saved.
 */

export async function loadSession(): Promise<Session | undefined> {
  if (!token) return undefined;
  return client.loadState(SessionSchema);
}

export type { SaveState } from "../sdk/react";

/** Saves session changes through the server's actions (`set-box`, `set-risks`, `set-position`). */
export function useSessionSaver() {
  return useActionSaver(client);
}
