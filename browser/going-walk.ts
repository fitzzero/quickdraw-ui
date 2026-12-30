// Goes through an app with several pages at random: there and back, to pages that are slow or have a mistake, while people sign in and
// out, live data never rests, and others write into the history as well. Beside it goes a model that knows nothing of how that's done,
// and says what has to be there. All of it runs in the page itself, so many steps take no longer than a few from outside.
import { drawing, fill, screen, title } from "@fitzzero/quickdraw-ui/draw";
import type { Setter } from "@fitzzero/quickdraw-ui/engine";
import { bones } from "@fitzzero/quickdraw-ui/skin";
import type { Playing } from "@fitzzero/quickdraw-ui/web";
import { type Page, pages } from "@fitzzero/quickdraw-ui/web/pages";
import { Dice } from "#board/robot";

/** What the window has of it. */
export interface Walker {
  /** Gives back what was wrong, with the steps that have led there. */
  readonly walk: (seed: number, steps: number) => Promise<string>;
}
interface Shared {
  /** Null is nobody. */
  readonly me: string | null;
}
interface State {
  /** Its live data has said something. */
  readonly knows: boolean;
  /** So often it has said something since. Nobody sees that. */
  readonly times: number;
}
type One = Page<Shared, "/week?at", State>;
type Now = Parameters<One["show"]>[0];

const Drawing = drawing({ Page: screen({ Title: title("Home").example }) });
const named = (name: string, me: string | null): string => `${name} for ${me ?? "nobody"}`;
/** Whose live data runs right now, and for whom. */
const live: string[] = [];
/** With what the page of the weeks can be changed. */
let [setWeek, stepWeek]: Setter<{ at?: string | undefined }>[] = [];

/** With `isQuick`, its live data says something at once, as a store does. Another page can stand in the place of this one. */
function pageOf(name: string, isQuick = false, inPlace?: (now: Now) => One | undefined): One {
  const says = ({ me, knows, here }: Now): string =>
    `${named(name, me)}, from ${here.from ?? "elsewhere"}${knows ? "" : ", asks"}${here.goingTo ? ", waits" : ""}`;
  return {
    tab: says,
    start: () => ({ knows: false, times: 0 }),
    // It takes all that there is. With the page's own state in there, it would begin anew with its own answer.
    follow: (set, { ...all }) => {
      const mine = named(name, all.me);
      live.push(mine);
      const know = (): void => set(({ times }) => ({ knows: true, times: times + 1 }));
      const flows = window.setInterval(know, 40);
      if (isQuick) {
        know();
      }
      return () => {
        window.clearInterval(flows);
        live.splice(live.indexOf(mine), 1);
      };
    },
    show: (now, set, step) => {
      if (name === "week") {
        [setWeek, stepWeek] = [set, step];
      }
      return inPlace?.(now) ?? fill(Drawing, "Page", { Title: says(now) });
    },
  };
}
const signIn = pageOf("sign in");
const closed = pageOf("closed", true);
const tooFar = pageOf("too far", true);
const farther = pageOf("farther", false, () => closed);
const wrong: One = {
  ...pageOf("wrong"),
  show: () => {
    throw new Error("a mistake on purpose");
  },
};
/** The code of slow pages, by their address, until somebody lets it come. */
const held = new Map<string, () => void>();
const slow = (address: string, page: One) => (): Promise<{ readonly default: One }> =>
  new Promise((then) => {
    held.set(address, () => then({ default: page }));
  });
const slowPages = Object.fromEntries(
  [1, 2, 3, 4].map((nr) => {
    const name = `slow-${nr}`;
    return [`/${name}`, slow(`/${name}`, pageOf(name, nr === 2))];
  }),
);
const app = pages(
  {
    "/": pageOf("home"),
    "/week?at": pageOf("week", false, ({ me, at }) => {
      const number = Number(at);
      return me === null ? signIn : number > 4 ? farther : number > 2 ? tooFar : undefined;
    }),
    // Only its live data knows that nothing is there any more.
    "/gone": pageOf("gone", true, ({ knows }) => (knows ? closed : undefined)),
    "/old": { ...pageOf("old"), follow: () => void app.replace("/week") },
    ...{ "/wrong": wrong, "/slow-wrong": slow("/slow-wrong", wrong), ...slowPages },
  },
  { nowhere: pageOf("nowhere"), skin: bones, start: (): Shared => ({ me: "Ada" }) },
);
const PATHS = ["/", "/gone", "/old", "/wrong", "/slow-wrong"] as const;
const SLOW = Object.keys(slowPages);
const WEEKS = ["/week", ...["1", "2", "3", "4", "5"].map((at) => `/week?at=${at}`)];

