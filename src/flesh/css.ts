// A box with flesh as CSS, for the page that the browser draws. It says the same as the shader does. Only the edge
// whose colors run needs a picture for that: CSS has none that follows round corners and takes no room.
import { isUsed } from "#bones/tree";
import { hasInk } from "#engine/around";
import type { Css } from "#engine/flesh";
import {
  canBePressed,
  type Cell,
  hasCheck,
  hasOffInk,
  isEntry,
  isFace,
  isScroller,
  isSlider,
  isToggle,
} from "#engine/page";
import { canGlide, FAR, FAR_REACH, farAt, flatOf, SLIDE } from "#flesh/numbers";
import { faded, seenOf } from "#skin/mix";
import {
  type Color,
  type Full,
  type Paper,
  RADIO,
  type Run,
  type Settled,
  type Shine,
  type States,
  SWITCH,
  TICK,
} from "#skin/skin";
import { css } from "#twin/color";
import { hintOf, ITSELF, offOf, wrongOf } from "#twin/off";
import { CHOSEN, SHOWS } from "#twin/shown";

const WAYS = {
  down: "bottom",
  right: "right",
  "down right": "bottom right",
  "up right": "top right",
} as const;
const wayOf = ({ goes = "down" }: Run<Color>): string => WAYS[goes];
const stopsOf = (paint: Color | Run<Color>): readonly string[] =>
  (typeof paint === "number" ? [paint, paint, paint] : [paint.from, flatOf(paint), paint.to]).map(
    css,
  );

export const rule = (where: string, says: readonly string[]): string =>
  says.length === 0 ? "" : `${where}{${says.join(";")}}`;
const isRun = (paint: Color | Run<Color>): paint is Run<Color> => typeof paint !== "number";

/** What a look says about how a box is made, beside its colors. */
type Made = Pick<Full, "line" | "round" | "thick" | "states">;
/** From corner to corner for the four ways, as a part of the box. */
const POINTS = {
  down: "x2='0' y2='1'",
  right: "",
  "down right": "y2='1'",
  "up right": "y1='1'",
} as const;
/** A line that is twice as thick as the edge. The round corners of the box cut off its outer half. */
function edgePicture(edge: Run<Color>, { line, round }: Made): string {
  const [from, via, to] = stopsOf(edge);
  const stops = `<stop stop-color='${from}'/><stop offset='.5' stop-color='${via}'/><stop offset='1' stop-color='${to}'/>`;
  const all =
    `<svg xmlns='http://www.w3.org/2000/svg'><linearGradient id='a' ${POINTS[edge.goes ?? "down"]}>${stops}</linearGradient>` +
    `<rect width='100%' height='100%' rx='${round}' fill='none' stroke='url(#a)' stroke-width='${line * 2}'/></svg>`;
  return `url("data:image/svg+xml,${all.replace(/[<>#%]/g, encodeURIComponent)}")`;
}

const px = (size: number): string => (size === 0 ? "0" : `${size}px`);
const haloOf = (across: string, { ink }: Shine): readonly string[] =>
  seenOf(ink) === 0 ? [] : [`${across} ${css(ink)}`];
/**
 * Those of a thing go around its side as well. A browser can't make one only higher. But it can move it down by half of a
 * side, and make it larger all around by a quarter. So it's nowhere further off than that.
 */
const shadowsOf = ({ glow, shadow }: Settled, { thick = 0 }: Made): readonly string[] => {
  const [down, more] = [thick / 2, thick / 4];
  return [
    ...haloOf(`0 ${px(down)} ${px(glow.soft)} ${px(glow.far + more)}`, glow),
    ...haloOf(
      `0 ${px(shadow.far + down)} ${px(shadow.soft)}${more > 0 ? ` ${px(more)}` : ""}`,
      shadow,
    ),
  ];
};
/** The edge as a shadow inside, which takes no room. */
const lineOf = (
  look: Made,
  { edge, line = look.line }: Settled,
  where = "inset ",
): readonly string[] =>
  line === 0 || isRun(edge) || seenOf(edge) === 0 ? [] : [`${where}0 0 0 ${px(line)} ${css(edge)}`];
const borderOf = (look: Made, { edge, line = look.line }: Settled): readonly string[] => [
  "box-sizing:border-box",
  "background-clip:padding-box",
  `border:${line === 0 || isRun(edge) || seenOf(edge) === 0 ? "0" : `${px(line)} solid ${css(edge)}`}`,
];
const pictureOf = (look: Made, { edge, line = look.line }: Settled): readonly string[] =>
  line > 0 && isRun(edge) ? [edgePicture(edge, { ...look, line })] : [];

/**
 * What another kind of look has more in a state: shadows that lie before all others, whatever else a box says then, and what
 * its `::after` says.
 */
