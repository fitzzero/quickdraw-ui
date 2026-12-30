// What people type, as words of which some stand out: `code`, [a link](/plans/7), an address such as https://example.com, and **bold
// words**. Only what is certain is one of these. Whatever isn't, such as a mark that nobody has ended, stays as it was typed.
//
// Strangers type it too, and as much as they like. So nothing in here goes through the same letters again and again: a line that is a
// hundred thousand brackets long takes no more time than any other.
import type { Stretch, Words } from "#engine/marks";
import { joined } from "#marks/words";
import { isSafe } from "#twin/html";

/** Some letters of a line. */
interface Piece {
  says: string;
  readonly isCode?: true;
  /** Where they lead. */
  to?: string;
  /** All pieces between the same two brackets have the same number. An address that stands there alone has none. */
  link?: number;
  readonly star?: Star;
}
/** Two stars, and whether bold words can begin or end there. When they do, `turn` says it: 1 at their beginning, and -1 at their end. */
interface Star {
  readonly opens: boolean;
  readonly closes: boolean;
  turn?: 1 | -1;
}

const isWord = (one = ""): boolean => /[\p{L}\p{N}]/u.test(one);
/** Nobody puts a space between two words of these. So a mark can begin right behind such a letter, and an address ends before one. */
const isJoined = (one = ""): boolean =>
  /[\p{scx=Han}\p{scx=Hira}\p{scx=Kana}\p{scx=Hang}\p{scx=Thai}\p{scx=Laoo}\p{scx=Khmr}\p{scx=Mymr}]/u.test(
    one,
  );
/** It belongs to a word or to a number. A mark in the middle of one is something else, as in "don`t" and "2**3". */
const isInside = (one?: string): boolean => isWord(one) && !isJoined(one);
const isBlank = (one = " "): boolean => /\s/.test(one);
/** Goes on from there for as long as the letters fit, and says where that ends. */
function follow(line: string, from: number, fits: (one: string, at: number) => boolean): number {
  let at = from;
  while (at < line.length && fits(line[at] as string, at)) {
    at++;
  }
  return at;
}

// --- addresses

const CLOSES: Readonly<Record<string, string>> = { "(": ")", "[": "]", "{": "}" };
/** No address has one of these, wherever it stands. */
const NEVER = '<>"`\\';
/** At the end of an address, these belong to the sentence around it. */
const LAST = "?!.,:;*_~'|([{";
/** Of all signs, only those of a keyboard can stand in an address. Behind any other one, such as "…" or "」", the sentence goes on. */
const isInAddress = (one: string): boolean =>
  one > "~" ? /[\p{L}\p{N}\p{M}]/u.test(one) && !isJoined(one) : one > " " && !NEVER.includes(one);
