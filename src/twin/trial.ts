// A drawing that somebody tries, although no code is behind it: on which page they are, what is open there, what they have
// typed and turned, and what a press does. None of that is in the drawing, and nothing here changes one. It knows no
// browser, so every player can use it.
import { entriesIn, entryAt, find, insideOf, isIn, join, whole, writtenAt } from "#bones/address";
import { statesBeside } from "#bones/beside-field";
import type { Needed } from "#bones/needs";
import {
  type Box,
  type Entry,
  examplesOf,
  isSame,
  statesIn,
  statesOf,
  statesWith,
  type Tree,
} from "#bones/tree";
import type { Drawing } from "#draw/check";
import type { Filled } from "#draw/fill";
import {
  type Choice,
  choiceOptionsFor,
  choices,
  defaultStatesOf,
  filledOf,
  isInState,
  isStarChoice,
  keptAt,
  numberAt,
  optionId,
  type Picked,
  sample,
  saysOf,
  starOptions,
  takesSeveral,
  type Values,
} from "#twin/sample";
import { hasArrowFrom, readOn, type Step, stepsFrom, topsOn } from "#twin/steps";

/** Where a box is now that had this address before somebody changed the drawing. */
export type Follow = (path: string) => string;
/** What it begins with, and who hears of it. */
export interface Begin {
  readonly tree: Tree;
  /** The name of a page, or the address of a box in it. What lies on top and holds that box is open then. */
  readonly page: string;
  /** The addresses of what is open then, for whoever knows that better. */
  readonly open?: readonly string[] | undefined;
  /**
   * The state that a box shows, or all that hold there at once, until somebody chooses another one here. `path` is its address, or that
   * of the part that it repeats. A field that can be wrong has its own address.
   */
  readonly stateOf?: ((path: string) => string | readonly string[] | undefined) | undefined;
  /** Something looks different now. */
  readonly onChange: () => void;
  /** An arrow leads to where a drawing alone can't go. Somebody has to read that. */
  readonly onSay: (what: string) => void;
  /** Fields hold words from the beginning, and pictures show one. Without this, they are empty. */
  readonly isFilled?: boolean | undefined;
}
/** Some looks of a page of which one can choose, such as the states of a list. */
export interface Looks {
  readonly name: string;
  readonly all: readonly Look[];
}
export interface Look {
  readonly says: string;
  readonly isOn: boolean;
  /** Shows it, or lets it go again. */
  readonly choose: () => void;
}

/** So many rows has a list, and so many when it stands in something that scrolls. Or there would be nothing to scroll. */
const [FEW, MANY] = [3, 20];

export class Trial {
  /** The drawing as it is now. */
  private tree: Tree;
  /** The same as the page shows it. It stays the same object for as long as one sees nothing else on that page. */
  private drawn: Tree;
  /** What that one was made of. */
  private seen: Tree;
  private readonly how: Begin;
  /** The pages that one has come through. The last one is where one is. */
  private pages: readonly string[];
  /** The addresses of what is open on top of it. The last one is in front. */
  private tops: readonly string[] = [];
  /** The states that somebody has chosen here, by the address that `keptAt` gives or a scoped path. */
  private states = new Map<string, string | readonly string[] | undefined>();
  /** What stands in the fields, what is chosen, and how switches are turned. The keys are those that `sample` gives. */
  private typed = new Map<string, string>();
  private chosen = new Map<string, number | string | readonly (string | number)[] | null>();
  private turned = new Map<string, boolean>();
  /** Boxes with more in them than there is room for, although nobody has drawn them as something that scrolls. */
  private long: ReadonlySet<string> = new Set();

  constructor(how: Begin) {
    const { tree } = how;
    [this.how, this.tree, this.drawn, this.seen] = [how, tree, tree, tree];
    this.pages = [how.page.split(".", 1)[0] ?? ""];
    const isOpen = ({ path }: Choice): boolean => how.open?.includes(path) ?? isIn(how.page, path);
    this.tops = this.topsWhere(isOpen);
  }

  // --- what one sees

