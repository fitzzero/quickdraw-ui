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
  readonly says: string;
  readonly isCode?: true;
  /** An address alone leads to what it says. */
  to?: string | undefined;
  /** All that belongs to the same link has the same one. */
  link?: Link;
  /** It's no word of that link, but what stands around those: a bracket, or the address. */
  isAround?: true;
  readonly star?: Star;
}
/** Some words in brackets, and an address in others right behind them. */
interface Link {
  readonly to: string;
  readonly host: string | undefined;
  /** One sees its words, and reads no other address there. Until somebody has looked at the whole line, nobody knows. */
  isOne?: boolean;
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
/**
 * Goes on from there to the end of an address, for as long as these signs `fit`. In "(see https://example.com/a_(b))", one of the two that
 * close belongs to it.
 */
function endIn(line: string, from: number, fit = isInAddress): number {
  const open: string[] = [];
  return follow(line, from, (one, at) => {
    const isEnd = one === "*" ? line[at + 1] === "*" : ")]}".includes(one) && open.pop() !== one;
    open.push(...(CLOSES[one] ?? []));
    return fit(one) && !isEnd;
  });
}
/** Whether a name stands before the host, as in https://bank.example@evil.example. Then one takes it for another one. */
function hasName(line: string, from: number): boolean {
  const end = endIn(line, from, (one) => isInAddress(one) && !"/?#".includes(one));
  return line.slice(from, end).includes("@");
}
/** Goes on from there to the end of a host and its port. What a sentence has right behind these belongs to neither. */
function endOfHost(line: string, from: number): number {
  // Only one that begins in a language without spaces goes on in it.
  const isAny = isJoined(line[from]);
  const isIn = (one: string): boolean =>
    /[\p{L}\p{N}\p{M}._-]/u.test(one) && (isAny || !isJoined(one));
  let end = follow(line, from, isIn);
  const port = follow(line, end + 1, (one) => one >= "0" && one <= "9");
  end = line[end] === ":" && port > end + 1 ? port : end;
  return "/?#".includes(line[end] ?? " ") ? end : Math.max(from, sentenceFrom(line, end));
}
/** Where an address ends of which this is the first letter behind `https://`. Nothing comes back when it's none. */
function endOfAddress(line: string, from: number): number | undefined {
  if (!isInside(line[from]) || hasName(line, from)) {
    return undefined;
  }
  const end = endOfHost(line, from);
  return "/?#".includes(line[end] ?? " ") ? sentenceFrom(line, endIn(line, end)) : end;
}
/** Where the sentence goes on behind an address that seems to end there. */
function sentenceFrom(line: string, end: number): number {
  let from = end;
  while (LAST.includes(line[from - 1] ?? " ")) {
    from--;
  }
  return from;
}
/** Only a whole address has a host, and none such as `mailto:`. */
const hostOf = (address: string): string | undefined =>
  /^https?:\/\/(?:www\.)?([^/?#]*)/i.exec(address)?.[1]?.toLowerCase();
/**
 * Whether somebody means this as the address of a link. Beside a whole one, that's something on the same site, a letter or a call. As for an
 * address alone, no name stands before its host.
 */
const isAddress = (to: string): boolean =>
  /^(https?:\/\/[^/?#]|mailto:.|tel:.|[#?]|\.{0,2}\/(?!\/))/i.test(to) &&
  isSafe(to) &&
  hostOf(to)?.includes("@") !== true;

/** Whether an address would also be one without any brackets. */
function isAlone(address: string): boolean {
  const [start] = /^https?:\/\//i.exec(address) ?? [];
  return start !== undefined && endOfAddress(address, start.length) === address.length;
}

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
  /**
   * Some words in brackets can be a link when an address follows in brackets of its own. `end` is right behind the words. Whatever comes of
   * it, nothing around it is one any more, and nobody reads that address again.
   */
  private link(end: number, from: number | undefined): void {
    const { line, pieces } = this;
    const bracket = from !== undefined && line[end] === "(" ? pieces[from] : undefined;
    const close = bracket ? ((this.closed ??= closedIn(line)).get(end) ?? 0) : 0;
    const to = line.slice(end + 1, Math.max(end + 1, close));
    if (!bracket || !isAddress(to)) {
      return;
    }
    const link: Link = { to, host: hostOf(to) };
    bracket.isAround = true;
    for (const one of pieces.slice(from)) {
      one.link = link;
    }
    const around = { link, isAround: true } as const;
    const alone = isAlone(to) ? to : undefined;
    pieces.push({ says: "](", ...around }, { says: to, to: alone, ...around });
    pieces.push({ says: ")", ...around });
    [this.open, this.at] = [[], close + 1];
  }
}

/** Finds out which stars belong together. Bold words that begin in a link end in it. */
function pair(pieces: readonly Piece[]): void {
  const open: Piece[] = [];
  let [link, least]: [Link | undefined, number] = [undefined, 0];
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

// --- what one reads in the end

/** All that has no shape: a "\0", a joiner, a hair's breadth of space. Of all spaces, one sees those as wide as the one of a keyboard. */
const UNSEEN = /(?![ \t\u00a0\u2000-\u2005\u2007\u3000])[\p{C}\p{Z}\p{DI}\u2800\ufffc]/gu;
const seenOf = ({ says, star }: Piece): string => (star?.turn ? "" : says.replaceAll(UNSEEN, ""));
/** Where one sees the letters of a piece. */
interface Place {
  readonly piece: Piece;
  readonly from: number;
  readonly to: number;
}
/** A line as one sees it, and all pieces with letters in there. The brackets around a link have none. */
function seenIn(pieces: readonly Piece[]): readonly [seen: string, places: readonly Place[]] {
  const places: Place[] = [];
  let seen = "";
  for (const piece of pieces) {
    const from = seen.length;
    seen += piece.isAround && piece.link?.isOne ? "" : seenOf(piece);
    if (seen.length > from) {
      places.push({ piece, from, to: seen.length });
    }
  }
  return [seen, places];
}

/** An address that one reads in there, with all that hangs on it. */
interface Read {
  readonly from: number;
  readonly to: number;
  readonly host: string;
  /** From here on, one can also read another host in it, as in https://a.example/?to=https://b.example. */
  other: number;
}
/** What stands before a host. Some signs only look like those of "https://", and one takes them for these. */
const STARTS =
  /(?:https?[^\p{L}\p{N}\s]{3,}|:\/\/[^\p{L}\p{N}\s]*)(?:www\.)?|www\.[^\p{L}\p{N}\s]*/giu;
function addressesIn(seen: string): readonly Read[] {
  const all: Read[] = [];
  const starts = new RegExp(STARTS);
  for (let found = starts.exec(seen); found; found = starts.exec(seen)) {
    const [{ 0: sign, index: from }, behind] = [found, starts.lastIndex];
    if (isBlank(seen[behind])) {
      continue;
    }
    const end = endOfHost(seen, behind);
    // Each of these looks no further than to the slashes of the next one.
    const isNamed = sign.includes("//") && hasName(seen, behind);
    const host = isNamed ? "@" : seen.slice(behind, end).toLowerCase();
    const last = all.at(-1);
    if (last && from < last.to && host !== last.host) {
      last.other = Math.min(last.other, from);
    }
    if (!last || end > last.to) {
      // In one that somebody has made shorter, it goes on behind the dots.
      const to = endIn(seen, end, (one) => one === "…" || isInAddress(one));
      all.push({ from, to, host, other: Infinity });
    }
    starts.lastIndex = Math.max(behind, end);
  }
  return all;
}
/**
 * Some signs without a shape turn around what stands beside them. And between letters that one reads from the right, an address can also
 * stand there backwards. Then nobody knows what one reads, as long as there is all that an address needs.
 */
const isTurned = (line: string, seen: string): boolean =>
  /\/\/:|\.www/i.test(seen) || (/\p{Bidi_C}/u.test(line) && /\/.*\/|w.*w.*w/i.test(seen));

/** Whether one reads this address there, and nothing else hangs on its host. */
function isRead(seen: string, from: number, address: string): boolean {
  const at = address.indexOf("//") + 2;
  const host = (line: string, start: number): string => line.slice(start, endOfHost(line, start));
  return host(seen, from + at) === host(address, at) && !hasName(seen, from + at);
}
/** Whether a piece in an address leads elsewhere. One that says itself where it leads can stand in any other address. */
function isLie(seen: string, { piece, from, to: end }: Place, { host, other }: Read): boolean {
  const { link, to: says } = piece;
  const to = link?.isOne ? link.to : says;
  if (to === says) {
    return to !== undefined && !isRead(seen, from, to);
  }
  return link?.host !== host || other < end;
}
/**
 * All pieces that lie. Whoever reads an address believes that a link in it leads there, also when somebody has put it together from several
 * links, or from a link and the words beside it.
 */
function* liesIn(line: string, pieces: readonly Piece[]): Generator<Piece> {
  const [seen, places] = seenIn(pieces);
  if (isTurned(line, seen)) {
    yield* pieces.filter(({ link }) => link?.isOne);
  }
  let first = 0;
  for (const read of addressesIn(seen)) {
    while ((places[first]?.to ?? Infinity) <= read.from) {
      first++;
    }
    for (let k = first; (places[k]?.from ?? Infinity) < read.to; k++) {
      const place = places[k] as Place;
      if (isLie(seen, place, read)) {
        yield place.piece;
      }
    }
  }
}
/** Finds out which links are one. All others stay as they were typed. */
function check(line: string, pieces: readonly Piece[]): void {
  for (const one of pieces) {
    if (one.link && !one.isAround && seenOf(one).trim() !== "") {
      one.link.isOne = true;
    }
  }
  for (let round = 1; ; round++) {
    const lies = [...liesIn(line, pieces)];
    if (!lies.some(({ link }) => link?.isOne)) {
      for (const one of lies) {
        one.to = undefined;
      }
      return;
    }
    // The brackets around those are there again. So one reads another line, and whoever still lies in that one gets no link at all.
    for (const { link } of round === 1 ? lies : pieces) {
      if (link) {
        link.isOne = false;
      }
    }
  }
}
function* marksIn(line: string): Generator<Stretch> {
  const pieces = new Reader(line).read();
  pair(pieces);
  if (pieces.some(({ link, to }) => link !== undefined || to !== undefined)) {
    check(line, pieces);
  }
  let deep = 0;
  for (const { says, isCode, to, star, link, isAround } of pieces) {
    const own = link?.isOne ? link.to : undefined;
    if (star?.turn) {
      deep += star.turn;
    } else if (own === undefined || !isAround) {
      yield { says, isCode, to: own ?? to, isBold: deep > 0 || undefined };
    }
  }
}

/** At least three backticks at the beginning of a line, and none behind them. */
const FENCE = /^ {0,3}(`{3,})([^`]*)$/;
/** All letters behind one of these stand the other way round, also those of an address. */
const TURNED = /[\u202d\u202e]/;
/**
 * A mark ends in the line that it has begun in. So one that nobody has ended does nothing to other lines. Between two fences, all is code
 * and stays as it is, and so do the fences. The same goes for a line in which one would read another address than the one that stands there.
 */
function* linesIn(typed: string): Generator<Stretch> {
  let fence = "";
  for (const [k, line] of typed.split(/\r\n?|\n/).entries()) {
    if (k > 0) {
      yield { says: "\n" };
    }
    const [, ticks = "", info = ""] = FENCE.exec(line) ?? [];
    if (fence === "" && ticks === "" && !TURNED.test(line)) {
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