export type More = (
  way: Way,
  state: Settled,
) => readonly [shadows: readonly string[], says: readonly string[], after: readonly string[]];
/** What a box needs to be drawn, and what of it can change. */
export interface Way {
  readonly look: Made;
  readonly more: More;
  /** Its fill runs in one of its states. Then each of its three colors is a value that can glide. */
  readonly isRunning: boolean;
  /** Its edge lies over what scrolls in it, or over its picture. So another rule draws that. */
  readonly isApart: boolean;
  /** On a sign without words inside it, a real border clips the fill cleanly at fractional places. */
  readonly isBorder?: boolean;
  /** The edge goes around it, and lies on nothing of it. */
  readonly isAround?: boolean;
  readonly hasWords: boolean;
}
const RUNNING = ["--qd-from", "--qd-via", "--qd-to"] as const;
export function saysOf(state: Settled, way: Way): readonly string[] {
  const { look, isRunning, isApart, isBorder, isAround, hasWords, more } = way;
  const { fill } = state;
  const [before, others] = more(way, state);
  const pictures = isApart ? [] : pictureOf(look, state);
  const run = `linear-gradient(to ${isRun(fill) ? wayOf(fill) : "bottom"},${RUNNING.map((name) => `var(${name})`).join(",")})`;
  const colors = stopsOf(fill).map((color, k) => `${RUNNING[k]}:${color}`);
  const hasBorder = isBorder === true && !isRun(state.edge);
  const shadows = [
    ...(isApart || hasBorder ? [] : lineOf(look, state, isAround ? "" : undefined)),
    ...before,
    ...shadowsOf(state, look),
  ];
  const images = [...pictures, ...(isRunning ? [run] : [])];
  return [
    ...(isRunning ? colors : [`background-color:${css(flatOf(fill))}`]),
    ...(hasBorder ? borderOf(look, state) : []),
    `background-image:${images.join(",") || "none"}`,
    `box-shadow:${shadows.join(",") || "none"}`,
    ...(hasWords ? [`color:${css(state.ink)}`] : []),
    ...others,
  ];
}
/** How long it takes to get to a state. */
const taking = (ms: number): string => `transition-duration:${ms}ms`;
const glidingWith = (moves: readonly string[]): string =>
  `transition:${["background-color", "border-color", "box-shadow", "color", ...RUNNING, ...moves].join(" 1ms,")} 1ms;transition-timing-function:cubic-bezier(.333,.667,.667,1)`;

/** A state that a box can be in, and when it is. */
interface When {
  readonly is: string;
  readonly state: Settled | undefined;
  readonly ms?: number;
  /** A finger is on nothing before it presses. */
  readonly needsMouse?: boolean;
}
const isSwitchCell = (cell: Cell): boolean => isToggle(cell) || hasCheck(cell);
const onSelectorOf = (cell: Cell): string =>
  cell.tab
    ? "[aria-selected=true]"
    : isUsed(cell.box.kind)
      ? hasCheck(cell)
        ? ":has(>.e:checked)"
        : ON
      : CHOSEN;
/** The states of a box beside the one that it's in most of the time. Each counts more than those before it. */
function statesOf(cell: Cell, states: States): readonly When[] {
  const isLive = isUsed(cell.box.kind);
  if (!isLive && !canBePressed(cell)) {
    return [];
  }
  const { hover, press, both, on, off, wrong, wrongOn } = states;
  const [me, ms] = [isLive ? "" : "[data-press]", states.ms[1]];
  const held = `${me}:active${isLive ? "" : ITSELF}`;
  // Whoever types into a field doesn't hold it down, and nobody chooses one. A choice looks like them.
  const [isField, isSwitch, isSlide] = [isEntry(cell), isSwitchCell(cell), isSlider(cell)];
  const turned = hasCheck(cell) ? ":has(>.e:checked)" : "[aria-checked=true]";
  return [
    { is: `${me}:hover`, state: hover, needsMouse: true },
    { is: held, state: isField ? undefined : press, ms },
    { is: `${held}:hover`, state: isField ? undefined : both, ms, needsMouse: true },
    { is: onSelectorOf(cell), state: isField || isSlide ? undefined : on },
    { is: wrongOf(cell), state: isField || isSwitch || isSlide ? wrong : undefined },
    { is: `${turned}${wrongOf(cell)}`, state: isSwitch ? wrongOn : undefined },
    { is: offOf(cell), state: isLive ? off : undefined },
  ];
}
const ON = "[aria-current],[aria-pressed=true],[aria-checked=true]";
const runsIn = (states: readonly (Settled | undefined)[]): boolean =>
  states.some((state) => state && isRun(state.fill));

