// `quickdraw-ui start`: it sends a finished app, as a host does that reads the two lists beside its files. So somebody can look at it before
// it goes out, and an image can run it. It needs nothing but Node.
import { existsSync } from "node:fs";
import type { IncomingMessage, ServerResponse } from "node:http";
import { resolve } from "node:path";
import type { Answer } from "#node/answers";
import { AWAY, type Behind, behind } from "#node/behind";
import { TO } from "#node/folder";
import { MADE_IN } from "#node/found";
import { isHere, listen, type Listening } from "#node/listening";
import { isForPage, Pages } from "#node/serve";
import { typeOf } from "#node/types";

/** The same one as while somebody develops. A host says with `PORT` where it expects an app. */
const PORT = 3000;
/** So long somebody has to come to their end when a host stops us, in milliseconds. Most hosts wait thirty seconds for that. */
const PATIENCE = 10_000;

/** Nobody else is asked for that: what we have made, a file, and a line of the app's own that leads elsewhere. */
const isOnlyOurs = (url: string, { file, isThere, status }: Answer): boolean =>
  url.startsWith(`/${MADE_IN}/`) ||
  // With 308, it's another name of a page.
  (isThere && (file === undefined ? status !== 308 : !file.endsWith(".html")));
/**
 * What an address gets. In front of the app's own server, the two share all of them, as while somebody develops (develop.ts): files are
 * ours, and so is a page that somebody opens. For all else, that server comes first. When it has nothing there, it's "Not found".
 */
async function answer(
  pages: Pages,
  theirs: Behind | undefined,
  request: IncomingMessage,
  response: ServerResponse,
): Promise<void> {
  const [ours, isSeen] = [pages.answerTo(request), isForPage(request)];
  const isTheirs = !(isOnlyOurs(request.url ?? "/", ours) || (isSeen && ours.isThere));
  const became = isTheirs
    ? await theirs?.answer(request, response, isSeen || ours.isThere)
    : undefined;
  if (became === "away") {
    response.writeHead(502, { "content-type": typeOf("a.txt"), "cache-control": "no-store" });
    response.end(AWAY);
  } else if (became !== "answered") {
    pages.send(request, response, ours);
  }
}

export interface Starting {
  /** The app's folder, and where its finished files are from there. */
  readonly folder: string;
  readonly from?: string | undefined;
  readonly version: string;
  /** The app's own server. */
  readonly server: URL | undefined;
  readonly port: number | undefined;
}
export async function start(asked: Starting): Promise<Listening> {
  const { folder, from = TO, version, server, port = PORT } = asked;
  const home = resolve(folder, from);
  if (!existsSync(home)) {
    throw new Error(`There is no folder ${from} yet. \`quickdraw-ui build\` makes it`);
  }
  const [pages, theirs] = [new Pages(home), server && behind(server)];
  const { host = "", port: its = "" } = server ?? {};
  const listening = await listen(
    {
      ...{ port, isForAll: true, theirs: isHere(host) ? Number(its || 80) : undefined },
      instead: "Name another one: --port 4321",
    },
    {
      answer: (request, response) => answer(pages, theirs, request, response),
      open: theirs?.open,
    },
  );
  console.log(`quickdraw-ui ${version} sends the app at ${listening.addresses.join(" and ")}`);
  return listening;
}
/** A host stops the program with a signal, and so does somebody with Ctrl and C. The second time, it ends at once. */
export function endOnSignal({ stop }: Listening): void {
  for (const signal of ["SIGTERM", "SIGINT"] as const) {
    process.once(signal, () => void stop(PATIENCE).finally(() => process.exit()));
  }
}