  /** The name of the page that one is on. */
  get at(): string {
    return this.pages.at(-1) ?? "";
  }
  /** So many pages one has come through to get here. */
  get depth(): number {
    return this.pages.length;
  }
  /** The page, with all that somebody has done to it. */
  filled(): Filled {
    const { drawn, at } = this;
    const values = sample(drawn, at, this.picked, {
      give: (one, where) => this.give(one, where),
      rows: (list) => this.rowsIn(list),
      // A row can show something else now, although its item is still the same one.
      shared: {},
      inState: (one, where) =>
        (where !== undefined && this.states.has(where) ? this.statesAt(where) : undefined) ??
        this.statesAt(keptAt(drawn, one)),
    });
    return { drawing: drawn as Drawing, screen: at, values };
  }
  private get picked(): Picked {
    const { drawn, at, tops, states } = this;
    const all = choices(drawn, at);
    const open = all
      .filter(({ path, states: list }) => !list && tops.includes(path))
      .map(({ key }): readonly [string, true] => [key, true]);
    const searched = all.flatMap(
      ({ key, kept }): readonly (readonly [string, readonly string[]])[] => {
        if (!kept?.endsWith("/search") || !states.has(kept)) {
          return [];
        }
        const chosen = states.get(kept);
        return [[key, chosen === undefined ? [] : typeof chosen === "string" ? [chosen] : chosen]];
      },
    );
    return Object.fromEntries([...open, ...searched]);
  }
  /**
   * The states that hold in a box, once somebody has said so, by the address that `keptAt` gives. Without any words about that, it
   * shows its first one.
   */
  private statesAt(at: string): readonly string[] | undefined {
    const { states, how } = this;
    const isChosen = states.has(at);
    const is = isChosen ? (states.get(at) ?? []) : (how.stateOf?.(at) ?? []);
    const all = typeof is === "string" ? statesWith(this.insideOf(at), is) : is;
    return all.length > 0 || isChosen ? all : undefined;
  }
  /** What stands in there, or what can be wrong with it when it's a field. */
  private insideOf(key: string): readonly Box[] {
    const { drawn } = this;
    const path = boxPathOf(key);
    const inside = insideOf(drawn, find(drawn, path).box);
    return [...inside.map((one) => whole(drawn, one)), ...statesBeside(drawn, path)];
  }
  private rowsIn({ entry }: Needed): number {
    let one = entry.parent;
    // In a row of another list, only what stands in there counts.
    while (one && !one.box.many) {
      if (one.box.scrolls && !this.long.has(one.path)) {
        return MANY;
      }
      one = one.parent;
    }
    return FEW;
  }
  /** What a box gets: a press follows its arrow, a field, a choice and a slider remember, and a switch turns. */
  private give(one: Needed, at: string): Values {
    const { own, entry, box, group } = one;
    const press = (): void => this.press(one, at);
    const choose = (next: number | string | readonly (string | number)[]): void => {
      this.chosen.set(at, next);
      this.revealOptionState(one, next);
      press();
      this.how.onChange();
    };
    const { value: first = "", ...filled } = this.how.isFilled ? filledOf(one) : {};
    const values: Values = {
      ...(box.kind === "slider" && { value: numberAt(at) }),
      ...filled,
      ...(own.includes("says") && { says: saysOf(one) }),
      ...this.cardOnFor(box, at),
    };
    if (own.includes("onPress")) {
      values["onPress"] = press;
    }
    if (own.includes("to")) {
      Object.assign(values, { to: "#", onPress: press });
    }
    if (own.includes("onType")) {
      values["onType"] = (text: string) => this.typed.set(at, text);
      // Whoever reads that gets the last letter, too. So nobody has to make the whole page anew for each of them.
      Object.defineProperty(values, "value", {
        enumerable: true,
        get: () => this.typed.get(at) ?? first,
      });
      if (this.stepsOf(one, at).length > 0) {
        // For a field, that's what a press is for a button.
        values["onEnter"] = press;
      }
    }
    if (own.includes("onFiles")) {
      // As with a choice, that's what a press is for a button. Nobody keeps the files.
      Object.assign(values, { onFiles: press, several: takesSeveral(box) });
    }
    if (own.includes("onChoose")) {
      Object.assign(values, { ...this.chosenIn(one, at, first), onChoose: choose });
    }
    if (own.includes("onToggle")) {
      values["on"] = this.turned.get(at) ?? box.on === true;
      values["onToggle"] = (isOn: boolean) => {
        this.turned.set(at, isOn);
        press();
        this.how.onChange();
      };
    }
    if (group === "on top" && !isInState(this.drawn, entry.box)) {
      values["onClose"] = () => this.turn(entry.path, false);
    }
    return values;
  }
  private cardOnFor(box: Box, at: string): Values {
    if (box.kind !== "button" || !box.many || !box.on) {
      return {};
    }
    const match = /^(.*)\/(\d+)$/.exec(at);
    if (!match) {
      return {};
    }
    const chosen = this.chosen.get(match[1] ?? "");
    const rowIndex = Number(match[2]);
    return { on: typeof chosen === "number" ? chosen === rowIndex : rowIndex === 0 };
  }
  /** What there is to choose from, and what somebody has chosen. */
  private chosenIn({ box }: Needed, at: string, first: unknown): Values {
    const stored = this.chosen.get(at);
    if (box.kind === "slider") {
      return typeof stored === "number" ? { value: stored } : {};
    }
    if (isStarChoice(box)) {
      const value = starValueOf(box, stored, first);
      const count = typeof value === "number" ? value : 0;
      return { value, options: starOptions(examplesOf(box).length, count) };
    }
    return { value: choiceValueOf(box, stored, first), options: choiceOptionsFor(box) };
  }
  /** Reveals a sibling `.onlyIn("<option>")` box when a choice picks an option matching one of its container's states. */
  private revealOptionState(
    one: Needed,
    next: number | string | readonly (string | number)[],
  ): void {
    if (one.box.kind !== "choice") {
      return;
    }
    const options = choiceOptionsFor(one.box);
    const normalize = (label: string): string =>
      label
        .trim()
        .replace(/(?:\s|:|\.{3}|…)+$/u, "")
        .toLowerCase();
    const labelOf = (opt: (typeof options)[number]): string =>
      typeof opt === "object" ? opt.says : String(opt);
    const pickedIds = Array.isArray(next) ? next : [next];
    for (let parent = one.entry.parent; parent; parent = parent.parent) {
      const kids = insideOf(this.drawn, parent.box).map((kid) => whole(this.drawn, kid));
      const knownStates = statesIn(kids);
      if (knownStates.length === 0) {
        continue;
      }
      const matchFor = (label: string): string | undefined => {
        const wanted = normalize(label);
        return knownStates.find((state) => state.toLowerCase() === wanted);
      };
      if (!options.some((opt) => matchFor(labelOf(opt)) !== undefined)) {
        continue;
      }
      const kept = writtenAt(this.drawn, parent.path);
      const matched = pickedIds
        .map((id) => options.find((opt) => optionId(opt) === id))
        .map((opt) => (opt === undefined ? undefined : matchFor(labelOf(opt))))
        .find((state) => state !== undefined);
      this.states.set(kept, matched);
      return;
    }
  }

