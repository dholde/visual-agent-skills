import { mkdir, readFile, rename, rm, writeFile } from "node:fs/promises";
import { dirname } from "node:path";
import type { z } from "zod";

/** File helpers: atomic writes and JSON reading with clear errors. */

export class FileError extends Error {}

/** Writes a file atomically: to a temp file next to it, then renamed over it. */
export async function writeFileAtomic(path: string, content: string): Promise<void> {
  await mkdir(dirname(path), { recursive: true });
  const temp = `${path}.${process.pid}.${Date.now()}.tmp`;
  try {
    await writeFile(temp, content, "utf8");
    await rename(temp, path);
  } catch (error) {
    await rm(temp, { force: true });
    throw error;
  }
}

export function writeJsonAtomic(path: string, value: unknown): Promise<void> {
  return writeFileAtomic(path, `${JSON.stringify(value, null, 2)}\n`);
}

/** Reads a JSON file and checks it against a schema. Undefined if the file doesn't exist. */
export async function readJsonFile<T extends z.ZodType>(
  path: string,
  schema: T,
): Promise<z.infer<T> | undefined> {
  let text: string;
  try {
    text = await readFile(path, "utf8");
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code === "ENOENT") return undefined;
    throw error;
  }
  let data: unknown;
  try {
    data = JSON.parse(text);
  } catch {
    throw new FileError(`${path} is not valid JSON.`);
  }
  const result = schema.safeParse(data);
  if (!result.success) {
    throw new FileError(`${path} does not have the expected shape:\n${formatIssues(result.error)}`);
  }
  return result.data;
}

/** Zod issues as lines like `steps.2.anchors.0.lines.end: start must not be after end`. */
export function formatIssues(error: z.ZodError): string {
  return error.issues
    .map(
      (issue) =>
        `- ${issue.path.length > 0 ? issue.path.join(".") : "(top level)"}: ${issue.message}`,
    )
    .join("\n");
}
