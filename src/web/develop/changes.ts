// The first script of each page while somebody develops: `quickdraw-ui dev` writes it into the HTML. It hears of every change in the code,
// and brings it to the page. It knows no page, so it also does that when the app's own code has a mistake and doesn't run.
import { CHANGES, type Made, MADE_ID } from "#web/develop/made";
import type { Develops } from "#web/pages/develops";

const read = (text: string): Made => JSON.parse(text) as Made;
let made = read(document.getElementById(MADE_ID)?.textContent ?? "");
/** The page has begun with this one. */
const { root } = made;
/** What the app can do itself. Its own code says that, once it runs (src/web/pages/develops.ts). */
const develops: Develops = {};
const hasBegun = (): boolean => develops.hasBegun?.() ?? document.querySelector("canvas") !== null;

/** What this page has of the code that comes later, by the file that it begins with, and from which address. */
const used = new Map<string, string>();
/** In which of these files something is wrong that only shows when it runs. */
const wrongIn = new WeakMap<object, string>();
/** Stands in the place of each `import()` in the app's code, and knows where that is by now. */
async function lately(name: string): Promise<unknown> {
  const file = name.slice(name.indexOf(":") + 1);
  const address = made.later[file] ?? name;
  used.set(file, address);
  try {
    return (await import(address)) as unknown;
  } catch (error) {
    // The page has nothing of it.
    used.delete(file);
    if (error instanceof Error) {
      wrongIn.set(error, file);
    }
    throw error;
  }
}

/** One line above the page, until all is well. */
function say(words: string | undefined): void {
  const id = "quickdraw-ui-mistake";
  document.getElementById(id)?.remove();
  if (words === undefined) {
    return;
  }
  const line = document.createElement("p");
  Object.assign(line, { id, textContent: words, title: words });
  line.setAttribute("role", "alert");
  line.style.cssText = `position:fixed;inset:0 0 auto;z-index:9;margin:0;padding:6px 12px;overflow:hidden;background:#b3261e;color:#fff;
    font:13px/18px ui-monospace,monospace;text-overflow:ellipsis;white-space:nowrap`;
  // A script in the head of somebody's own HTML can fail before there is a body.
  (document.querySelector("body") ?? document.documentElement).append(line);
}
const whyOf = (error: unknown): string =>
  (error instanceof Error ? error.message : String(error)).replaceAll(/\s+/g, " ");
/** The file of the app in which that was. A package can have found it, and then it's the file that has called that. */
function fileOf(error: unknown): string | undefined {
  const { stack = "" } = error instanceof Error ? error : {};
  const files = new Map(Object.entries(made.later).map(([file, address]) => [address, file]));
  return Array.from(stack.matchAll(/\/assets\/[^\s:?)]+/g), ([address]) => files.get(address)).find(
    (file) => file !== undefined,
  );
}
const lineOf = (error: unknown, saved: string): string => {
  const file = fileOf(error) ?? saved;
  return file === "" ? whyOf(error) : `${file}: ${whyOf(error)}`;
};

/** New code has just come, and nobody knows yet whether it can do what the old one did. */
let isFresh = false;
/** The page has never come, because of a mistake. So it loads as soon as somebody has changed something. */
let isLost = false;
/** Nobody has caught this. The console has it as well, but only what is about the page's own code stands on the page. */
function whenWrong(error: unknown): void {
  const file = error instanceof Error ? wrongIn.get(error) : undefined;
  const isThere = hasBegun();
  if (file !== undefined || isFresh || !isThere) {
    say(lineOf(error, file ?? (isFresh ? made.saved : "")));
    [isFresh, isLost] = [false, !isThere];
  }
}
window.addEventListener("error", ({ error, message, filename }) => {
  const isElsewhere = filename !== "" && !filename.startsWith(location.origin);
  // A browser says the second one of itself, and nothing is wrong then.
  if (!isElsewhere && !message.startsWith("ResizeObserver loop")) {
    whenWrong(error ?? message);
  }
});
window.addEventListener("unhandledrejection", ({ reason }) => whenWrong(reason));

function loadAnew(): void {
  try {
    develops.leave?.();
  } catch (error) {
    // Nobody may keep anything here, or it's too much. The next page begins without it.
    // oxlint-disable-next-line no-console -- Where a developer looks for the reason.
    console.warn(error);
  }
  location.reload();
}
async function take(now: Made): Promise<void> {
  [made, isFresh] = [now, false];
  say(now.mistake);
  if (now.mistake !== undefined) {
    return;
  }
  const others = [...used].filter(([file, was]) => now.later[file] !== was);
  if (now.root !== root || isLost || (others.length > 0 && !develops.renew)) {
    loadAnew();
    return;
  }
  if (!develops.renew || others.length === 0) {
    return;
  }
  others.forEach(([file]) => used.delete(file));
  try {
    const put = await develops.renew();
    if (others.some(([file]) => !used.has(file) && now.later[file] !== undefined)) {
      // It's no page. The app has loaded that by itself, and only does so once.
      loadAnew();
      return;
    }
    isFresh = true;
    put();
  } catch (error) {
    // The new code can't do what the old one does. So what was there stays, and the next change is one from that.
    others.forEach(([file, was]) => used.set(file, was));
    say(lineOf(error, now.saved));
    throw error;
  }
}

/** So long it waits before it asks again when nobody answers, in milliseconds. */
const PAUSE = 1000;
const pause = (): Promise<void> =>
  new Promise((then) => {
    setTimeout(then, PAUSE);
  });
/** Ends when somebody goes to another tab, or comes back to this one. */
let turn = new AbortController();
document.addEventListener("visibilitychange", () => {
  turn.abort();
  turn = new AbortController();
});
const nextTurn = (): Promise<unknown> =>
  new Promise((then) => {
    turn.signal.addEventListener("abort", then);
  });
/** Waits for the next change. Nothing, when the program is away, or nobody looks at the page any more. */
async function next(): Promise<Made | undefined> {
  const asked = new URLSearchParams({ after: made.id, of: made.of });
  try {
    const answer = await fetch(`${CHANGES}?${asked}`, { signal: turn.signal });
    return answer.ok ? read(await answer.text()) : undefined;
  } catch {
    return undefined;
  }
}
async function listen(): Promise<void> {
  for (;;) {
    // A browser has only six lines to a server, for all of its tabs together. So whoever isn't seen has none.
    if (document.hidden) {
      await nextTurn();
    }
    const now = await next();
    if (now === undefined) {
      await (document.hidden || pause());
    } else if (now.id !== made.id) {
      // oxlint-disable-next-line no-console -- Where a developer looks for the rest.
      await take(now).catch(console.error);
    }
  }
}
Object.assign(window, { develops, lately });
document.addEventListener("DOMContentLoaded", () => {
  // The page's own code runs before this. When something was wrong in there, that line stays.
  if (made.mistake !== undefined) {
    say(made.mistake);
  }
  void listen();
});
