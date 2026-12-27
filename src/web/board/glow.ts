// The light that a hand throws on the dots around it, while it draws or carries something. It comes and goes softly.
import type { Point } from "#board/rect";

/** In so many milliseconds it does two thirds of the way there, and once the hand has let go, of the way back. */
const [COMES, GOES] = [60, 120];
/** Nobody sees less of it than this. */
const NOTHING = 0.01;

export class Glow {
  /** Where the hand is in the window, or where it was last. */
  at: Point = [0, 0];
  /** How strong it is. With 0, there is nothing. */
  share = 0;

  /** One moment later. Without a hand, it goes. Says whether it's still on its way. */
  step(hand: Point | undefined, milliseconds: number): boolean {
    const [goal, pace] = hand ? [1, COMES] : [0, GOES];
    this.at = hand ?? this.at;
    this.share = goal + (this.share - goal) * Math.exp(-milliseconds / pace);
    if (Math.abs(this.share - goal) < NOTHING) {
      this.share = goal;
    }
    return this.share !== goal;
  }
}
