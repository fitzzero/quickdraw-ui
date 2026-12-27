// A box with flesh as CSS, for the page that the browser draws. It says the same as the shader does. Only the edge
// whose colors run needs a picture for that: CSS has none that follows round corners and takes no room.
import type { Css } from "#engine/flesh";
import { type Cell, isScroller } from "#engine/page";
import { flatOf, seenOf } from "#flesh/numbers";
import type { Color, Full, Paper, Run, Settled, Shine } from "#skin/skin";
import { css } from "#twin/color";

const WAYS = {
  down: "bottom",
  right: "right",
  "down right": "bottom right",
  "up right": "top right",
} as const;
const wayOf = ({ goes = "down" }: Run): string => WAYS[goes];
const stopsOf = (paint: Color | Run): readonly string[] =>
  (typeof paint === "number" ? [paint, paint, paint] : [paint.from, flatOf(paint), paint.to]).map(
    css,
  );

const rule = (where: string, says: readonly string[]): string =>
  says.length === 0 ? "" : `${where}{${says.join(";")}}`;
const isRun = (paint: Color | Run): paint is Run => typeof paint !== "number";

/** From corner to corner for the four ways, as a part of the box. */
const POINTS = {
  down: "x2='0' y2='1'",
  right: "",
  "down right": "y2='1'",
  "up right": "y1='1'",
} as const;
/** A line that is twice as thick as the edge. The round corners of the box cut off its outer half. */
function edgePicture(edge: Run, { line, round }: Full): string {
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
const shadowsOf = ({ glow, shadow }: Settled): readonly string[] => [
  ...haloOf(`0 0 ${px(glow.soft)} ${px(glow.far)}`, glow),
  ...haloOf(`0 ${px(shadow.far)} ${px(shadow.soft)}`, shadow),
];
/** The edge as a shadow inside, which takes no room. */
const lineOf = (look: Full, { edge }: Settled): readonly string[] =>
  look.line === 0 || isRun(edge) || seenOf(edge) === 0
    ? []
    : [`inset 0 0 0 ${px(look.line)} ${css(edge)}`];
const pictureOf = (look: Full, { edge }: Settled): readonly string[] =>
  look.line > 0 && isRun(edge) ? [edgePicture(edge, look)] : [];

/** What a box needs to be drawn, and what of it can change. */
interface Way {
  readonly look: Full;
  /** Its fill runs in one of its states. Then each of its three colors is a value that can glide. */
  readonly isRunning: boolean;
  /** Its edge lies over what scrolls in it, so another rule draws that. */
  readonly isApart: boolean;
  readonly hasWords: boolean;
}
const RUNNING = ["--qd-from", "--qd-via", "--qd-to"] as const;
function saysOf(state: Settled, { look, isRunning, isApart, hasWords }: Way): readonly string[] {
  const { fill } = state;
  const pictures = isApart ? [] : pictureOf(look, state);
  const run = `linear-gradient(to ${isRun(fill) ? wayOf(fill) : "bottom"},${RUNNING.map((name) => `var(${name})`).join(",")})`;
  const colors = stopsOf(fill).map((color, k) => `${RUNNING[k]}:${color}`);
  const shadows = [...(isApart ? [] : lineOf(look, state)), ...shadowsOf(state)];
  const images = [...pictures, ...(isRunning ? [run] : [])];
  return [
    ...(isRunning ? colors : [`background-color:${css(flatOf(fill))}`]),
    `background-image:${images.join(",") || "none"}`,
    `box-shadow:${shadows.join(",") || "none"}`,
    ...(hasWords ? [`color:${css(state.ink)}`] : []),
  ];
}
/** How long it takes to get to a state. */
const taking = (ms: number): string => `transition-duration:${ms}ms`;
const GLIDES = `transition:${["background-color", "box-shadow", "color", ...RUNNING].join(" 1ms,")} 1ms;transition-timing-function:cubic-bezier(.333,.667,.667,1)`;

function boxRules(me: string, cell: Cell): string {
  const { look, box, holds, needed, holdsUsed } = cell;
  const { states } = look;
  if (!states) {
    return "";
  }
  const { rest, off, hover, press, both, ms } = states;
  const isField = box.kind === "field" && !holds;
  const isUsed = box.kind === "button" || box.kind === "link" || isField;
  // Whoever types into a field doesn't hold it down.
  const [canTouch, canHold] = [isUsed || needed !== undefined, !isField];
  const all = [rest, ...(canTouch ? [off, hover, press, both] : [])];
  const isApart = isScroller(cell);
  const isRunning = all.some((state) => state && isRun(state.fill));
  const way: Way = { look, isRunning, isApart, hasWords: !holds };
  const says = (state: Settled): readonly string[] => saysOf(state, way);
  const live = box.kind === "button" ? ":enabled" : isUsed ? "" : "[data-press]";
  const held = `${live}:active${holdsUsed && !isUsed ? ":not(:has(:active))" : ""}`;
  const isMoving = canTouch && (hover ?? press) !== undefined;
  return [
    rule(me, [...says(rest), ...(isMoving ? [GLIDES, taking(ms[0])] : [])]),
    isApart ? rule(`${me}::after`, edgeOf(look, rest)) : "",
    box.kind === "button" ? rule(`${me}:disabled`, says(off)) : "",
    canTouch && hover ? onMouse(rule(`${me}${live}:hover`, says(hover))) : "",
    canTouch && canHold && press ? rule(`${me}${held}`, [...says(press), taking(ms[1])]) : "",
    canTouch && canHold && both ? onMouse(rule(`${me}${held}:hover`, says(both))) : "",
  ].join("");
}
/** A finger is on nothing before it presses. */
const onMouse = (rules: string): string => `@media(hover:hover){${rules}}`;
/** Only the edge of a box, over what scrolls in it. */
const edgeOf = (look: Full, state: Settled): readonly string[] => {
  const [picture] = pictureOf(look, state);
  return picture ? [`background:${picture}`] : lineOf(look, state).map((line) => `box-shadow:${line}`);
};

function behindRule({ behind, ground }: Paper): string {
  const { fill, dots } = behind ?? { fill: ground };
  const [from, via, to] = stopsOf(fill);
  const run = isRun(fill) ? [`linear-gradient(to ${wayOf(fill)},${from},${via},${to})`] : [];
  // Each dot ends softly within one pixel, as in the shader.
  const dot = dots && [
    `radial-gradient(circle,${css(dots.ink)} ${dots.size - 0.5}px,transparent ${dots.size + 0.5}px) 0 0/${dots.every}px ${dots.every}px`,
  ];
  const layers = [...(dot ?? []), ...run];
  return `background:${[...layers.slice(0, -1), [layers.at(-1), css(flatOf(fill))].filter(Boolean).join(" ")].join(",")}`;
}

/** A browser only lets a color of its own glide when it knows that it's one. */
const KNOWN = RUNNING.map(
  (name) => `@property ${name}{syntax:"<color>";inherits:false;initial-value:transparent}`,
).join("\n");
export const CSS: Css = {
  behind: (paper) => behindRule(paper),
  box: boxRules,
  before: KNOWN,
};
