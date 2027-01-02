// A day, a time, a color or a field for files while a page runs. What stands in its element is the same for everybody, such as "2027-03-12",
// and code gets that. What lies on the element says it as its reader writes it (src/twin/picked.ts).
import type { Picks } from "#bones/tree";
import { type Part, typedIn } from "#engine/given";
import type { Cell } from "#engine/page";
import { colorIn, HINTS, ITS_OWN, NO_COLOR, OUR, OWNS, TYPED } from "#twin/picked";
import { hintIn } from "#twin/says";
import { focusFirst } from "#web/focus";
import { SOON, Waiting } from "#web/waiting";

/** What one can read there, the longest words first, and as what: that's the `data-reads` of its element. */
export interface Ways {
  readonly as: string;
  readonly ways: readonly string[];
}

/** So many days and times can come at once, and nobody has to wait for them. Hardly any form has more. */
const MANY = 6;
/**
 * Since Android 14, Chrome only shows somebody the pictures that they have already when a field asks for pictures alone: no camera. With one
 * more kind that nothing is of, it lets them choose between both (https://issues.chromium.org/issues/40937303). No other browser needs that.
 */
const CAMERA = ",android/allowCamera";

export class Picked {
  private readonly all = new Set<Element>();
  /** Those that have just come, and those in which something else stands since somebody has looked how much room there is. */
  readonly anew = new Set<HTMLInputElement>();
  /** What we have written onto each of them. Others can have made something else of it since then, as a translator does, and that stays. */
  private readonly told = new WeakMap<Element, string>();
  /** All that their words come from, and how much room there was for them. */
  private seen = new WeakMap<Element, string>();
  /** What each of them is for a browser. */
  private readonly kinds = new WeakMap<Element, Picks>();
  /** These have just come, and are only fields for words yet. So are those that wait. */
  private readonly bare: HTMLInputElement[] = [];
  private readonly waiting = new Waiting<HTMLInputElement>((field) => this.complete(field));
  /** So many have come in the last moment, and when the last of them did. */
  private recent = { many: 0, last: 0 };

  has(field: unknown): field is HTMLInputElement {
    return this.all.has(field as Element);
  }
  /** There is a new one. `isShown`: on a page that somebody sees. */
  begin(field: HTMLInputElement, picks: Picks, isShown: boolean): void {
    this.all.add(field);
    this.anew.add(field);
    this.kinds.set(field, picks);
    if (field.accept === "image/*" && /Android.*Chrome/.test(navigator.userAgent)) {
      field.accept += CAMERA;
    }
    if (!isShown) {
      this.complete(field);
    } else if (isBare(field)) {
      // Whatever code gives, a field for words takes it. But what is no day counts as nothing.
      field.value = takenFor(picks, field.value);
      this.bare.push(field);
    }
  }
  /**
   * All that are new have come. Now they get what the browser has for a day or a time. Firefox takes two milliseconds for each of them,
   * longer than for all else in a row. So where many come at once, they wait for it. One reads the same on them meanwhile.
   */
  come(): void {
    const all = this.bare.splice(0);
    if (all.length === 0) {
      return;
    }
    const { many, last } = this.recent;
    const now = performance.now();
    this.recent = { many: (now - last < SOON ? many : 0) + all.length, last: now };
    for (const field of all) {
      if (this.recent.many > MANY) {
        this.waiting.add(field);
      } else {
        this.complete(field);
      }
    }
  }
  private complete(field: HTMLInputElement): void {
    // With another drawing, it can have become something else meanwhile.
    if (isBare(field)) {
      const hasFocus = field.matches(":focus");
      field.type = this.kinds.get(field) as Picks;
      if (hasFocus) {
        // Otherwise, Safari would lead nobody to the first part of a day, and no key would do anything.
        field.blur();
        focusFirst([field]);
      }
    }
  }
  /** All that are still on the page. */
  on(root: Element): readonly HTMLInputElement[] {
    const all = [...this.all].filter((field) => root.contains(field) || !this.all.delete(field));
    return all as HTMLInputElement[];
  }

