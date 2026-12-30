// `quickdraw-ui dev`: which answer an address gets while somebody writes the app. The first one that fits counts, and docs/develop.md has
// them in this order.
import { existsSync, statSync } from "node:fs";
import { readFile } from "node:fs/promises";
import type { IncomingMessage, ServerResponse } from "node:http";
import { join, sep } from "node:path";
import type { AppNow } from "#node/app-now";
import type { Behind } from "#node/behind";
import { MADE_IN } from "#node/esbuild";
import { PUBLIC } from "#node/found";
import { typeOf } from "#node/types";
import { CHANGES } from "#web/develop/made";

/** So long a page waits at most, in milliseconds. Then it asks again, because whoever stands in between gives up at some time. */
const PATIENCE = 20_000;
/** What has its content in its name may be kept for good. Nothing else may be older than the code. */
const FOR_GOOD = "public, max-age=31536000, immutable";

interface Answer {
  readonly status: number;
  /** A name with the end of its type. */
  readonly type: string;
  readonly body: string | Uint8Array;
  readonly isKept?: boolean;
}
const NOT_FOUND: Answer = { status: 404, type: "a.txt", body: "Not found" };
const found = (type: string, body: Answer["body"], isKept = false): Answer => ({
  ...{ status: 200, type, body, isKept },
});

export interface Answering {
  readonly app: AppNow;
  /** The first script of each page. */
  readonly hears: () => Promise<string>;
  /** Where `public` is. */
  readonly folder: string;
  /** The app's own server. */
  readonly behind: Behind | undefined;
}
export class Develop {
  private readonly about: Answering;
  constructor(about: Answering) {
    this.about = about;
  }
  /** What the program itself has made, or nothing, when the address is none of these. */
  private async made(path: string): Promise<Answer | undefined> {
    const { app, hears } = this.about;
    if (path === `${CHANGES}.js`) {
      return found(path, await hears());
    }
    if (!path.startsWith(`/${MADE_IN}/`)) {
      return undefined;
    }
    // esbuild writes the address of a source map with two slashes. And a page in the place of a script would never run.
    const file = app.files.get(path.replaceAll(/\/{2,}/g, "/"));
    return file ? found(path, file, true) : NOT_FOUND;
  }
  /** A file in `public`, but no HTML. No path leads out of there. */
  private async copied(path: string): Promise<Answer | undefined> {
    const home = join(this.about.folder, PUBLIC) + sep;
    const file = join(home, path);
    const isInside = file.startsWith(home) && !file.endsWith(".html");
    const isThere = isInside && existsSync(file) && statSync(file).isFile();
    return isThere ? found(file, await readFile(file)) : undefined;
  }
  /** A page, or whatever the app's own server has there. When that has nothing either, the app says itself what stands at such an address. */
  private async opened(
    request: IncomingMessage,
    response: ServerResponse,
    path: string,
  ): Promise<Answer | undefined> {
    const { app, behind } = this.about;
    const { accept = "*/*" } = request.headers;
    // An address can be a page, and also one of the server. Without a server, whoever takes anything gets the page as well.
    const isOpened = accept.includes("text/html") || (!behind && accept.includes("*/*"));
    const page = isRead(request) && isOpened ? await app.htmlAt(path) : undefined;
    if (page?.isPage) {
      return found("a.html", page.html);
    }
    const became = await behind?.answer(request, response, page !== undefined);
    if (became === "answered") {
      return undefined;
    }
    if (became === "away") {
      const body = "Nothing answers there. Is the app's own server running?";
      return { status: 502, type: "a.txt", body };
    }
    return page ? { status: 404, type: "a.html", body: page.html } : NOT_FOUND;
  }
  async answer(request: IncomingMessage, response: ServerResponse): Promise<void> {
    const { path, search } = placeOf(request.url ?? "/");
    if (path === CHANGES) {
      await this.tell(search, response);
      return;
    }
    const answer =
      (await this.made(path)) ??
      (isRead(request) ? await this.copied(path) : undefined) ??
      (await this.opened(request, response, path));
    if (answer) {
      response.writeHead(answer.status, {
        "content-type": typeOf(answer.type),
        "cache-control": answer.isKept ? FOR_GOOD : "no-store",
      });
      response.end(request.method === "HEAD" ? undefined : answer.body);
    }
  }
  /** Answers a page once something is new to it. */
  private async tell(search: URLSearchParams, response: ServerResponse): Promise<void> {
    const { app } = this.about;
    const over = new AbortController();
    response.once("close", () => over.abort());
    // At once, or whoever stands in between takes the line for a dead one.
    response.writeHead(200, { "content-type": typeOf("a.json"), "cache-control": "no-store" });
    response.flushHeaders();
    await app.live.now();
    const of = search.get("of") ?? "";
    if (app.made(of).id === search.get("after")) {
      await app.live.next(PATIENCE, over.signal);
    }
    response.end(JSON.stringify(app.made(of)));
  }
}

/** Somebody only looks, and changes nothing. */
const isRead = ({ method }: IncomingMessage): boolean => method === "GET" || method === "HEAD";
/** The path that somebody asks for, in words, and what stands behind the `?`. */
function placeOf(url: string): { readonly path: string; readonly search: URLSearchParams } {
  const [before = "/", ...behind] = url.split("?");
  const search = new URLSearchParams(behind.join("?"));
  try {
    return { path: decodeURIComponent(before), search };
  } catch {
    // Half of a sign, such as "%E4%".
    return { path: before, search };
  }
}
