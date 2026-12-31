// What a browser has to know of a side. Without the engine, it draws the side itself, in flat bands. While the engine draws,
// the element lies on the picture unseen, and there the side is a part of it. So one can press a thing at its side as well.
// The ring around the focus goes around all of it, whoever draws.
import { isUsed } from "#bones/tree";
import type { Css } from "#engine/flesh";
import { canBePressed, type Cell, hasCheck, isFace, isScroller } from "#engine/page";
import { cssWith, flatKnob, type Knob, type More, saysOf, type Way } from "#flesh/css";
import { flatOf } from "#flesh/numbers";
import { seenOf } from "#skin/mix";
import { type Color, type Settled, SWITCH } from "#skin/skin";
import { ABOVE, knobOf, LINE } from "#solid/knob";
import { turnedRule } from "#solid/turned";
import { css } from "#twin/color";

/**
 * The color of the side at one height, as the shader works it out. `near` goes from 0 at its end to 1 at the face, and
 * `shines` says how much one sees of the thin line of light at its end.
 */
function colorOf({ fill, edge }: Settled, near: number, shines: number): Color {
  const [own, lit] = [typeof fill === "number" ? fill : fill.to, flatOf(edge)];
  const light = seenOf(lit) / 255;
  const mixed = [24, 16, 8].reduce(
    (all, by) => {
      const [from, more] = [seenOf(own) > 0 ? (own >>> by) & 255 : 0, (lit >>> by) & 255];
      const side = (from + more * light * (0.8 - 0.55 * light)) * (0.5 + 0.35 * near);
      const now = side + (more - side) * shines * (0.25 + 0.35 * light);
      return all | (Math.min(255, Math.round(now)) << by);
    },
    Math.max(seenOf(own), seenOf(lit)),
  );
  return mixed >>> 0;
}
const NONE = "0 0 0 #0000";
/** Each box says its side by this name, so that paper can leave out all of them. */
const SIDE = "--qd-side";
/** The line of light at its end is two pixels of the screen thick, as in the shader. */
const LIGHT = "--qd-light";
const lightOn = (density: number, thick: string): string =>
  `@media(min-resolution:${density}dppx){.qd{${LIGHT}:${thick}}}`;
/** Where one sees through a side by more than that, bands on bands would add up. */
const CLEAR = 220;
/**
 * The side of a thing in a state, and how much of it one sees. A browser draws a shadow only outside of its box, and with its
 * corners. So one without any softness is a side. The first one is the half next to the face, then comes the darker half,
 * and last its thin line of light. Each state has as many of them, or they couldn't glide from one to the other.
 */
function bandsOf(state: Settled, rest: Settled, seen: number): string {
  const band = (down: string, near: number, shines: number): string =>
    `0 ${down} 0 ${css(colorOf(state, near, shines))}`;
  const half = Math.round(seen / 2) - 1;
  if (seenOf(colorOf(rest, 0, 0)) < CLEAR) {
    return seen > 0 ? band(`${seen}px`, 0.5, 0.3) : NONE;
  }
  return [
    half > 0 ? band(`${half}px`, 0.8, 0) : NONE,
    seen < 2 ? NONE : band(`calc(${seen}px - var(${LIGHT}))`, 0.4, 0),
    seen > 0 ? band(`${seen}px`, 0.15, 0.9) : NONE,
  ].join(",");
}
/**
 * Nothing rises here. But what somebody presses goes in, and what nobody can use lies lower, by so many pixels. A picture and
 * a box that scrolls never do: they have no room to say that the place that they leave is still theirs.
 */
function depthOf({ look: { states }, isApart }: Way, { rises = 0 }: Settled): number | undefined {
  const canGoIn = !isApart && [states?.press, states?.off].some((one) => (one?.rises ?? 0) < 0);
  return canGoIn ? Math.max(0, -rises) : undefined;
}
const sideIn: More = (way, state) => {
  const { thick = 0, states } = way.look;
  const [depth, rest] = [depthOf(way, state), states?.rest ?? state];
  const goesIn = depth ?? 0;
  const says =
    depth === undefined || state === rest
      ? []
      : [`transform:${depth > 0 ? `translateY(${depth}px)` : "none"}`];
  // It keeps the place that it has at rest. Otherwise a press at its upper edge would be lost, because a browser follows no
  // link when the mouse isn't on it any more. And the ring around the focus stays where it is.
  const place = `inset:${-goesIn}px 0 ${goesIn - thick}px`;
  const hold = ['content:""', "position:absolute", "z-index:-1", place];
  return [
    thick > 0 ? [`var(${SIDE})`] : [],
    thick > 0 ? [`${SIDE}:${bandsOf(state, rest, Math.max(0, thick - goesIn))}`, ...says] : says,
    goesIn > 0 ? hold : [],
  ];
};

