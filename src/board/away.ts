// Deletes a box, whatever others need of it. A part that somebody else repeats goes to the first one who does,
// and all others repeat it from there. So a hand's delete is never refused, and everything else looks as it did
// before.
import type { Change } from "#bones/act";
import { around, entriesIn, entryAt, isIn, join, nameIn, whole } from "#bones/address";
import { change } from "#bones/change";
import { listIn, pointingInto } from "#bones/edit";
import {
  type Arrow,
  asOf,
  type Box,
  entries,
  type Entry,
  type Facts,
  isForPages,
  isMistake,
  isSame,
  type Tree,
  WRONG,
} from "#bones/tree";
import { pagesWith } from "#board/as-shown";
import { freeName } from "#board/fit";
import { now } from "#board/follow";
import { isAsUsual, isInStates, isSeenElse, keepOnly } from "#board/keep-only";
import { Work } from "#board/work";

/** What a box gets from the part that it repeats, unless it says something else itself. */
const LENT = [
  "wide",
  "high",
  "thick",
  "turned",
  "placed",
  "rest",
  "many",
  "scrolls",
  "at",
  "onlyIn",
] as const;

/** How a box goes. */
export interface Away {
  readonly changes: readonly Change[];
  /** The parts in there that somebody else needs: from where they were to where they are now. */
  readonly given: ReadonlyMap<string, string>;
}
/** The changes that delete this box. */
export function away(tree: Tree, path: string): Away {
  const work = new Work(tree);
  goOut(work, path);
  tieAgain(work, tree);
  if (work.isStuck) {
    // The language says why it can't be, and nothing else happens.
    return { changes: [{ do: "remove", box: path }], given: new Map() };
  }
  // One that went into another part in there has gone along with that one.
  const given = [...work.given].filter(([, to]) => !isIn(to, path));
  return { changes: work.changes, given: new Map(given) };
}

/** The box goes, and whatever others need of it goes to them. */
function goOut(work: Work, path: string): void {
  shorten(work, path);
  for (let need = needIn(work.tree, path); need; need = needIn(work.tree, path)) {
    handOver(work, need);
    if (work.isStuck) {
      break;
    }
  }
  if (entryAt(work.tree, path)) {
    letGo(work, path);
    work.do({ do: "remove", box: path });
  }
}

const pageOf = (path: string): string => path.split(".")[0] ?? path;
/**
 * Whoever repeats a box that only repeats another one itself does that without it from now on. So each part in
 * there has all of its users at once.
 */
function shorten(work: Work, gone: string): void {
  const endOf = (part: string): string => {
    const { same } = work.boxAt(part);
    return same === undefined ? part : endOf(same);
  };
  let all = pointingInto(work.tree, gone).filter(({ box }) => isIn(box.same ?? "", gone));
  while (all.length > 0) {
    for (const { path, box } of all) {
      const same = endOf(box.same ?? "");
      if (same !== box.same) {
        // What those in between have said about themselves, this one says itself from now on.
        const facts = saidBetween(whole(work.tree, box), work.boxAt(same), box, path);
        showFrom(work, path, same);
        say(work, path, facts, facts.rest);
      }
    }
    all = all.flatMap(({ path }) => usersOf(work.tree, path));
  }
}
function saidBetween(all: Box, part: Box, { over, ...own }: Box, path: string): Facts {
  const lent = ([...LENT, "as"] as const).filter(
    (fact) => own[fact] === undefined && all[fact] !== part[fact],
  );
  const facts = Object.fromEntries(lent.map((fact) => [fact, all[fact]])) as Facts;
  const { onlyIn: _state, ...others } = facts;
  if (!path.includes(".")) {
    // A page is always there, and it lies on nothing.
    return others;
  }
  const isOver = over === undefined && all.over !== part.over;
  return { ...facts, ...(isOver && { over: pageOf(path) }) };
}
/** A part of the box that goes, and all those who repeat it and stay. */
interface Need {
  readonly part: string;
  readonly users: readonly Entry[];
  /** They, and whoever repeats something else in there and stays. */
  readonly all: readonly Entry[];
}
/** The first part in there that somebody needs who stays, or who goes to somebody else together with such a part. */
function needIn(tree: Tree, gone: string): Need | undefined {
  const all = pointingInto(tree, gone).filter(({ box }) => isIn(box.same ?? "", gone));
  const parts = new Set<string>();
  const stays = ({ path }: Entry): boolean =>
    !isIn(path, gone) || [...parts].some((part) => isIn(path, part));
  for (let before = -1; before < parts.size; ) {
    before = parts.size;
    all.filter(stays).forEach(({ box }) => parts.add(box.same ?? ""));
  }
  const part = parts.size > 0 && entriesIn(tree, gone).find(({ path }) => parts.has(path))?.path;
  if (!part) {
    return undefined;
  }
  const those = all.filter(stays);
  const users = those.filter(({ box }) => box.same === part);
  // Best it goes to somebody who isn't in there themselves.
  const isOwn = ({ path }: Entry): boolean => isIn(path, gone);
  return {
    part,
    users: [...users.filter((one) => !isOwn(one)), ...users.filter(isOwn)],
    all: those,
  };
}
/** Whoever repeats exactly this box. */
const usersOf = (tree: Tree, part: string): readonly Entry[] =>
  pointingInto(tree, part).filter(({ box }) => box.same === part);
