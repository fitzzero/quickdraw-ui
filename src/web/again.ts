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
  const init: RequestInit = { cache: "reload", signal: AbortSignal.timeout(PATIENCE) };
  if (redirect) {
    init.redirect = redirect;
  }
  const answer = await fetch(address, init);
  return [answer, await answer.text()];
}
const [there, missed] = [new Set<string>(), new Set<string>()];
async function comes(address: string): Promise<boolean> {
  if (!there.has(address)) {
    const [{ ok, headers }] = await ask(address);
    if (!ok || headers.get("content-type")?.includes("html")) {
      return false;
    }
    there.add(address);
  }
  return true;
}
async function isWhole(): Promise<boolean> {
  const [{ status }, html] = await ask(location.href, "manual");
  const files = new Set(
    [...html.matchAll(/<(?:script|link)\b[^>]*"(\/assets\/[^"]+)"/g)].map(([, f = ""]) => f),
  );
  missed.forEach((p) => {
    if (html.includes(p.slice(8))) {
      files.add(p);
    }
  });
  return (
    status < 500 && status !== 429 && (await Promise.all([...files].map(comes))).every(Boolean)
  );
}
async function comeAgain(): Promise<void> {
  let ok = false;
  while (!ok || isLeaving()) {
    await new Promise((r) => {
      setTimeout(r, PAUSE);
    });
    ok = !isLeaving() && (await isWhole().catch(() => false));
  }
  location.reload();
}

const on = addEventListener;
on("beforeunload", leaves);
let busy = false;
on(
  "error",
  ({ target }) => {
    const { nodeName = "", src, href } = target as Partial<HTMLScriptElement & HTMLLinkElement>;
    const a = src || href || "";
    const o = location.origin;
    if ((nodeName === "SCRIPT" || nodeName === "LINK") && a.startsWith(o + MADE)) {
      missed.add(a.slice(o.length));
      if (!busy) {
        busy = true;
        void comeAgain();
      }
    }
  },
  true,
);