  // --- what a press does

  private press(one: Needed, at: string): void {
    const steps = this.stepsOf(one, at);
    if (steps.length === 0 && this.pressRecipe(one, at)) {
      return;
    }
    const says = steps.flatMap((step) => (step.does === "say" ? [step.says] : []));
    if (says.length > 0) {
      this.how.onSay(says.join("\n"));
    } else if (steps.length === 0 && this.lacksArrow(one)) {
      this.how.onSay(`${readOn(this.tree, one.entry.path)} has no arrow yet`);
    }
    // Of several ways, it goes the first one.
    const step = steps.find(({ does }) => does !== "say");
    if (step) {
      this.take(step);
    }
  }
  /** Handles interactive form recipes without arrows: single-card selection (`button.many.on`) and `−`/`+` number steppers. */
  private pressRecipe(one: Needed, at: string): boolean {
    const { box } = one;
    if (box.kind !== "button") {
      return false;
    }
    if (box.many && box.on) {
      const match = /^(.*)\/(\d+)$/.exec(at);
      if (match) {
        this.chosen.set(match[1] ?? "", Number(match[2]));
        this.how.onChange();
        return true;
      }
    }
    return this.stepNumberField(one, at);
  }
  private stepNumberField({ box, entry }: Needed, at: string): boolean {
    if (box.words !== "−" && box.words !== "-" && box.words !== "+") {
      return false;
    }
    const parent = entry.parent;
    if (!parent || whole(this.drawn, parent.box).row !== true) {
      return false;
    }
    const target = insideOf(this.drawn, parent.box).find((kid) => {
      const own = whole(this.drawn, kid);
      return own.kind === "field" && own.takes === "number" && !own.disabled;
    });
    if (!target) {
      return false;
    }
    const prefix = at.slice(0, at.length - entry.path.length);
    const fieldAt = prefix + join(parent.path, target.name);
    const current = numberIn(this.typed.get(fieldAt), whole(this.drawn, target).words);
    this.typed.set(fieldAt, String(current + (box.words === "+" ? 1 : -1)));
    this.how.onChange();
    return true;
  }
  private lacksArrow({ box, entry }: Needed): boolean {
    const isPressed = box.kind === "button" || box.kind === "link";
    return isPressed && ![entry, ...holdersOf(entry)].some((from) => hasArrowFrom(this.tree, from));
  }
  /** A button without an arrow of its own follows that of the box that only holds it together with others. */
  private stepsOf(one: Needed, at: string): readonly Step[] {
    const { kind } = one.box;
    const isPart = kind === "button" || kind === "link";
    for (const from of isPart ? [one.entry, ...holdersOf(one.entry)] : [one.entry]) {
      const steps = stepsFrom(this.tree, this.at, from, at);
      if (steps.length > 0) {
        return steps;
      }
    }
    return [];
  }
  private take(step: Step): void {
    if (step.does === "state" || step.does === "fold") {
      const next =
        step.does === "state" || !this.isFoldOpen(step.box, step.state) ? step.state : undefined;
      this.states.set(step.box, next);
      this.how.onChange();
      return;
    }
    if (step.does === "go") {
      this.go(step.screen);
    }
    const path = "key" in step ? this.topNamed(step.key) : undefined;
    if (path === undefined) {
      this.how.onChange();
    } else {
      this.turn(path, step.does !== "hide" && !this.tops.includes(path));
    }
  }
  private isFoldOpen(box: string, state: string | readonly string[] | undefined): boolean {
    const wanted = state === undefined ? [] : typeof state === "string" ? [state] : state;
    const row = /\/(\d+)$/.exec(box)?.[1];
    const current =
      this.statesAt(box) ??
      this.statesAt(writtenAt(this.drawn, boxPathOf(box))) ??
      defaultStatesOf(this.insideOf(box), row === undefined ? undefined : Number(row));
    return wanted.length > 0 && wanted.every((one) => current.includes(one));
  }
  /** To the page that one came from, it's one step back. */
  private go(page: string): void {
    const { pages } = this;
    this.pages = pages.at(-2) === page ? pages.slice(0, -1) : [...pages, page];
    this.tops = [];
  }
  /** Opens something on top of the page, or closes it. */
  private turn(path: string, isOpen: boolean): void {
    const others = this.tops.filter((one) => one !== path);
    // What lies on top and holds it is open as well.
    const holding = this.topsWhere((one) => isIn(path, one.path));
    this.tops = isOpen ? [...new Set([...others, ...holding, path])] : others;
    this.how.onChange();
  }
  private topNamed(key: string | undefined): string | undefined {
    return topsOn(this.tree, this.at).find((one) => one.key === key)?.path;
  }
  private topsWhere(isIt: (one: Choice) => boolean): readonly string[] {
    return topsOn(this.tree, this.at)
      .filter(isIt)
      .map((one) => one.path);
  }

