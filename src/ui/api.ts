import { createRuntimeClient } from "../sdk/client";

/** The page's line to the local review server, through the runtime's SDK (docs/decisions.md #40). */
export const client = createRuntimeClient({
  serverName: "review server",
  noToken: "This page was not opened by vr serve.",
});

/** The token, if this page was opened by `vr serve`. */
export const token = client.token;
