// How a view gets from here to there so that one can follow it: a bit away from the board, over there, and nearer
// again. The further it is, the further away it goes, so one sees where on the board it ends. It's the way on which
// the least goes past, by van Wijk and Nuij, "Smooth and efficient zooming and panning" (2003).
import type { Pane, View } from "#board/view";

/** How much it would rather go away than along. With less, more of the board rushes past. */
const AWAY = 1.25;
/** In milliseconds: for any flight, and for each window full that goes past. None takes longer than that. */
const [LEAST, EACH, MOST] = [300, 460, 1600];
/** With more speed than this at the beginning, it would go too far and come back. */
const FASTEST = 2.5;

export interface Flight {
  readonly to: View;
  /** In milliseconds. */
  readonly long: number;
  /** The view after so many of them. */
  readonly at: (time: number) => View;
  /** How fast it is by then: so many windows full a millisecond. */
  readonly speedAt: (time: number) => number;
}

/** It begins with the speed of the flight before, if there is one, and ends softly. */
export function flightOf(from: View, to: View, { wide }: Pane, speed = 0): Flight {
  const { way, far } = wayOf(from, to, wide);
  const long = Math.min(MOST, LEAST + EACH * far);
  // From 0 to 1: the first number is how fast it begins, and it ends without any speed.
  const first = far === 0 ? 0 : Math.min(FASTEST, (speed * long) / far);
  const part = (time: number): number => Math.max(0, Math.min(time / long, 1));
  return {
    to,
    long,
    at: (time) => {
      const u = part(time);
      return u === 1 ? to : way(first * u * (u - 1) ** 2 + u * u * (3 - 2 * u));
    },
    speedAt: (time) => {
      const u = part(time);
      const now = first * (u - 1) * (3 * u - 1) + 6 * u * (1 - u);
      return u === 1 ? 0 : (now * far) / long;
    },
  };
}

interface Way {
  /** The view after this part of the way. */
  readonly way: (part: number) => View;
  /** How long the way is, in windows full. */
  readonly far: number;
}
/** `wide` is how wide the window is. */
function wayOf(from: View, to: View, wide: number): Way {
  const [across, down] = [to.x - from.x, to.y - from.y];
  const [w0, w1] = [wide / from.zoom, wide / to.zoom];
  const along = Math.hypot(across, down);
  if (along < w0 * 1e-4) {
    // Only nearer, or further away.
    const nearer = Math.log(to.zoom / from.zoom);
    const way = (part: number): View => ({
      ...{ x: from.x + across * part, y: from.y + down * part },
      zoom: from.zoom * Math.exp(nearer * part),
    });
    return { way, far: Math.abs(nearer) / AWAY };
  }
  const square = AWAY * AWAY;
  const bend = (w: number, sign: 1 | -1): number =>
    (w1 * w1 - w0 * w0 + sign * square * square * along * along) / (2 * w * square * along);
  const [r0, r1] = [-Math.asinh(bend(w0, 1)), -Math.asinh(bend(w1, -1))];
  const way = (part: number): View => {
    const r = r0 + (r1 - r0) * part;
    const share = (w0 * (Math.cosh(r0) * Math.tanh(r) - Math.sinh(r0))) / (square * along);
    return {
      ...{ x: from.x + across * share, y: from.y + down * share },
      zoom: (from.zoom * Math.cosh(r)) / Math.cosh(r0),
    };
  };
  return { way, far: (r1 - r0) / AWAY };
}
