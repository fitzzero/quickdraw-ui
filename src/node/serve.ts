// Sends a finished app from any server that runs in Node. It says to each address what a host does that reads the two lists beside the files
// (answers.ts). It reads the folder when it starts. So a new build in the same place changes nothing for whoever is on a page, and no address
// can lead out of the folder.
import { existsSync, readdirSync, readFileSync, statSync } from "node:fs";
import { type IncomingMessage, type ServerResponse, STATUS_CODES } from "node:http";
import { join } from "node:path";
import { type Answer, answerTo, type Site } from "#node/answers";
import { File } from "#node/file";
import { GIT } from "#node/folder";
import { MADE_IN } from "#node/found";
import { HEADERS, listsIn, REDIRECTS } from "#node/lists";

/** So many bytes of pictures, films and letters stay in here at most. All others come from the disk each time. */
const ROOM = 64 * 1024 * 1024;
/** All files in this folder, by their addresses. */
function filesIn(folder: string): ReadonlyMap<string, File> {
  // While somebody develops, there may be none yet.
  const paths = existsSync(folder)
    ? readdirSync(folder, { recursive: true, encoding: "utf8" })
    : [];
  const all = paths.map((path) => path.replaceAll("\\", "/")).sort();
  const isMade = (path: string): boolean => path.startsWith(`${MADE_IN}/`);
  const files = new Map<string, File>();
  let room = ROOM;
  // After the next build, these are gone from the disk. So they come first.
  for (const path of [...all.filter(isMade), ...all.filter((one) => !isMade(one))]) {
    const about = statSync(join(folder, path), { throwIfNoEntry: false });
    // Some publish the folder with git. What that keeps in there is for nobody else.
    if (about?.isFile() && path.split("/")[0] !== GIT) {
      const file = new File(join(folder, path), about, room);
      files.set(`/${path}`, file);
      room -= file.takes;
    }
  }
  return files;
}
/** One after the other, so the server has time for everybody meanwhile. */
async function packAll(files: Iterable<File>): Promise<void> {
  for (const file of files) {
    await file.pack();
  }
}

/** Whether somebody wants to see something there, and it's no code that asks. */
export const isForPage = ({ method, headers }: IncomingMessage): boolean =>
  (method === "GET" || method === "HEAD") &&
  (headers["sec-fetch-dest"] === "document" || headers.accept?.includes("text/html") === true);
/** A finished app, as a server has it. */
export class Pages {
  private readonly files: ReadonlyMap<string, File>;
  private readonly site: Site;

  constructor(folder: string) {
    const files = filesIn(folder);
    const list = (name: string): string =>
      files.has(`/${name}`) ? readFileSync(join(folder, name), "utf8") : "";
    this.files = files;
    this.site = { has: (file) => files.has(file), ...listsIn(list(HEADERS), list(REDIRECTS)) };
    // Without that, they go out in the other way.
    void packAll(files.values()).catch(() => undefined);
  }
  answerTo(request: IncomingMessage): Answer {
    const { method = "GET", url = "/" } = request;
    return answerTo({ method, url, isPage: isForPage(request) }, this.site);
  }
  send(request: IncomingMessage, response: ServerResponse, answer: Answer): void {
    const { status, headers } = answer;
    const file = this.files.get(answer.file ?? "");
    const says = file ? "" : `${STATUS_CODES[status]}`;
    response.setHeader("content-type", file?.type ?? "text/plain; charset=utf-8");
    // What another one has said before was about its own answers. In the policy of helmet, for example, none of our pages would run.
    Object.entries(headers).forEach(([name, value]) => response.setHeader(name, value));
    if (file) {
      file.send(request, response, status);
    } else {
      response.writeHead(status, { "content-length": says.length });
      response.end(request.method === "HEAD" ? undefined : says);
    }
  }
}

/**
 * Everything that `quickdraw-ui build` has put into this folder, each file as a browser needs it. It answers whatever nobody else has, so it
 * stands last: `app.use(serve("dist"))`. An address without a page gets the "Not found" of the app. What is no question for a page or a
 * file goes on to `next`, such as a `POST`.
 */
export function serve(
  folder: string,
): (request: IncomingMessage, response: ServerResponse, next?: (error?: unknown) => void) => void {
  const pages = new Pages(folder);
  return (request, response, next) => {
    const answer = pages.answerTo(request);
    // It can also lead to an address that gets "Not found" then.
    const isSeen = isForPage(request) && (answer.file !== undefined || answer.status < 400);
    if (next && !answer.isThere && !isSeen) {
      next();
    } else {
      pages.send(request, response, answer);
    }
  };
}