  // --- what there is to choose

  /** The states of the boxes on this page, and what can lie on top of it. */
  get looks(): readonly Looks[] {
    const { drawn, at, tops } = this;
    const all = choices(drawn, at);
    const closed = all.filter(({ path, states }) => !states && !tops.includes(path));
    // What isn't there right now shows no state either.
    const isThere = ({ key }: Choice): boolean =>
      !closed.some((one) => key.startsWith(`${one.key}/`));
    const states = all.filter((one) => one.states && isThere(one)).map((one) => this.statesOf(one));
    const onTop = all
      .filter((one) => !one.states && isThere(one))
      .map((one): Look => {
        const isOn = tops.includes(one.path);
        return { says: one.name, isOn, choose: () => this.turn(one.path, !isOn) };
      });
    return [...states, ...(onTop.length > 0 ? [{ name: "On top", all: onTop }] : [])];
  }
  private statesOf(one: Choice): Looks {
    const { name, path, kept = path, states = [], isAlwaysInOne = false } = one;
    const isSearch = kept.endsWith("/search");
    const inside = isSearch ? [] : this.insideOf(path);
    const first = inside.map(statesOf).find((all) => all.length > 0);
    const now = isSearch
      ? this.searchStatesAt(kept, path)
      : (this.statesAt(kept) ?? (isAlwaysInOne ? first : undefined) ?? []);
    const show = (state: string | undefined): void => {
      this.states.set(kept, state);
      this.how.onChange();
    };
    const all = states.map((says): Look => {
      // Where something is always there, one can also see that alone.
      const isAgain =
        !isAlwaysInOne && (isSearch ? now.includes(says) : isSame(statesWith(inside, says), now));
      return { says, isOn: now.includes(says), choose: () => show(isAgain ? undefined : says) };
    });
    return { name, all };
  }
  private searchStatesAt(kept: string, path: string): readonly string[] {
    if (this.states.has(kept)) {
      const chosen = this.states.get(kept);
      return chosen === undefined ? [] : typeof chosen === "string" ? [chosen] : chosen;
    }
    const raw = this.how.stateOf?.(path) ?? [];
    return typeof raw === "string" ? [raw] : raw;
  }