  /**
   * Its hint, or what is chosen. Nothing comes back as long as all is as it was: a table can have hundreds of days, and mostly somebody
   * does something else on that page.
   */
  waysIn(field: HTMLInputElement, part: Part, cell: Cell, wide: number): Ways | undefined {
    const { value, validity } = field;
    const hint = hintIn(part, cell).replaceAll(/[\r\n]/g, "");
    const isHint = isEmpty(field, typedIn(cell, part.given[cell.at]));
    const isHalf = !isHint && validity.badInput;
    const now = [wide, cell.look.words.size, isHint, isHalf, value, hint].join(" ");
    this.anew.delete(field);
    if (this.seen.get(field) === now) {
      return undefined;
    }
    this.seen.set(field, now);
    // Only the browser knows half of a day, so it shows that itself, and as pale as a hint. In Safari, one couldn't tell it from a whole one.
    return isHint
      ? { as: `${OUR} ${HINTS}`, ways: [hint] }
      : isHalf
        ? { as: `${OUR} ${HINTS} ${OWNS}`, ways: [""] }
        : { as: OUR, ways: waysToSay(cell.picks, value) };
  }
  /** Another font has come, so nothing counts any more that somebody has measured. */
  forget(): void {
    this.seen = new WeakMap();
  }
  /** Writes one of them there. */
  tell(field: HTMLInputElement, says: string, as?: string): void {
    const read = readOn(field);
    const { reads: was } = field.dataset;
    if (as && was !== as) {
      field.dataset["reads"] = as;
    }
    setStyle(read, "--c", field.type === "color" && !readsHint(field) ? field.value : "");
    // On a page that a build has written, the hint is there already.
    const before = this.told.get(field) ?? (was === HINTS && readsHint(field) ? says : undefined);
    if (before !== says) {
      (read.firstElementChild as Element).textContent = says;
    }
    this.told.set(field, says);
  }
  /** Whether the browser itself shows what stands in there. On a phone, nobody types into the parts of a day. */
  showsItself(field: Element): boolean {
    return (
      field.matches(TYPED + ITS_OWN) ||
      (field.matches(`${TYPED}:focus`) && matchMedia("(hover:hover)").matches)
    );
  }

  /**
   * Whether somebody still types the year of a day. In Chrome and Safari, there's a whole day after each digit of that: in the year 2, then
   * 20, then 202. Nobody means any of these before they go on.
   */
  isHalf(field: HTMLInputElement): boolean {
    return field.matches("[type=date]:focus") && field.value.startsWith("0");
  }
  /** Opens what the device has for a day or a time. A color does so by itself. Says whether it's open now: not where nobody can choose. */
  open(field: unknown): boolean {
    try {
      if (this.has(field)) {
        this.waiting.end(field);
        if (field.matches(TYPED)) {
          field.showPicker();
          return true;
        }
      }
    } catch {
      // One can still type there.
    }
    return false;
  }
}

/** Whether it's only a field for words yet. A build has written what each one is, and with a color, the page that runs does so, too. */
const isBare = (field: Element): boolean => !field.hasAttribute("type");
/** What lies on its element, and whether that's the hint. */
export const readOn = (field: Element): HTMLElement => field.nextElementSibling as HTMLElement;
export const readsHint = (field: Element): boolean => field.matches(`[data-reads~=${HINTS}]`);
export function setStyle({ style }: HTMLElement, name: string, value: string): void {
  if (style.getPropertyValue(name) !== value) {
    style.setProperty(name, value);
  }
}
/**
 * Whether nothing is chosen there. `value` is what code gives, because the element of a color always has one. And nobody ever reads there which
 * files somebody has chosen, not even before code has heard of them.
 */
const isEmpty = (field: HTMLInputElement, value: string): boolean =>
  field.type === "color"
    ? field.value === NO_COLOR && !colorIn(value)
    : field.type === "file" || (field.value === "" && !field.validity.badInput);

/** A day has no time zone. In that of a device, it would be the day before for half of the world. */
const UTC = { timeZone: "UTC" } as const;
const dayWith = (month: "long" | "short" | "numeric"): Intl.DateTimeFormat =>
  new Intl.DateTimeFormat(undefined, { day: "numeric", month, year: "numeric", ...UTC });
/** The same day in fewer and fewer letters. Its year always has all digits, or one couldn't tell which of three numbers it is. */
let days: readonly Intl.DateTimeFormat[] | undefined;
let time: Intl.DateTimeFormat | undefined;
function waysToSay(picks: Picks | undefined, value: string): readonly string[] {
  const moment = new Date(picks === "date" ? `${value}T00:00Z` : `1970-01-01T${value}Z`);
  // A color, or a year with more than four digits.
  if (Number.isNaN(moment.getTime())) {
    return [value];
  }
  days ??= [dayWith("long"), dayWith("short"), dayWith("numeric")];
  time ??= new Intl.DateTimeFormat(undefined, { timeStyle: "short", ...UTC });
  return (picks === "date" ? days : [time]).map((one) => one.format(moment));
}

const asked: Partial<Record<Picks, HTMLInputElement>> = {};
/** What a browser makes of a value: nothing of a day that isn't one, and a color in small letters. */
export function takenFor(picks: Picks, value: string): string {
  const field = (asked[picks] ??= document.createElement("input"));
  field.type = picks;
  field.value = picks === "color" ? (colorIn(value) ?? NO_COLOR) : value;
  return field.value;
}
