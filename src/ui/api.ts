/**
 * Talking to the local review server. The server puts its access token into
 * the address (`#token=…`, never sent over the network); the page keeps it
 * for this tab and removes it from the address bar (docs/decisions.md #32).
 */

const STORAGE_KEY = "visual-review-token";

function readToken(): string | undefined {
  const fromHash = new URLSearchParams(window.location.hash.slice(1)).get("token");
  if (fromHash) {
    sessionStorage.setItem(STORAGE_KEY, fromHash);
    history.replaceState(null, "", window.location.pathname + window.location.search);
    return fromHash;
  }
  return sessionStorage.getItem(STORAGE_KEY) ?? undefined;
}

/** The token, if this page was opened by `vr serve`. */
export const token = readToken();

/** Calls the server's API and returns the JSON answer; throws with the server's message. */
export async function api<T>(
  method: "GET" | "PUT" | "POST",
  path: string,
  body?: unknown,
  /** Let the request finish even when the page is closed. */
  keepalive = false,
): Promise<T> {
  if (!token) throw new Error("This page was not opened by vr serve.");
  const response = await fetch(path, {
    method,
    keepalive,
    headers: {
      Authorization: `Bearer ${token}`,
      ...(body === undefined ? {} : { "Content-Type": "application/json" }),
    },
    body: body === undefined ? undefined : JSON.stringify(body),
  });
  if (!response.ok) {
    const message = await response
      .json()
      .then((data: { error?: string }) => data.error)
      .catch(() => undefined);
    throw new Error(message ?? `The review server answered ${response.status}.`);
  }
  return (response.status === 204 ? undefined : await response.json()) as T;
}
