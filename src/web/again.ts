// The first lines of each finished page: `quickdraw-ui build` writes them into its HTML. Whoever comes in the middle of a deploy can get
// the HTML from a server that has the new version, and a script from one that doesn't. Nothing on that page would ever run then. So this
// waits until all of its files are there, and loads it again. It stands in the HTML itself, because any other file can be missing, too.
import { isLeaving, leaves } from "#web/pages/leaves";

/** Where all files are that a build has made. */
const MADE = "/assets/";
/** So long it waits until it asks again, and so long for an answer, in milliseconds. */
const [PAUSE, PATIENCE] = [2000, 8000];

/** Asks past what the browser has kept, because it can have kept for a year that a file isn't there. */
async function ask(
  address: string,
  redirect?: RequestRedirect,
): Promise<readonly [Response, string]> {
  const signal = AbortSignal.timeout(PATIENCE);
  const answer = await fetch(address, { cache: "reload", signal, ...(redirect && { redirect }) });
  // Up to its end, or nobody keeps it.
  return [answer, await answer.text()];
}
/** What has come by now. Nobody asks for that a second time. */
const there = new Set<string>();
async function comes(address: string): Promise<boolean> {
  if (!there.has(address)) {
    const [{ ok, headers }] = await ask(address);
    // Some hosts send a page in the place of what they don't have.
    if (!ok || headers.get("content-type")?.includes("html")) {
      return false;
    }
    there.add(address);
  }
  return true;
}
/** Whether this page would be whole by now. Its HTML can also be another one, with other files. */
async function isWhole(): Promise<boolean> {
  // A server can lead somebody elsewhere, such as to a sign-in, and no script may see where.
  const [{ status }, html] = await ask(location.href, "manual");
  // Its pictures also stand there. When one of them is missing, the page still runs.
  const asked = html.matchAll(/<(?:script|link)\b[^>]*"(\/assets\/[^"]+)"/g);
  const files = Array.from(asked, ([, file = ""]) => file);
  // While a server is away, whoever stands in front of it says a number from 500 on. With 429, it wants to be asked later.
  return status < 500 && status !== 429 && (await Promise.all(files.map(comes))).every(Boolean);
}
async function comeAgain(): Promise<void> {
  let isThere = false;
  while (!isThere || isLeaving()) {
    await new Promise((then) => {
      setTimeout(then, PAUSE);
    });
    isThere = !isLeaving() && (await isWhole().catch(() => false));
  }
  location.reload();
}

addEventListener("beforeunload", leaves);
let isWaiting = false;
// Only on its way down, because the error of a script doesn't come up to the window. And only for our own files: many people have told
// their browser to stop a script of another site, and their page would load for ever.
addEventListener(
  "error",
  ({ target }) => {
    const { nodeName, src, href } = target as Partial<HTMLScriptElement & HTMLLinkElement>;
    const isFile = /^(?:SCRIPT|LINK)$/.test(nodeName ?? "");
    if (!isWaiting && isFile && (src ?? href ?? "").startsWith(location.origin + MADE)) {
      isWaiting = true;
      void comeAgain();
    }
  },
  true,
);