const picture = (): Promise<unknown> =>
  new Promise((then) => {
    requestAnimationFrame(then);
  });
interface Entry {
  readonly address: string;
  /** The address of the page before this one, so many entries back. */
  readonly from: string | undefined;
  readonly out: number;
}
const withoutHash = (address: string): string => address.replace(/#.*/, "");

class Walk {
  readonly story: string[] = [];
  private readonly dice: Dice;
  private playing: Pick<Playing, "close"> | undefined;
  /** So many entries the tab had before the first one of these. */
  private readonly before = history.length - 1;
  private entries: readonly Entry[] = [{ address: "/", from: undefined, out: 1 }];
  private at = 0;
  private me: string | null = "Ada";
  /** Somebody waits for the code of this page, and has wanted nothing else since. */
  private waits: (() => void) | undefined;
  private readonly acts: readonly (readonly [often: number, act: () => unknown])[] = [
    [5, () => this.go("go")],
    [2, () => this.go("replace")],
    [3, () => this.move("Back", -1, () => history.back())],
    [2, () => this.move("Forward", 1, () => history.forward())],
    [2, () => this.move("back()", -this.here.out, () => app.back())],
    [2, () => this.step(this.dice.pick(["1", "2", "3", "5"]))],
    [2, () => this.toHash(`#${this.dice.below(3)}`)],
    [2, () => this.signIn(this.dice.pick(["Ada", "Ben", null]))],
    [1, () => this.begin()],
  ];
  constructor(seed: number) {
    this.dice = new Dice(seed);
  }

  /** Begins, and so it does when somebody loads the page again. */
  async begin(): Promise<void> {
    if (!this.waits) {
      this.story.push("anew");
      this.playing?.close();
      this.me = "Ada";
      const root = document.getElementById("app") as HTMLElement;
      root.replaceChildren();
      this.playing = await app.play(root, { isPlain: root.hasAttribute("data-plain") });
    }
  }
  /** Says what is wrong after it. Sometimes several things happen before anybody has a look. */
  async next(): Promise<string> {
    const all = this.acts.flatMap(([often, act]) => Array.from({ length: often }, () => act));
    for (let left = Math.max(1, this.dice.below(5) - 1); left > 0; left -= 1) {
      await this.dice.pick(all)();
    }
    const last = this.dice.below(6);
    if (last < 2) {
      this.choose(this.dice.pick([undefined, "1", "2"]));
    } else if (last < 3) {
      // As those do who help with a sign-in.
      this.story.push("somebody else writes the entry anew");
      history.replaceState({}, "", location.href);
    }
    for (const come of held.values()) {
      come();
    }
    held.clear();
    this.waits?.();
    this.waits = undefined;
    // The address may only say it once somebody has rested.
    for (let left = 200; left > 0 && this.wrong(); left -= 1) {
      await picture();
    }
    // And then it stays like that.
    await picture().then(picture).then(picture);
    return this.wrong();
  }
  private go(how: "go" | "replace"): void {
    const isSlow = this.dice.below(3) === 0;
    const address = this.dice.pick(isSlow ? SLOW : this.dice.below(2) ? PATHS : WEEKS);
    this.story.push(`${how} ${address}`);
    const [path, at] = address.split("?at=");
    app[how](path as "/week", { at });
    const arrive = (): void => this.arrive(address, how);
    this.waits = held.has(address) ? arrive : undefined;
    if (!this.waits) {
      arrive();
    }
  }
  private arrive(address: string, how: "go" | "replace"): void {
    const { here } = this;
    const to = address === "/old" ? "/week" : address;
    if (address.endsWith("wrong")) {
      // Whoever wanted to go there is still where they were.
    } else if (how === "replace" || address === here.address) {
      this.isBy(to);
    } else {
      this.push({ address: to, from: withoutHash(here.address), out: 1 });
    }
  }
  /** The entry where somebody is has this address by now. */
  private isBy(address: string): void {
    const { here } = this;
    this.entries = this.entries.map((one) => (one === here ? { ...here, address } : one));
  }
  private push(entry: Entry): void {
    this.at += 1;
    this.entries = [...this.entries.slice(0, this.at), entry];
  }
  private async move(name: string, by: number, go: () => void): Promise<void> {
    const to = this.at + by;
    // Before the first one there's another document.
    if (to >= 0 && to < this.entries.length) {
      this.story.push(name);
      await this.popped(go);
      this.at = to;
    }
  }
  private async popped(go: () => void): Promise<void> {
    const isDone = new Promise((then) => {
      window.addEventListener("popstate", then, { once: true });
    });
    go();
    await isDone;
    this.waits = undefined;
  }
  /** Whether one sees the page of the weeks itself, and nothing in its place. */
  private get isOnWeeks(): boolean {
    return this.names.length === 1 && this.names[0] === "week";
  }
  private step(at: string): void {
    const { here } = this;
    const address = `/week?at=${at}`;
    if (this.isOnWeeks && address !== withoutHash(here.address)) {
      this.story.push(`step ${at}`);
      stepWeek?.(() => ({ at }));
      this.push({ ...here, address, out: here.out + 1 });
    }
  }
  /** The same without a step of its own, as in a search. */
  private choose(at: string | undefined): void {
    if (this.isOnWeeks) {
      this.story.push(`choose ${at}`);
      setWeek?.(() => ({ at }));
      this.isBy(`/week${at ? `?at=${at}` : ""}${/#.*/.exec(this.here.address) ?? ""}`);
    }
  }
  /** The browser makes an entry for that by itself. */
  private async toHash(hash: string): Promise<void> {
    const { here } = this;
    const address = withoutHash(here.address) + hash;
    if (address !== here.address) {
      this.story.push(hash);
      await this.popped(() => {
        location.hash = hash;
      });
      this.push({ ...here, address, out: here.out + 1 });
    }
  }
  private signIn(me: string | null): void {
    this.me = me;
    this.story.push(named("signed in", me));
    app.set(() => ({ me }));
  }

  private get here(): Entry {
    return this.entries[this.at] as Entry;
  }
  /** The page of this address, and those that stand in its place, one in the other. */
  private get names(): readonly string[] {
    const [path = "", at] = withoutHash(this.here.address).slice(1).split("?at=");
    const number = Number(at);
    if (path === "week") {
      const far = number > 4 ? ["farther", "closed"] : number > 2 ? ["too far"] : [];
      return ["week", ...(this.me === null ? ["sign in"] : far)];
    }
    return path === "gone" ? ["gone", "closed"] : [path || "home"];
  }
  private wrong(): string {
    const { here, me, names } = this;
    const says = `${named(names.at(-1) ?? "", me)}, from ${here.from ?? "elsewhere"}`;
    const { pathname, search, hash } = location;
    const shared = document.querySelector("link[rel=canonical]")?.getAttribute("href");
    const mine = names.map((name) => named(name, me));
    const all: readonly (readonly [what: string, is: unknown, should: unknown])[] = [
      ["the address", pathname + search + hash, here.address],
      ["the tab", document.title, says],
      ["the page", document.querySelector("h1")?.textContent, says],
      ["what a phone shares", shared, withoutHash(here.address)],
      ["what is live", [...live].sort().join(), mine.sort().join()],
      // Somebody else may have written it anew, and with the next word of any live data it's ours again.
      ["whether anything is kept there", "quickdraw-page" in Object(history.state), true],
      ["how many entries there are", history.length - this.before, this.entries.length],
    ];
    const [what, is, should] = all.find((one) => one[1] !== one[2]) ?? [];
    return what ? `${what}: "${String(is)}", and not "${String(should)}"` : "";
  }
}

const walk: Walker["walk"] = async (seed, steps) => {
  // Here, the app is all that there is at this site.
  history.replaceState(null, "", "/");
  const link = document.createElement("link");
  link.rel = "canonical";
  document.head.append(link);
  const one = new Walk(seed);
  await one.begin();
  for (let k = 0; k < steps; k += 1) {
    const what = await one.next();
    if (what) {
      return `${what}. ${one.story.slice(-14).join(" | ")}`;
    }
    one.story.push("—");
  }
  return "";
};
Object.assign(window, { walk });
