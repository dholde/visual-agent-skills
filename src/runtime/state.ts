import { Buffer } from "node:buffer";
import { readFile, rm } from "node:fs/promises";
import { request } from "node:http";
import { z } from "zod";
import { FileError, readJsonFile, writeFileAtomic, writeJsonAtomic } from "./files";
import { localIgnoreFile, localIgnoreText, serverFile } from "./paths";
import type { SkillLayout } from "./skill";

/**
 * `<dataDir>/server.json`: how the commands find the running server of a
 * worktree (docs/decisions.md #31). Local only, never committed.
 */
export const ServerInfoSchema = z.object({
  port: z.number().int().positive(),
  token: z.string().min(1),
  pid: z.number().int().positive(),
  branch: z.string(),
  /** The data file it serves. */
  data: z.string().optional(),
  startedAt: z.string(),
});

export type ServerInfo = z.infer<typeof ServerInfoSchema>;

export async function writeServerInfo(
  skill: SkillLayout,
  root: string,
  info: ServerInfo,
): Promise<void> {
  await ensureLocalIgnore(skill, root);
  await writeJsonAtomic(serverFile(skill, root), info);
}

/** Writes `<dataDir>/.gitignore` unless it already has our rules. */
export async function ensureLocalIgnore(skill: SkillLayout, root: string): Promise<void> {
  const path = localIgnoreFile(skill, root);
  const wanted = localIgnoreText(skill);
  const current = await readFile(path, "utf8").catch(() => "");
  if (current !== wanted) await writeFileAtomic(path, wanted);
}

/** The recorded server, or undefined; a broken file counts as none. */
export async function readServerInfo(
  skill: SkillLayout,
  root: string,
): Promise<ServerInfo | undefined> {
  try {
    return await readJsonFile(serverFile(skill, root), ServerInfoSchema);
  } catch (error) {
    if (error instanceof FileError) return undefined;
    throw error;
  }
}

/** Removes server.json, but only if it still describes the server with this pid. */
export async function removeServerInfo(
  skill: SkillLayout,
  root: string,
  pid: number,
): Promise<void> {
  const info = await readServerInfo(skill, root);
  if (info?.pid === pid) await rm(serverFile(skill, root), { force: true });
}

/** Calls the recorded server's API. Resolves with the status, or 0 if it doesn't answer. */
export function callServer(
  info: Pick<ServerInfo, "port" | "token">,
  method: string,
  path: string,
  body?: unknown,
  timeoutMs = 2000,
): Promise<{ status: number; body: string }> {
  return new Promise((resolve) => {
    const payload = body === undefined ? undefined : JSON.stringify(body);
    const req = request(
      {
        host: "127.0.0.1",
        port: info.port,
        method,
        path,
        timeout: timeoutMs,
        headers: {
          host: `127.0.0.1:${info.port}`,
          authorization: `Bearer ${info.token}`,
          ...(payload === undefined ? {} : { "content-type": "application/json" }),
        },
      },
      (res) => {
        const chunks: Buffer[] = [];
        res.on("data", (chunk: Buffer) => chunks.push(chunk));
        res.on("end", () =>
          resolve({ status: res.statusCode ?? 0, body: Buffer.concat(chunks).toString("utf8") }),
        );
      },
    );
    req.on("timeout", () => req.destroy());
    req.on("error", () => resolve({ status: 0, body: "" }));
    if (payload !== undefined) req.write(payload);
    req.end();
  });
}

/** True when the recorded server answers with its token. */
export async function isRunning(info: ServerInfo): Promise<boolean> {
  return (await callServer(info, "GET", "/api/health")).status === 200;
}