/** The knob of a switch stands on its track, and goes in while somebody presses. One that nobody can use lies in it. */
const knobIn: Knob = ({ thick = 0, states }) => {
  if (!states) {
    return flatKnob;
  }
  const { rest, press, on, off } = states;
  // One that is on stands out as far as one that is off.
  const asKnob = (state: Settled): Settled => ({
    ...knobOf(state),
    rises: state === on ? 0 : (state.rises ?? 0),
  });
  const own = { ...states, rest: asKnob(rest), press: press && asKnob(press) };
  const look = { line: LINE, round: SWITCH.high / 2 - 3, thick, states: own };
  const way = { look, isRunning: true, isApart: false, hasWords: false, more: sideIn };
  return (state) =>
    state === off
      ? [...flatKnob(state), "box-shadow:none", "translate:none", "transform:none"]
      : [...saysOf(state === rest ? own.rest : asKnob(state), way), `translate:0 ${-ABOVE}px`];
};

/** What can be pressed as a whole. A list is as many as it has rows. */
function isThing(cell: Cell): boolean {
  const { kind } = cell.box;
  const isOne =
    kind === "button" ||
    kind === "link" ||
    (hasCheck(cell) && !cell.sign) ||
    (!isUsed(kind) && canBePressed(cell));
  return isOne && cell.rows === undefined;
}
/**
 * It lies behind everything that is in the box. A picture has its letter and its edge there, and one sees neither of them
 * while the engine draws.
 */
const BEHIND = 'content:"";position:absolute;z-index:-1;align-self:auto;border-radius:inherit';

const movesIn = (states: Cell["look"]["states"]): boolean =>
  [states?.hover, states?.press, states?.off].some((one) => Boolean(one?.rises || one?.leans));

const sideOf: NonNullable<Css["side"]> = (me, cell, { paper, names }) => {
  const { thick = 0, states } = cell.look;
  const canMove = movesIn(states);
  if (!isThing(cell) || (thick === 0 && !canMove)) {
    return "";
  }
  const press = isUsed(cell.box.kind) ? "" : "[data-press]";
  const own = `${me}${press}`;
  const below = `${BEHIND};inset:0 0 ${-thick}px;pointer-events:inherit`;
  // The ring around the focus goes around its side as well, whoever draws that. Only a picture and a box that scrolls have
  // no room for it as long as the browser draws them.
  const it = isFace(cell) || isScroller(cell) ? me : `.b${cell.id}`;
  const focus = `${press}${hasCheck(cell) ? ":has(>.e:focus-visible)" : ":focus-visible"}`;
  const side = [
    `${own}::after{${below}}`,
    `${it}${focus}{contain:layout;outline-color:transparent}`,
    // It counts as much as what a press says about the same, and that comes later.
    `${it}:where(${focus})::after{${below};outline:inherit;outline-color:${css(paper.ring)};outline-offset:inherit}`,
  ];
  // As it comes, it leaves a part of the place that it has at rest. A mouse that rests there would lose it, and it would go
  // back and come again without end. So as long as it isn't at rest, that place belongs to it as well. Its element says how
  // to get back there, counted from the middle of its face. A name would need the same room.
  const holdsBack = canMove && (!names || cell.named === undefined);
  const hold = `${own}::before{${below};transform:var(--qd-back);transform-origin:50% calc(50% - ${thick / 2}px)}`;
  return [
    // With `contain`, what sticks out of it is only to be seen, so no list gets longer by that. With a `transform` at rest, a
    // browser has nothing to lay out when it comes. And what stands on it doesn't take the way back from it.
    `${own}{contain:layout;transform:translate(0);--qd-back:none}`,
    ...(thick > 0 ? side : []),
    holdsBack ? hold : "",
  ].join("");
};

// It goes in just as fast as its side gets shorter, or the lower end of that would jump. Whoever wants less motion sees both
// at once, and only its colors glide.
const made = cssWith(sideIn, knobIn, ["transform"]);
const LIGHTS = `.qd{${LIGHT}:2px}${lightOn(1.5, "1px")}${lightOn(2.5, ".7px")}`;
const AT_ONCE =
  "@media(prefers-reduced-motion:reduce){.qd.qd *{transition-property:background-color,border-color,color,--qd-from,--qd-via,--qd-to}}";
/** Nobody presses anything there, and nothing lies lower than what is beside it. And it doesn't glide away while somebody prints. */
const ON_PAPER = `@media print{.qd *,.qd ::after{${SIDE}:${NONE}!important;transition:none!important}.qd :is(button,a,input,textarea,select,[data-press]){transform:none!important}}`;
/** Whoever has colors of their own sees no side, and even a ring without a color. So a second one would be too much. */
const FORCED = "@media(forced-colors:active){.qd ::after{outline:none!important}}";
export const CSS: Css = {
  ...made,
  turned: turnedRule,
  before: [made.before, LIGHTS, AT_ONCE, ON_PAPER, FORCED].join("\n"),
  side: sideOf,
};