/** A box shows its part from another address, and in the same states as before, also in one that nobody has drawn yet. */
function showFrom(work: Work, path: string, same: string): void {
  const { as } = work.boxAt(path);
  work.set(path, { same, ...(as !== undefined && { as }) });
}

function handOver(work: Work, need: Need): void {
  const { part } = need;
  const users = withoutState(work, need);
  const { for: field } = work.boxAt(part);
  if (field !== undefined && !isIn(field, part)) {
    work.untie(part);
  }
  const box = work.boxAt(part);
  // A screen can't stand in another box. So best a page gets it, or it's a box like any other from then on. And a page
  // can't lie on top.
  const fits = ({ path }: Entry): boolean =>
    path.includes(".") ? box.kind !== "screen" : box.over === undefined;
  const isGood = (home: Entry): boolean =>
    fits(home) && users.every((other) => other === home || lentTo(other, box, home) !== undefined);
  // It's one who sees it as usual, if there is one, because a box with something in it can't say that it's always in one state. That
  // counts more than a size.
  const usual = users.filter((one) => isAsUsual(work.tree, part, asOf(one.box)));
  const all = usual.length > 0 ? usual : users;
  const home = all.find(isGood) ?? all[0];
  if (home) {
    for (const other of users.filter((one) => one !== home)) {
      // What they had from the part, they say themselves now.
      say(work, other.path, lentTo(other, box, home) ?? {}, other.box.rest ?? box.rest);
    }
    const hasPage = [part, home.path].some((path) => !path.includes("."));
    (hasPage ? pour : moveTo)(work, part, home);
    work.given.set(part, home.path);
  }
}
/**
 * When all of these always see a part in the same state, nobody ever sees the rest of it. So that goes first, and then nobody has to say
 * that state any more.
 */
function withoutState(work: Work, { part, users, all }: Need): readonly Entry[] {
  const as = asOf(users[0]?.box ?? {});
  const isOne = users.every(({ box }) => isInStates(box, as));
  // Only whoever shows a part can say that something in it is always wrong.
  if (as.length === 0 || !isOne || as.includes(WRONG) || isSeenElse(work.tree, part, as, all)) {
    return users;
  }
  keepOnly(work, part, as, (path) => goOut(work, path));
  for (const { path, box } of pointingInto(work.tree, part)) {
    if (isIn(box.same ?? "", part) && isInStates(box, as)) {
      work.set(path, {}, ["as"]);
    }
  }
  return users.flatMap(({ path }) => entryAt(work.tree, path) ?? []);
}
/**
 * What a box has to say itself once the part says what its new home says. Nothing comes back when it can't:
 * a fact that the part never had can't be unsaid.
 */
