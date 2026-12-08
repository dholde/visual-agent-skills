/** Command-line parsing for `vr`: a command, positional arguments and `--flags`. */

export interface ParsedArgs {
  command: string | undefined;
  positional: string[];
  /** `--name value` gives a string, a bare `--name` gives true. */
  flags: Record<string, string | true>;
}

/** Flags that never take a value, so the next argument stays positional. */
const SWITCHES = new Set(["foreground", "no-open", "help"]);

export function parseArgs(argv: readonly string[]): ParsedArgs {
  const positional: string[] = [];
  const flags: Record<string, string | true> = {};
  for (let i = 0; i < argv.length; i++) {
    const arg = argv[i] ?? "";
    if (arg === "-h") {
      flags.help = true;
    } else if (arg.startsWith("--")) {
      const [name = "", inline] = arg.slice(2).split(/=(.*)/s, 2);
      if (inline !== undefined) {
        flags[name] = inline;
      } else if (!SWITCHES.has(name) && i + 1 < argv.length && !argv[i + 1]?.startsWith("--")) {
        flags[name] = argv[++i] ?? "";
      } else {
        flags[name] = true;
      }
    } else {
      positional.push(arg);
    }
  }
  const [command, ...rest] = positional;
  return { command, positional: rest, flags };
}

/** A flag's value as a string, or undefined; a bare flag is an error. */
export function stringFlag(args: ParsedArgs, name: string): string | undefined {
  const value = args.flags[name];
  if (value === true) throw new UsageError(`--${name} needs a value.`);
  return value;
}

/** A flag's value as a positive whole number, or undefined. */
export function numberFlag(args: ParsedArgs, name: string): number | undefined {
  const value = stringFlag(args, name);
  if (value === undefined) return undefined;
  const number = Number(value);
  if (!Number.isInteger(number) || number <= 0) {
    throw new UsageError(`--${name} must be a positive whole number.`);
  }
  return number;
}

export class UsageError extends Error {}