/** Where an address ends of which this is the first letter behind `https://`. Nothing comes back when it's none. */
function endOfAddress(line: string, from: number): number | undefined {
  // With a name before its host, as in https://bank.example@evil.example, one takes it for another one.
  const named = follow(line, from, (one) => isInAddress(one) && !"/?#".includes(one));
  if (!isInside(line[from]) || line.slice(from, named).includes("@")) {
    return undefined;
  }
  let end = follow(line, from, (one) => isInAddress(one) && /[\p{L}\p{N}\p{M}._-]/u.test(one));
  const port = follow(line, end + 1, (one) => one >= "0" && one <= "9");
  end = line[end] === ":" && port > end + 1 ? port : end;
  if ("/?#".includes(line[end] ?? " ")) {
    // In "(see https://example.com/a_(b))", one of the two that close belongs to it.
    const open: string[] = [];
    end = follow(line, end, (one, at) => {
      const isEnd = one === "*" ? line[at + 1] === "*" : ")]}".includes(one) && open.pop() !== one;
      open.push(...(CLOSES[one] ?? []));
      return isInAddress(one) && !isEnd;
    });
  }
  return sentenceFrom(line, end);
}
/** Where the sentence goes on behind an address that seems to end there. */
function sentenceFrom(line: string, end: number): number {
  let from = end;
  while (LAST.includes(line[from - 1] ?? " ")) {
    from--;
  }
  return from;
}
/** Whether somebody means this as the address of a link. Beside a whole one, that's something on the same site, a letter or a call. */
const isAddress = (to: string): boolean =>
  /^(https?:\/\/[^/]|mailto:.|tel:.|[#?]|\.{0,2}\/(?!\/))/i.test(to) && isSafe(to);
const hostOf = (address: string): string | undefined =>
  /^(?:https?:\/\/)?(?:www\.)?([^/?#]*)/i.exec(address)?.[1]?.toLowerCase();
/** Whoever reads an address in the words of a link believes that it leads there. */
const isHonest = (says: string, to: string): boolean =>
  (says.match(/\b(?:https?:\/\/|www\.)[^\s/?#]+/gi) ?? []).every(
    (one) => hostOf(one.slice(0, sentenceFrom(one, one.length))) === hostOf(to),
  );

// --- the marks of a line

/** Where each bracket is closed that could have an address in it. */
function closedIn(line: string): ReadonlyMap<number, number> {
  const closed = new Map<number, number>();
  let open: number[] = [];
  for (let at = 0; at < line.length; at++) {
    const one = line[at] as string;
    const from = one === ")" ? open.pop() : undefined;
    if (from !== undefined) {
      closed.set(from, at);
    } else if (one === "(") {
      open.push(at);
    } else if (open.length > 0 && (isBlank(one) || NEVER.includes(one))) {
      open = [];
    }
  }
  return closed;
}
/** Two stars begin some bold words, or end them. In a sum such as x**2 + y**2, and in f(**a, **b), they're something else. */
function starOf(before: string | undefined, after: string | undefined): Star {
  const isSum = isInside(after) && (!isWord(before) || /\d/.test(after ?? ""));
  return { opens: !isBlank(after) && !isInside(before), closes: !isBlank(before) && !isSum };
}

const SIGNS = /`+|\*+|!?\[|\]|https?:\/\//gi;
/** Reads a line once, from its first letter to its last one. Nothing in code is read any further, and links count before bold words. */
class Reader {
  readonly pieces: Piece[] = [];
  private readonly line: string;
  /** All letters before this one are in a piece. */
  private at = 0;
  /** The brackets that nobody has closed yet, by the number of their piece. A picture has none: what stands there is no link. */
  private open: (number | undefined)[] = [];
  private closed: ReadonlyMap<number, number> | undefined;
  /** So many backticks don't come once more in this line. */
  private readonly lonely = new Set<number>();

  constructor(line: string) {
    this.line = line;
  }
  read(): readonly Piece[] {
    const { line, pieces } = this;
    const signs = new RegExp(SIGNS);
    for (let found = signs.exec(line); found; found = signs.exec(line)) {
      this.take(found.index);
      this.sign(found[0], found.index, signs.lastIndex);
      signs.lastIndex = Math.max(this.at, signs.lastIndex);
    }
    this.take(line.length);
    return pieces;
  }
  /** All letters up to this one that are in no piece yet are one. */
  private take(to: number, more: Omit<Piece, "says"> = {}): void {
    if (to > this.at) {
      this.pieces.push({ says: this.line.slice(this.at, to), ...more });
      this.at = to;
    }
  }
  private sign(sign: string, at: number, end: number): void {
    const { line, open, pieces } = this;
    const before = line[at - 1];
    if (sign === "**") {
      this.take(end, { star: starOf(before, line[end]) });
    } else if (sign === "]") {
      this.link(end, open.pop());
    } else if (sign.endsWith("[")) {
      open.push(sign === "[" ? pieces.length : undefined);
      this.take(end);
    } else if (sign.endsWith("/") && !isInside(before)) {
      const last = endOfAddress(line, end) ?? 0;
      this.take(last, { to: line.slice(at, last) });
    } else if (sign.startsWith("`") && !isInside(before)) {
      this.code(end, sign.length);
    }
  }
  /** It ends at as many backticks as it has begun with. One alone can also be a sign, such as that for a foot or a minute. */
  private code(from: number, many: number): void {
    const { line, lonely, pieces } = this;
    const runs = /`+/g;
    runs.lastIndex = from;
    let next = lonely.has(many) ? null : runs.exec(line);
    while (next && next[0].length !== many) {
      next = runs.exec(line);
    }
    if (!next) {
      lonely.add(many);
      return;
    }
    const says = line.slice(from, next.index);
    if (says.trim() !== "" && (many > 1 || says.trim() === says)) {
      pieces.push({ says, isCode: true });
      this.at = runs.lastIndex;
    }
  }
  /** Some words in brackets are a link when an address follows in brackets of its own. `end` is right behind the words. */
  private link(end: number, from: number | undefined): void {
    const { line, pieces } = this;
    if (from === undefined || line[end] !== "(") {
      return;
    }
    const close = (this.closed ??= closedIn(line)).get(end) ?? 0;
    const to = line.slice(end + 1, Math.max(end + 1, close));
    if (!isAddress(to)) {
      return;
    }
    // Whether it's one or not, nothing around it can be one any more.
    this.open = [];
    const [bracket, ...inside] = pieces.slice(from);
    const says = inside.map((one) => one.says).join("");
    if (bracket && says.trim() !== "" && isHonest(says, to)) {
      bracket.says = "";
      for (const one of inside) {
        [one.to, one.link] = [to, from];
      }
      this.at = close + 1;
    }
  }
}

/** Finds out which stars belong together. Bold words that begin in a link end in it. */
function pair(pieces: readonly Piece[]): void {
  const open: Piece[] = [];
  let [link, least]: [number | undefined, number] = [undefined, 0];
  for (const one of pieces) {
    const { star } = one;
    if (one.link !== link) {
      open.length = link === undefined ? open.length : least;
      [link, least] = [one.link, one.link === undefined ? 0 : open.length];
    }
    const start = star?.closes && open.length > least ? open.pop()?.star : undefined;
    if (star && start) {
      [start.turn, star.turn] = [1, -1];
    } else if (star?.opens) {
      open.push(one);
    }
  }
}
function* marksIn(line: string): Generator<Stretch> {
  const pieces = new Reader(line).read();
  pair(pieces);
  let deep = 0;
  for (const { says, isCode, to, star } of pieces) {
    if (star?.turn) {
      deep += star.turn;
    } else {
      yield { says, isCode, to, isBold: deep > 0 || undefined };
    }
  }
}

/** At least three backticks at the beginning of a line, and none behind them. */
const FENCE = /^ {0,3}(`{3,})([^`]*)$/;
/**
 * A mark ends in the line that it has begun in. So one that nobody has ended does nothing to other lines. Between two fences, all is code
 * and stays as it is, and so do the fences.
 */
function* linesIn(typed: string): Generator<Stretch> {
  let fence = "";
  for (const [k, line] of typed.split(/\r\n?|\n/).entries()) {
    if (k > 0) {
      yield { says: "\n" };
    }
    const [, ticks = "", info = ""] = FENCE.exec(line) ?? [];
    if (fence === "" && ticks === "") {
      yield* marksIn(line);
    } else {
      yield { says: line };
      const isEnd = fence !== "" && ticks.startsWith(fence) && info.trim() === "";
      fence = isEnd ? "" : fence || ticks;
    }
  }
}

/**
 * Words that somebody has typed, for a `text` or a `title`: `marked(message.says)`. In there, `**bold**`, `` `code` ``,
 * `[words](address)` and an address such as `https://example.com` stand out. All else stays as it was typed.
 */
export const marked = (typed: string): Words => {
  // As for other words: what a server sends can be nothing, or a number.
  const says = typeof typed === "object" ? "" : `${typed ?? ""}`;
  return joined([...linesIn(says)], says);
};