function lentTo(other: Entry, part: Box, home: Entry): Facts | undefined {
  // Whoever stands in line would lie on top, too.
  if (home.box.over !== undefined && part.over === undefined && other.box.over === undefined) {
    return undefined;
  }
  // And a page can't say for others that they lie on top.
  const isUnsaid = other.box.over === undefined && !home.path.includes(".");
  const over = isUnsaid ? overOn(other.path, part) : undefined;
  const says: Record<string, unknown> = over === undefined ? {} : { over };
  for (const fact of LENT) {
    const [before, after] = [part[fact], home.box[fact] ?? part[fact]];
    if (other.box[fact] === undefined && before !== after) {
      if (before === undefined) {
        return undefined;
      }
      says[fact] = before;
    }
  }
  return says;
}

/**
 * Gives a box that repeats a part everything that is in there. When one of the two is a page, none takes the place
 * of the other. So each page lies where it lay on the board, also when somebody takes that back.
 */
function pour(work: Work, part: string, { path: home, box: user }: Entry): void {
  const before = work.boxAt(part);
  const arrows = arrowsAt(work.tree, part);
  letGo(work, part);
  // They go one by one, and none can lie over another one that is still there, or stand beside it.
  const tied = entriesIn(work.tree, part).filter(
    ({ path, box }) => path !== part && (box.over ?? box.near ?? box.for) !== undefined,
  );
  for (const { path } of tied) {
    work.set(path, {}, ["over", "near", "for"]);
  }
  work.set(home, {}, ["same", ...LENT]);
  work.set(home, ownOf(before, home));
  for (const { name } of before.inside ?? []) {
    work.do({ do: "move", box: join(part, name), into: home, place: "last" });
  }
  for (const entry of tied) {
    tie(work, entry, part, home);
  }
  settle(work, home, before, user);
  for (const { path } of usersOf(work.tree, part)) {
    showFrom(work, path, home);
  }
  connect(work, arrows, new Map([[part, home]]));
}
/** What a part says that nobody else can say who repeats it. In another box, it can't be a screen with words. */
function ownOf(box: Box, home: string): Facts {
  const { kind, words, moreWords, example, on, disabled, lines, takes, row, column, several } = box;
  const isBox = kind === "screen" && home.includes(".");
  const says = {
    ...{ ...(kind && { kind }), ...(words !== undefined && { words }) },
    ...(moreWords && { moreWords }),
    ...{ ...(example && { example }), ...(on && { on }), ...(disabled && { disabled }) },
    ...{ ...(lines !== undefined && { lines }), ...(takes && { takes }) },
    ...{ ...(column && { column }), ...(several && { several }) },
  };
  return { ...(!isBox && says), ...(row && { row }) };
}
/** In its new home, a box of a part lies over the same one as before. If that isn't there, over the page. And a text is for its field. */
function tie(work: Work, { path, box }: Entry, part: string, home: string): void {
  const moved = new Map([[part, home]]);
  const near = (box.near ?? []).filter(({ to }) => isIn(to, part));
  const over = box.over !== undefined && isIn(box.over, part) ? now(box.over, moved) : pageOf(home);
  if (box.for !== undefined && !isIn(box.for, part)) {
    work.untie(now(path, moved));
  }
  work.set(now(path, moved), {
    ...(box.for !== undefined &&
      isIn(box.for, part) && {
        for: now(box.for, moved),
        // That something is wrong with the field went with it.
        ...(box.onlyIn !== undefined && { onlyIn: box.onlyIn }),
      }),
    ...(box.over !== undefined && { over }),
    ...(near.length > 0 && { near: near.map((one) => ({ ...one, to: now(one.to, moved) })) }),
  });
}
/** Puts a part in the place of a box that repeats it. */
function moveTo(work: Work, from: string, { path: home, box: user }: Entry): void {
  const { tree } = work;
  const before = work.boxAt(from);
  const arrows = arrowsAt(tree, home);
  letGo(work, from);
  const covered = loosen(work, from);
  const [out, into] = [around(from), around(home)];
  const others = listIn(tree, out).filter(({ name }) => name !== nameIn(from));
  const name = freeName(before.name, others, listIn(tree, into));
  if (name !== before.name) {
    work.do({ do: "rename", box: from, name });
  }
  work.do({ do: "move", box: join(out, name), into, place: { after: home } });
  const here = join(into, name);
  settle(work, here, before, user);
  // Whatever lies over the old one, or stands beside it, does so with the new one.
  for (const { path, box } of pointingInto(work.tree, home)) {
    const near = box.near?.map((one) => (one.to === home ? { ...one, to: here } : one));
    work.set(path, {
      ...{ ...(box.over === home && { over: here }), ...(box.for === home && { for: here }) },
      ...(near && { near }),
    });
  }
  work.do({ do: "remove", box: home });
  work.do({ do: "rename", box: here, name: user.name });
  for (const box of covered) {
    work.set(home + box, { over: pageOf(home) });
  }
  connect(work, arrows, new Map([[from, home]]));
}
/** The part says what one saw there before: its own facts, and those of the box that it takes the place of. */
function settle(work: Work, path: string, part: Box, user: Box): void {
  const box = work.boxAt(path);
  const [facts, not]: [Record<string, unknown>, (keyof Facts)[]] = [{}, []];
  const lent = { ...part, near: undefined, over: overOn(path, part) };
  for (const fact of [...LENT, "over", "near"] as const) {
    const next = user[fact] ?? lent[fact];
    if (next === undefined && box[fact] !== undefined) {
      not.push(fact);
    } else if (next !== undefined && next !== box[fact]) {
      facts[fact] = next;
    }
  }
  work.set(path, {}, not);
  say(work, path, facts, user.rest ?? part.rest);
}
/** What lies on top does that on any other page, too. Only a page itself lies on nothing. */
const overOn = (path: string, { over }: Box): string | undefined =>
  over === undefined || !path.includes(".") ? undefined : pageOf(path);
