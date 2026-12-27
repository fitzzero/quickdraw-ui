// The die in the corner. It has four faces, and each of them stands for a view: a press on one looks from there, and one on
// its tip looks from the front again. Pulling it turns the board. It turns along, but only a part of the way, so one
// always sees the other faces as well. It's drawn with a few lines, and only when it has turned.
import type { Point, Rect } from "#board/rect";
import { FRONT, isFront, isSameTurn, type Turn, TURNS } from "#board/turn";
import type { Color } from "#skin/skin";
import { css } from "#twin/color";
import { LookAround } from "#web/board/look-around";
import type { Paint } from "#web/board/paint";
import type { Surface } from "#web/board/surface";

/** So many degrees the board turns for each pixel that a hand pulls the die. */
const PULL = 0.9;
/** How much of the way the die turns along. */
const [DOWN, ACROSS] = [0.4, 0.42];
/** Its window in the units of the drawing, how large the die is in there, and how far below the middle it stands. */
const [WIDE, HIGH, SIZE, LOW] = [96, 92, 45, 7];
/** Further away than this, a hand doesn't mean the tip. And so far it goes before a press is a pull. */
const [TIP, STILL] = [8, 4];

type Corner = readonly [x: number, y: number, z: number];
const FAR = (2 * Math.SQRT2) / 3;
/** The tip points at whoever looks. The other three lie on the board. */
const CORNERS: readonly Corner[] = [
  [0, 0, 1],
  [0, -FAR, -1 / 3],
  [(FAR * Math.sqrt(3)) / 2, FAR / 2, -1 / 3],
  [(-FAR * Math.sqrt(3)) / 2, FAR / 2, -1 / 3],
];
/** Which corners each face has. The first one lies on the board. */
const FACES = [
  [1, 2, 3],
  [0, 1, 3],
  [0, 2, 1],
  [0, 3, 2],
] as const;

interface Face {
  /** Its number, and which view that is. */
  readonly number: number;
  readonly turn: Turn;
  readonly corners: readonly Point[];
  readonly middle: Corner;
}

export class Die {
  readonly element = document.createElement("div");
  private readonly canvas = document.createElement("canvas");
  private readonly flat = newButton("2D");
  private readonly deep = newButton("3D");
  private readonly surface: Surface;
  private readonly around: LookAround;
  private colors:
    | { readonly ink: Color; readonly paper: Color; readonly isDark: boolean }
    | undefined;
  /** How many pixels of the screen one of the drawing has. Only known once it stands somewhere. */
  private by = 0;
  /** What the last picture has shown. */
  private shown: readonly unknown[] = [];

  /** `onPress` comes first: whoever types has finished then. */
  constructor(surface: Surface, signal: AbortSignal, onPress: () => void) {
    this.surface = surface;
    this.around = new LookAround(surface, PULL);
    const { element, canvas, flat, deep } = this;
    const both = document.createElement("div");
    [element.className, both.className] = ["die", "both"];
    canvas.setAttribute("aria-hidden", "true");
    both.append(flat, deep);
    element.append(canvas, both);
    // The board keeps the focus, and with it the keys.
    element.addEventListener("mousedown", (event) => event.preventDefault());
    element.addEventListener("pointerdown", onPress, { capture: true });
    flat.addEventListener("click", () => surface.turnTo(FRONT));
    deep.addEventListener("click", () => {
      if (isFront(surface.angle.goal)) {
        surface.angle.turnOver();
        surface.ears.wake();
      }
    });
    // A second finger does nothing here, and nor does another button of the mouse. That one opens a menu, and then nobody
    // hears that it went up.
    const on = (name: "down" | "move" | "up" | "cancel", then: (event: PointerEvent) => void) =>
      canvas.addEventListener(`pointer${name}`, (event) => event.isPrimary && then(event), {
        signal,
      });
    on("down", ({ button, pointerId, clientX, clientY }) => {
      if (button === 0) {
        canvas.setPointerCapture(pointerId);
        this.around.start([clientX, clientY]);
      }
    });
    on("move", ({ clientX, clientY }) => this.around.move([clientX, clientY], STILL));
    on("up", (event) => {
      if (!this.around.end() && event.button === 0) {
        this.press(event);
      }
    });
    on("cancel", () => this.around.end());
    canvas.addEventListener("lostpointercapture", () => this.around.end(), { signal });
    window.addEventListener("blur", () => this.around.end(), { signal });
    const watcher = new ResizeObserver(() => {
      this.measure();
      surface.ears.wake();
    });
    watcher.observe(canvas);
    signal.addEventListener("abort", () => watcher.disconnect());
  }
  /** The light or the screen is another one now. */
  paint({ tint, isDark }: Pick<Paint, "tint" | "isDark">): void {
    this.colors = { ink: tint.hand, paper: tint.raised, isDark };
    this.measure();
  }
  private measure(): void {
    this.by = (this.canvas.clientWidth / WIDE) * window.devicePixelRatio;
  }
  /** What it covers of the window right now. */
  get rect(): Rect {
    const { offsetLeft: x, offsetTop: y, offsetWidth: wide, offsetHeight: high } = this.element;
    return { x, y, wide, high };
  }