const boxRules = (me: string, cell: Cell, more: More, gliding: string): string => {
  const { look } = cell;
  const { states } = look;
  if (!states) {
    return "";
  }
  const { rest, off, ms: times } = states;
  const others = statesOf(cell, states).filter(({ state }) => state !== undefined);
  const isRunning = runsIn([rest, ...others.map(({ state }) => state)]);
  const canShow = isFace(cell);
  const isApart = isScroller(cell) || canShow;
  const way: Way = { look, isRunning, isApart, hasWords: hasInk(cell), more };
  const glides = others.length > 0 && canGlide(states) ? [gliding, taking(times[0])] : [];
  const when = ({ is, state = rest, ms, needsMouse }: When): string => {
    const time = ms === undefined ? [] : [taking(ms)];
    // All of them ask for the same, so the last one counts.
    const after = canShow ? edgeOf(look, state, true) : more(way, state)[2];
    const says =
      rule(`${me}:where(${is})`, [...saysOf(state, way), ...time]) +
      rule(`${me}:where(${is})::after`, after);
    return needsMouse ? `@media(hover:hover){${says}}` : says;
  };
  // The edge of a picture glides along with its box. But when the picture comes, its fill is gone at once.
  const along = canShow && glides.length > 0 ? ["transition:inherit"] : [];
  const gone = along.length > 0 ? ["transition-property:box-shadow"] : [];
  return [
    rule(me, [...saysOf(rest, way), ...glides]),
    rule(`${me}${SHOWS}`, gone),
    isApart ? rule(`${me}::after`, [...edgeOf(look, rest), ...along]) : "",
    ...others.map(when),
    isEntry(cell) && hasOffInk(cell)
      ? rule(hintOf(`${me}${offOf(cell)}`, cell), [`color:${css(off.ink)}`])
      : "",
  ].join("");
};
/** What the knob of a switch or a slider says in each of its states, when its corners are so round. It has the color of the edge. */
export type Knob = (look: Full, round: number) => (state: Settled) => readonly string[];
export const flatKnob = ({ edge }: Settled): readonly string[] => [
  `background:${css(flatOf(edge))}`,
];
/** The room around the knob of a switch. */
const KNOB = 3;
/**
 * A switch or a sign has no box around all of it. What a look says about it is about its outer shape, its inner mark and
 * its words, and all of them glide together.
 */
function markRules(
  me: string,
  cell: Cell,
  round: number,
  knob: Knob | undefined,
  gliding: string,
): string {
  const { look } = cell;
  const { states } = look;
  if (!states) {
    return "";
  }
  const { rest, on, off, ms: times } = states;
  const others = statesOf(cell, states).filter(({ state }) => state !== undefined);
  const track: Way = {
    look: { line: look.line, round, states },
    isRunning: runsIn([rest, ...others.map(({ state }) => state)]),
    ...{ isApart: false, isBorder: !knob, hasWords: false, more: FLAT },
  };
  const knobIn = knob?.(look, round - KNOB);
  const all = (where: string, state: Settled, more: readonly string[] = []): string =>
    rule(`${me}${where}`, [`color:${css(state.ink)}`, ...more]) +
    rule(`${me}${where}::before`, saysOf(state, track)) +
    (knobIn ? rule(`${me}${where}::after`, knobIn(state)) : "");
  const glides = canGlide(states);
  const after = knobIn
    ? ""
    : rule(`${me}::after`, ["background-color:transparent"]) +
      rule(`${me}:has(>.e:checked)::after`, [`background-color:${css(flatOf(on.edge))}`]) +
      rule(`${me}:where(${offOf(cell)}):has(>.e:checked)::after`, [
        `background-color:${css(flatOf(off.edge))}`,
      ]);
  return [
    all("", rest, glides ? [gliding, taking(times[0])] : []),
    glides ? rule(`${me}::before,${me}::after`, ["transition:inherit"]) : "",
    ...others.map(({ is, state = rest, ms, needsMouse }) => {
      const says = all(`:where(${is})`, state, ms === undefined ? [] : [taking(ms)]);
      return needsMouse ? `@media(hover:hover){${says}}` : says;
    }),
    after,
  ].join("");
}
const switchRules = (me: string, cell: Cell, knob: Knob, gliding: string): string =>
  markRules(me, cell, SWITCH.high / 2, knob, gliding);
const signRules = (me: string, cell: Cell, gliding: string): string =>
  markRules(me, cell, cell.sign === "radio" ? RADIO.size / 2 : TICK.round, undefined, gliding);
/**
 * Of a slider, a look says what its line looks like in each state. The bar on that and its knob keep a color of their own, unless nobody
 * can use it or something is wrong. In all else, the knob does what that of a switch does.
 */