/**
 * Whatever lay over another box or stood beside it still does, where both of them are on the same page by now. Such as a
 * menu at its button.
 */
function tieAgain(work: Work, before: Tree): void {
  // Where a box has taken the place of another one, that one says what was so there.
  const all = entries(before).filter(({ path }) => !work.given.has(path));
  for (const { path, box } of all) {
    const [was, at] = [whole(before, box), work.nowAt(path)];
    const is = entryAt(work.tree, at)?.box;
    if (is && (was.over ?? was.near ?? was.for) !== undefined) {
      const here = (address: string | undefined): readonly string[] => {
        const to = address === undefined ? "" : work.nowAt(address);
        return pageOf(to) === pageOf(at) && entryAt(work.tree, to) ? [to] : [];
      };
      const says = whole(work.tree, is);
      const [over = says.over] = here(was.over);
      const near = (was.near ?? []).flatMap((one) => here(one.to).map((to) => ({ ...one, to })));
      const facts = {
        ...(over !== undefined && over !== says.over && { over }),
        ...(near.length > 0 && !isSame(near, says.near) && { near }),
        ...fieldAgain(was, says, here(was.for)[0]),
      };
      if (Object.keys(facts).length > 0) {
        work.try({ do: "set", box: at, facts });
      }
    }
  }
  untieLost(work, before, all);
}
/** Once a field is gone, nothing that repeated its mistake waits for one any more. */
function untieLost(work: Work, before: Tree, all: readonly Entry[]): void {
  for (const { path, box } of all) {
    if (isMistake(whole(before, box))) {
      const at = work.nowAt(path);
      const is = entryAt(work.tree, at)?.box;
      if (is && whole(work.tree, is).for === undefined) {
        work.untie(at, true);
      }
    }
  }
}
/** A text is for its field once more. And when it says what is wrong with that, it's there for that again. */
function fieldAgain(was: Box, is: Box, field: string | undefined): Facts {
  const { onlyIn } = isMistake(was) ? was : is;
  return field === undefined || field === is.for
    ? {}
    : { for: field, ...(onlyIn !== undefined && { onlyIn }) };
}
/** A box says these facts, as far as they go together, and whether it takes the rest. */
function say(work: Work, path: string, facts: Facts, rest: true | undefined): void {
  const isAll = Object.keys(facts).length === 0 || work.try({ do: "set", box: path, facts });
  if (!isAll) {
    // For example, nothing can take the rest in a box that scrolls.
    for (const [fact, value] of Object.entries(facts)) {
      work.try({ do: "set", box: path, facts: { [fact]: value } });
    }
  }
  // On a page, the rest comes before a size or a place. In a drawing, only one of them can be said.
  if (rest && !work.boxAt(path).rest) {
    work.try({ do: "set", box: path, facts: { rest } });
  }
}
/** A part leaves those behind that it lies over or stands beside. Returns which boxes in it lay over something. */
function loosen(work: Work, part: string): readonly string[] {
  return entriesIn(work.tree, part).flatMap(({ path }) => {
    const isOver = forget(work, path, (to) => !isIn(to, part));
    return isOver && path !== part ? [path.slice(part.length)] : [];
  });
}
/** What lay over something in this box from outside lies over the one around it now, and nothing stands beside it. */
function letGo(work: Work, gone: string): void {
  const all = pointingInto(work.tree, gone).filter(({ path }) => !isIn(path, gone));
  // Nothing can be wrong any more with a field that isn't there. So what says that goes along.
  const isLost = ({ box }: Entry): boolean => isMistake(box) && isIn(box.for ?? "", gone);
  for (const { path } of all.filter((one) => !isLost(one))) {
    const under = around(gone) || (path.includes(".") ? pageUnder(work.tree, path, gone) : "");
    forget(work, path, (to) => isIn(to, gone), under);
  }
  for (const { path } of all.filter(isLost)) {
    goOut(work, path);
  }
}
/** What stands in a part can lie over a page that shows it. When that one goes, it lies over the next one, or over the part. */
function pageUnder(tree: Tree, path: string, gone: string): string {
  const part = entryAt(tree, pageOf(path))?.box;
  const pages = part && isForPages(part) ? pagesWith(tree, part) : [];
  const next = pages.find(({ name: over }) => {
    const { wrong } = change(tree, [{ do: "set", box: path, facts: { over } }]);
    return over !== gone && wrong.length === 0;
  });
  return next?.name ?? pageOf(path);
}
/** What a box says about those that are gone for it isn't true any more. Says whether it lay over one of them. */
function forget(work: Work, path: string, isGone: (to: string) => boolean, over = ""): boolean {
  const { near = [], over: under = "", for: field } = work.boxAt(path);
  if (field !== undefined && isGone(field)) {
    work.untie(path);
  }
  const stays = near.filter(({ to }) => !isGone(to));
  const isOver = under !== "" && isGone(under);
  const not: (keyof Facts)[] = [];
  if (isOver && over === "") {
    not.push("over");
  }
  if (near.length > 0 && stays.length === 0) {
    not.push("near");
  }
  const isLess = stays.length > 0 && stays.length < near.length;
  work.set(path, { ...(isOver && over && { over }), ...(isLess && { near: stays }) }, not);
  return isOver;
}
/** The arrows that begin or end at exactly this box. */
const arrowsAt = ({ arrows }: Tree, path: string): readonly Arrow[] =>
  arrows.filter(({ from, to }) => from === path || to === path);
function connect(work: Work, arrows: readonly Arrow[], moved: ReadonlyMap<string, string>): void {
  for (const arrow of arrows) {
    const [from, to] = [now(arrow.from, moved), now(arrow.to, moved)];
    if (from !== to) {
      work.try({ do: "connect", arrow: { ...arrow, from, to } });
    }
  }
}
