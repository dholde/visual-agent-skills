import { z } from "zod";
import { action, defineSkill } from "./skill";

/**
 * A tiny skill for the runtime's own tests: it proves the runtime works
 * without anything from the review. Not part of any bundle.
 */

const DataSchema = z.object({ title: z.string() });

const StateSchema = z.object({
  notes: z.array(z.string()),
  asks: z.array(z.object({ id: z.string(), text: z.string(), answer: z.string().optional() })),
  done: z.boolean(),
});

type Data = z.infer<typeof DataSchema>;
type State = z.infer<typeof StateSchema>;

export const echoSkill = defineSkill<Data, State>({
  command: "echo",
  serverName: "echo server",
  dataDir: ".echo",
  localOnly: ["**/state.json"],
  help: "Usage: echo <command>",
  data: {
    file: "data.json",
    schema: DataSchema,
    missing: (context) => `No data for ${context.branch}.`,
  },
  state: {
    file: "state.json",
    schema: StateSchema,
    empty: () => ({ notes: [], asks: [], done: false }),
  },
  actions: {
    note: action({
      schema: z.object({ text: z.string().min(1) }),
      run: (state: State, { text }) => ({ state: { ...state, notes: [...state.notes, text] } }),
    }),
    ask: action({
      schema: z.object({ text: z.string().min(1) }),
      run: (state: State, { text }) => {
        const id = `a-${state.asks.length + 1}`;
        return {
          state: { ...state, asks: [...state.asks, { id, text }] },
          agent: { kind: "ask", id, needsAnswer: true },
        };
      },
    }),
    done: action({
      schema: z.object({}),
      run: (state: State) => ({ state: { ...state, done: true }, agent: { kind: "done" } }),
    }),
  },
  agent: {
    text: (event, data, state) => {
      if (event.kind === "done") return `Done with ${data.title}.`;
      return state.asks.find((ask) => ask.id === event.id)?.text;
    },
    answer: (state, id, text) =>
      state.asks.some((ask) => ask.id === id)
        ? {
            ...state,
            asks: state.asks.map((ask) => (ask.id === id ? { ...ask, answer: text } : ask)),
          }
        : undefined,
    pending: (state) =>
      state.asks
        .filter((ask) => ask.answer === undefined)
        .map((ask) => ({ kind: "ask", id: ask.id, needsAnswer: true })),
  },
  status: {
    api: async ({ state }) => ({ notes: state.notes.length }),
  },
});