  private press({ clientX, clientY }: PointerEvent): void {
    const { canvas, surface } = this;
    const { left, top, width } = canvas.getBoundingClientRect();
    const by = WIDE / width;
    const at: Point = [(clientX - left) * by - WIDE / 2, (clientY - top) * by - HIGH / 2];
    const [x, y] = this.turned(CORNERS[0] as Corner);
    const isTip = Math.hypot(at[0] - x * SIZE, at[1] - y * SIZE - LOW) < TIP;
    const face = this.faces.find(({ corners }) => isIn(corners, at));
    // The face from which one looks already goes back to the front, as its tip does.
    const isBack = isTip || !face || isSameTurn(face.turn, surface.angle.goal);
    surface.turnTo(isBack ? FRONT : face.turn);
  }

  // --- how it looks

  private turned([x, y, z]: Corner): Corner {
    const [above, left] = this.surface.angle.at;
    const [a, b] = [(-above * DOWN * Math.PI) / 180, (left * ACROSS * Math.PI) / 180];
    const [across, near] = [x * Math.cos(b) + z * Math.sin(b), z * Math.cos(b) - x * Math.sin(b)];
    return [across, y * Math.cos(a) - near * Math.sin(a), y * Math.sin(a) + near * Math.cos(a)];
  }
  /** Those that one sees. */
  private get faces(): readonly Face[] {
    const corners = CORNERS.map((corner) => this.turned(corner));
    return FACES.flatMap((own, k) => {
      const all = own.map((one) => corners[one] as Corner);
      const middle = [0, 1, 2].map(
        (way) => all.reduce((sum, corner) => sum + (corner[way] ?? 0), 0) / 3,
      ) as unknown as Corner;
      const points = all.map(([x, y]): Point => [x * SIZE, y * SIZE + LOW]);
      const turn = TURNS[k] ?? FRONT;
      return middle[2] > 0.02 ? [{ number: k + 1, turn, corners: points, middle }] : [];
    });
  }
  /** Called with each picture of the board. It only draws when it has turned. */
  place(): void {
    const { canvas, colors, flat, deep, by } = this;
    const { at, goal } = this.surface.angle;
    const now = [at, goal, colors, by];
    if (!colors || by === 0 || now.every((one, k) => one === this.shown[k])) {
      return;
    }
    this.shown = now;
    const isAside = !isFront(goal);
    flat.setAttribute("aria-pressed", String(!isAside));
    deep.setAttribute("aria-pressed", String(isAside));
    const context = canvas.getContext("2d");
    if (!context) {
      return;
    }
    const [wide, high] = [Math.round(WIDE * by), Math.round(HIGH * by)];
    if (canvas.width !== wide || canvas.height !== high) {
      [canvas.width, canvas.height] = [wide, high];
    }
    context.setTransform(by, 0, 0, by, (WIDE / 2) * by, (HIGH / 2) * by);
    context.clearRect(-WIDE / 2, -HIGH / 2, WIDE, HIGH);
    [context.lineWidth, context.lineJoin] = [1.2, "round"];
    [context.textAlign, context.textBaseline] = ["center", "middle"];
    for (const face of this.faces) {
      drawFace(context, face, colors, isSameTurn(face.turn, goal));
    }
  }
}
function drawFace(
  context: CanvasRenderingContext2D,
  { number, corners, middle: [x, y, z] }: Face,
  { ink, paper, isDark }: NonNullable<Die["colors"]>,
  isChosen: boolean,
): void {
  const long = Math.hypot(x, y, z);
  const light = Math.max(0, (z * 0.5 - x * 0.5 - y * 0.7) / long);
  const gray = Math.round(isDark ? 30 + light * 46 : 208 + light * 44);
  context.beginPath();
  for (const point of corners) {
    context.lineTo(...point);
  }
  context.closePath();
  // The face from which one looks is filled, like everything else that somebody has chosen.
  context.fillStyle = isChosen ? css(ink) : `rgb(${gray},${gray},${gray + (isDark ? 5 : -6)})`;
  context.strokeStyle = css(ink);
  context.fill();
  context.stroke();
  context.globalAlpha = Math.min(1, 0.35 + z * 3.4);
  context.fillStyle = css(isChosen ? paper : ink);
  context.font = `600 ${11 + Math.max(0, z / long) * 5}px ui-monospace, monospace`;
  context.fillText(String(number), x * SIZE, y * SIZE + LOW + 1);
  context.globalAlpha = 1;
}
/** Whether a point is on the same side of all edges. */
function isIn(corners: readonly Point[], [x, y]: Point): boolean {
  const sides = corners.map(([ax, ay], k) => {
    const [bx, by] = corners[(k + 1) % corners.length] ?? [0, 0];
    return (bx - ax) * (y - ay) - (by - ay) * (x - ax);
  });
  return sides.every((side) => side >= 0) || sides.every((side) => side <= 0);
}
function newButton(says: string): HTMLButtonElement {
  const button = document.createElement("button");
  [button.type, button.textContent] = ["button", says];
  // For the keyboard, there are keys that do the same. So this is no stop on the way through the bars.
  button.tabIndex = -1;
  return button;
}