function slideRules(me: string, cell: Cell, knob: Knob, gliding: string): string {
  const { slide: look = cell.look } = cell;
  const { states } = look;
  if (!states) {
    return "";
  }
  const { rest, hover, press, both, on, off, wrong, ms: times } = states;
  const inked = (state: Settled): Settled => ({ ...state, edge: on.edge });
  const [over, held, all] = [hover, press, both].map((state) => state && inked(state));
  const knobs = { ...states, rest: inked(rest), hover: over, press: held, both: all };
  const knobIn = knob({ ...look, states: knobs }, SLIDE.knob / 2);
  const whenIn = (one: States): readonly When[] =>
    statesOf(cell, one).filter(({ state }) => state !== undefined);
  const [others, theirs] = [whenIn(states), whenIn(knobs)];
  const line: Way = {
    look: { line: look.line, round: SLIDE.line / 2, states },
    isRunning: runsIn([rest, ...others.map(({ state }) => state)]),
    ...{ isApart: false, hasWords: false, more: FLAT },
  };
  const says = (where: string, state: Settled, own: Settled, more: readonly string[]): string =>
    rule(`${me}${where}>.t`, [...saysOf(state, { ...line, isAround: state === wrong }), ...more]) +
    rule(`${me}${where}>.t::after`, knobIn(own));
  const glides = canGlide(states);
  return [
    says("", rest, knobs.rest, glides ? [gliding, taking(times[0])] : []),
    glides ? rule(`${me}>.t::after`, ["transition:inherit"]) : "",
    ...others.map(({ is, state = rest, ms, needsMouse }, k) => {
      const time = ms === undefined ? [] : [taking(ms)];
      const now = says(`:where(${is})`, state, theirs[k]?.state ?? state, time);
      return needsMouse ? `@media(hover:hover){${now}}` : now;
    }),
    rule(`${me}>.t::before`, [`background:${css(flatOf(on.fill))}`]),
    rule(`${me}:where(${offOf(cell)})>.t::before`, [`background:${css(flatOf(off.edge))}`]),
  ].join("");
}
/** Only the edge of a box, over what lies in it. `isAnew` says that it had another one before. */
const edgeOf = (look: Made, state: Settled, isAnew = false): readonly string[] => {
  const [[picture = "none"], [line = "none"]] = [pictureOf(look, state), lineOf(look, state)];
  return [
    ...(isAnew || picture !== "none" ? [`background:${picture}`] : []),
    ...(isAnew || line !== "none" ? [`box-shadow:${line}`] : []),
  ];
};

/** So many straight pieces are as good as the curve by which a light gets weaker. */
const PIECES = 10;
/** One of the two lights far behind the page. */
function farRule(light: Color, [across, down]: readonly [number, number]): string {
  const stops = Array.from({ length: PIECES + 1 }, (_, k) => {
    const at = k / PIECES;
    return `${css(faded(light, farAt(at)))} ${Math.round(at * FAR_REACH * 1000) / 10}%`;
  });
  return `radial-gradient(circle farthest-corner at ${across * 100}% ${down * 100}%,${stops.join()})`;
}
function behindRule({ behind, ground }: Paper): string {
  const { fill, dots, far } = behind ?? { fill: ground };
  const [from, via, to] = stopsOf(fill);
  const run = isRun(fill) ? [`linear-gradient(to ${wayOf(fill)},${from},${via},${to})`] : [];
  // Each dot ends softly within one pixel, as in the shader.
  const dot = dots && [
    `radial-gradient(circle,${css(dots.ink)} ${dots.size - 0.5}px,transparent ${dots.size + 0.5}px) 0 0/${dots.every}px ${dots.every}px`,
  ];
  const lights = far ? [farRule(far.to, FAR[1]), farRule(far.from, FAR[0])] : [];
  const layers = [...(dot ?? []), ...lights, ...run];
  return `background:${[...layers.slice(0, -1), [layers.at(-1), css(flatOf(fill))].filter(Boolean).join(" ")].join(",")}`;
}

/** A browser only lets a color of its own glide when it knows that it's one. And at some moments, nothing should. */
const KNOWN = [
  ...RUNNING.map(
    (name) => `@property ${name}{syntax:"<color>";inherits:false;initial-value:transparent}`,
  ),
  ".qd.still *{transition:none}",
].join("\n");
const FLAT: More = () => [[], [], []];
/** `moves` is what else glides from one state of a box to another, beside its colors and shadows. */
export const cssWith = (more: More, knob: Knob, moves: readonly string[] = []): Css => {
  const gliding = glidingWith(moves);
  return {
    behind: (paper) => behindRule(paper),
    box: (me, cell) => boxRules(me, cell, more, gliding),
    toggle: (me, cell) => switchRules(me, cell, knob, gliding),
    sign: (me, cell) => signRules(me, cell, gliding),
    slider: (me, cell) => slideRules(me, cell, knob, gliding),
    before: KNOWN,
  };
};
export const CSS = cssWith(FLAT, () => flatKnob);
