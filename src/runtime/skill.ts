import type { z } from "zod";
import type { ParsedArgs } from "./args";

/**
 * The contract between the generic runtime and one visual skill
 * (docs/decisions.md, "Runtime and SDK"). The runtime brings the local server,
 * its security, the saved state, the line to the agent and the commands
 * `serve`, `stop`, `status`, `wait` and `answer`; a skill brings its data,
 * its state, the actions its page can take and the texts for the agent.
 */

/** Where a skill's files are, for one worktree and branch. */
export interface SkillContext {
  /** Top folder of the worktree. */
  root: string;
  /** The checked-out branch ("" when the data file was given explicitly). */
  branch: string;
  /** The folder of this branch's files: `<dataDir>/<branch>/`. */
  dir: string;
}

/** Something for the agent, handed out by `wait`. */
export interface AgentEvent {
  /** Printed as the first word of `wait`'s output, e.g. "question". */
  kind: string;
  /** Printed after the kind, e.g. "q-1"; the agent answers with it. */
  id?: string;
  /** Handed out again (to a fresh `wait`) until it is answered. */
  needsAnswer?: boolean;
}

export interface ActionResult<S> {
  state: S;
  /** An event to hand to the agent once the new state is saved. */
  agent?: AgentEvent;
}

/** Something the page can do: a payload checked by `schema`, then a pure change of the state. */
export interface ActionDefinition<S, P = unknown> {
  schema: z.ZodType<P>;
  run(state: S, payload: P): ActionResult<S>;
}

/** Defines one action with its payload type inferred from the schema. */
export function action<S, P>(definition: ActionDefinition<S, P>): ActionDefinition<S, unknown> {
  return definition as ActionDefinition<S, unknown>;
}

export interface Snapshot<D, S> {
  context: SkillContext;
  data: D;
  state: S;
}

export interface SkillCommand {
  run(args: ParsedArgs, cwd: string): Promise<void>;
}

export interface SkillDefinition<D, S> {
  /** The command's name in messages, e.g. "vr". */
  command: string;
  /** What the user calls the server, e.g. "review server". */
  serverName: string;
  /** The folder at the top of the worktree for all files, e.g. ".visual-review". */
  dataDir: string;
  /** Lines for `<dataDir>/.gitignore` besides the server's own files. */
  localOnly: readonly string[];
  /** The complete `help` text. */
  help: string;

  /** The read-only document the page shows (e.g. review.json), in `<dataDir>/<branch>/`. */
  data: {
    file: string;
    schema: z.ZodType<D>;
    /** The message when there is no data file for the branch yet. */
    missing(context: SkillContext, path: string): string;
  };

  /** What the user does on the page (e.g. session.json), saved next to the data file. */
  state: {
    file: string;
    schema: z.ZodType<S>;
    empty(data: D): S;
    /** Adapts a saved state to the current data. */
    open?(saved: S, data: D): S;
  };

  actions: Readonly<Record<string, ActionDefinition<S>>>;

  agent: {
    /** The text `wait` prints for an event; undefined drops the event (e.g. it is gone). */
    text(event: AgentEvent, data: D, state: S): string | undefined;
    /** Stores an answer; undefined when there is nothing with this id. */
    answer(state: S, id: string, text: string): S | undefined;
    /** Events still open in a saved state, handed out again after a restart. */
    pending(state: S): AgentEvent[];
  };

  status?: {
    /** Extra fields for `GET /api/status`. */
    api?(snapshot: Snapshot<D, S>): Promise<Record<string, unknown>>;
    /** The skill's lines in `status`; data is undefined when there is no data file yet. */
    lines?(
      context: SkillContext,
      data: D | undefined,
      state: S | undefined,
      cwd: string,
    ): Promise<string[]>;
    /** Notes `serve` prints after the server started. */
    serveNotes?(context: SkillContext, data: D): Promise<string[]>;
  };

  /** Commands of the skill besides the runtime's own, e.g. `build`. */
  commands?: Readonly<Record<string, SkillCommand>>;
}

// biome-ignore lint/suspicious/noExplicitAny: a skill of any data and state
export type AnySkill = SkillDefinition<any, any>;

/** The part of a skill that says where its files are; enough for the path helpers. */
export type SkillLayout = Pick<AnySkill, "command" | "dataDir" | "localOnly">;

/** Identity, for type inference when writing a skill. */
export function defineSkill<D, S>(skill: SkillDefinition<D, S>): SkillDefinition<D, S> {
  return skill;
}