  // --- the drawing changes

  /** The drawing is another one now. Says whether this page is still there. */
  show(tree: Tree, to: Follow = (path) => path): boolean {
    const [before, page] = [this.at, to(this.at)];
    if (!entryAt(tree, page)) {
      return false;
    }
    const now = (key: string): string => key.split("/").map(to).join("/");
    this.tree = tree;
    this.pages = this.pages
      .map(to)
      .filter((one) => entryAt(tree, one))
      .filter((one, k, all) => one !== all[k - 1]);
    [this.states, this.typed, this.chosen, this.turned] = [
      new Map([...this.states].map(([key, is]) => [now(key), is])),
      new Map([...this.typed].map(([key, text]) => [now(key), text])),
      new Map([...this.chosen].map(([key, pick]) => [now(key), pick])),
      new Map([...this.turned].map(([key, isOn]) => [now(key), isOn])),
    ];
    this.long = new Set([...this.long].map(to));
    const known = topsOn(tree, page).map(({ path }) => path);
    this.tops = this.tops.map(to).filter((path) => known.includes(path));
    if (!isSame(seenOn(this.seen, before), seenOn(tree, page))) {
      this.draw();
    }
    return true;
  }
  /** From now on these boxes scroll, because there is more in them than fits. */
  lengthen(paths: readonly string[]): void {
    this.long = new Set([...this.long, ...paths]);
    this.draw();
  }
  private draw(): void {
    const { tree, long } = this;
    this.seen = tree;
    this.drawn =
      long.size === 0
        ? tree
        : { ...tree, boxes: tree.boxes.map((box) => scrolling(box, box.name, long)) };
  }
}
const boxPathOf = (key: string): string =>
  key
    .split("/")
    .filter((part) => !/^\d+$/.test(part) && part !== "search" && part !== "wrong")
    .at(-1) ?? key;

function starValueOf(box: Box, stored: unknown, first: unknown): unknown {
  if (box.several) {
    return Array.isArray(stored) ? stored : Array.isArray(first) ? first : [];
  }
  return typeof stored === "number" ? stored : typeof first === "number" ? first : null;
}
function choiceValueOf(box: Box, stored: unknown, first: unknown): unknown {
  if (box.several) {
    return Array.isArray(stored) ? stored : Array.isArray(first) ? first : [];
  }
  if (stored !== undefined && !Array.isArray(stored)) {
    return stored;
  }
  return typeof first === "number" || (typeof first === "string" && first !== "") ? first : null;
}
function numberIn(typed: string | undefined, fallback: string | undefined): number {
  const source = typed !== undefined && typed.trim() !== "" ? typed : fallback;
  const parsed = source !== undefined && source.trim() !== "" ? Number(source) : 0;
  return Number.isFinite(parsed) ? parsed : 0;
}
/** The boxes around this one that nobody presses, because they only hold some others together. */
function holdersOf({ parent }: Entry): readonly Entry[] {
  const { kind, many, over } = parent?.box ?? { kind: "screen" };
  return parent && kind === undefined && !many && over === undefined
    ? [parent, ...holdersOf(parent)]
    : [];
}
/** What one sees on a page: its boxes, the parts of other pages that it shows, and where arrows begin in all of those. */
function seenOn(tree: Tree, page: string): readonly unknown[] {
  const boxes = new Map<string, Box>();
  const look = (path: string): void => {
    const box = entryAt(tree, path)?.box;
    if (box && !boxes.has(path)) {
      boxes.set(path, box);
      for (const { box: inside } of entriesIn(tree, path)) {
        if (inside.same !== undefined) {
          look(find(tree, inside.same).path);
        }
      }
    }
  };
  look(page);
  const starts = tree.arrows.flatMap(({ from }) =>
    [...boxes.keys()].some((path) => isIn(from, path)) ? [from] : [],
  );
  return [[...boxes.values()], starts.sort()];
}
/** The same box, but those of these that are in it scroll. */
function scrolling(box: Box, path: string, long: ReadonlySet<string>): Box {
  if (![...long].some((one) => isIn(one, path))) {
    return box;
  }
  const inside = box.inside?.map((kid) => scrolling(kid, join(path, kid.name), long));
  return { ...box, ...(long.has(path) && { scrolls: true }), ...(inside && { inside }) };
}
