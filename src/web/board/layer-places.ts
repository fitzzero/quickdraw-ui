// Where a box stands in the one around it, as nine places on a small square. What fills its room in one direction takes a
// whole row or column of them.
import type { Stands } from "#board/about";
import type { Spot } from "#board/adjust-place";
import { button, make, tries, type Wants } from "#web/board/layer-parts";

export type Spots = readonly [across: Spot, down: Spot];
const SPOTS = ["start", "middle", "end"] as const;
/** The words for them: across, and down. */
const WORDS = {
  ...{ across: { start: "left", middle: "middle", end: "right" } },
  ...{ down: { start: "top", middle: "middle", end: "bottom" } },
} as const;
const wordFor = (across: Spot, down: Spot): string =>
  across === "middle" && down === "middle"
    ? "In the middle"
    : `${{ start: "Top", middle: "Middle", end: "Bottom" }[down]} ${WORDS.across[across]}`;
const ALL = SPOTS.flatMap((down) => SPOTS.map((across): Spots => [across, down]));
/** An arrow goes from one to the next, and stays in the square. */
const WAYS: Readonly<Record<string, readonly [number, number]>> = {
  ...{ ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] },
};

export class PlacesPart {
  readonly element = make("div", "pad");
  private readonly dots: readonly HTMLButtonElement[];

  constructor(wants: Wants<Spots>) {
    const { element } = this;
    element.setAttribute("role", "group");
    element.setAttribute("aria-label", "Where it stands");
    this.dots = ALL.map((spots) => {
      const dot = button("", "dot");
      dot.setAttribute("aria-label", wordFor(...spots));
      dot.title = wordFor(...spots);
      tries(dot, spots, wants);
      return dot;
    });
    element.append(...this.dots);
    element.addEventListener("keydown", (event) => this.key(event));
  }
  /** `canStand` says where it can't, right now. */
  show(stands: Stands, canStand: (spots: Spots) => boolean): void {
    for (const [k, dot] of this.dots.entries()) {
      const spots = ALL[k] as Spots;
      const isOn = ([0, 1] as const).every(
        (way) => stands[way] === "fill" || stands[way] === spots[way],
      );
      dot.setAttribute("aria-pressed", String(isOn));
      dot.setAttribute("aria-disabled", String(!canStand(spots)));
    }
    // With Tab one comes to it once, to where the box stands.
    const own =
      this.dots.find((dot) => dot.getAttribute("aria-pressed") === "true") ?? this.dots[0];
    if (!this.element.matches(":focus-within")) {
      this.dots.forEach((dot) => {
        dot.tabIndex = dot === own ? 0 : -1;
      });
    }
  }
  private key(event: KeyboardEvent): void {
    const [k, way] = [this.dots.findIndex((dot) => dot === event.target), WAYS[event.key]];
    if (k < 0 || !way) {
      return;
    }
    event.preventDefault();
    const [across, down] = [(k % 3) + way[0], Math.floor(k / 3) + way[1]];
    const next = across in SPOTS && down in SPOTS ? this.dots[down * 3 + across] : undefined;
    if (next) {
      this.dots.forEach((dot) => {
        dot.tabIndex = dot === next ? 0 : -1;
      });
      next.focus();
    }
  }
}
