import { emptySession, type Session, SessionSchema } from "../shared/session";
import { readJsonFile, writeJsonAtomic } from "./files";

/**
 * The reviewer's session file. The server is its only writer: changes are
 * applied one after the other and every change is saved atomically before it
 * is confirmed (docs/decisions.md #7).
 */
export class SessionStore {
  private session: Session;
  private queue: Promise<unknown> = Promise.resolve();

  private constructor(
    private readonly file: string,
    session: Session,
  ) {
    this.session = session;
  }

  /**
   * Opens the session file, or starts an empty session. A session written
   * for an earlier version of the review keeps its notes: they belong to step
   * ids, which stay the same when a review is regenerated (#14).
   */
  static async open(file: string, reviewFingerprint: string): Promise<SessionStore> {
    const saved = await readJsonFile(file, SessionSchema);
    const session = saved ? { ...saved, reviewFingerprint } : emptySession(reviewFingerprint);
    return new SessionStore(file, session);
  }

  get current(): Session {
    return this.session;
  }

  /** Applies a change and saves it. Changes run strictly one after the other. */
  update(change: (session: Session) => Session): Promise<Session> {
    const next = this.queue.then(async () => {
      const updated = SessionSchema.parse(change(this.session));
      await writeJsonAtomic(this.file, updated);
      this.session = updated;
      return updated;
    });
    // A failed save must not block the changes after it.
    this.queue = next.catch(() => undefined);
    return next;
  }
}
