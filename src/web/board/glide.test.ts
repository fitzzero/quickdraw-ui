// What one sees of a page while its boxes are on their way, or wait until somebody opens them.
import { describe, expect, it } from "vitest";
import { pageOf } from "#board/fixture";
import { layPage, numberOf } from "#board/lay";
import { Glide } from "#web/board/glide";

const BEFORE = pageOf(`Home: screen, 390 x 844
  Head: 60 high
  Main: rest`);
const AFTER = pageOf(`Home: screen, 390 x 844
  Main: rest
  Foot: 80 high, row
    "Save": button
  Head: 60 high`);
const at = (path: string, { page } = AFTER): number => numberOf(page, path);
/** Until nothing moves any more. */
const rest = (glide: Glide): void => {
  while (glide.step(16)) {
    // One more picture.
  }
};
/** A page to which somebody has added a foot with a button. */
function added(): Glide {
  const glide = new Glide(BEFORE);
  glide.follow(AFTER);
  return glide;
}
const [FOOT, SAVE] = [at("Home.Foot"), at("Home.Foot.Save")];

describe("a page on its way", () => {
  it("knows which boxes one hasn't seen before", () => {
    const glide = added();
    const fresh = AFTER.page.cells.filter((cell) => glide.isFresh(cell.at));
    expect(fresh.map(({ box }) => box.name)).toEqual(["Foot", "Save"]);
    expect(new Glide(BEFORE).isFresh(0)).toBe(true);
  });
  it("has a new box there at once, and moves the others", () => {
    const glide = added();
    expect(glide.part.isThere[FOOT]).toBe(true);
    expect(glide.part.h[FOOT]).toBe(80);
    expect(glide.part.y[at("Home.Head")]).toBe(BEFORE.part.y[at("Home.Head", BEFORE)]);
    rest(glide);
    expect(glide.part.y).toEqual(AFTER.part.y);
  });
  it("is right at once below a hand that holds a box, and nothing moves after that", () => {
    const glide = new Glide(BEFORE);
    glide.follow(AFTER, { box: "Home.Foot" });
    for (const number of ["x", "y", "w", "h"] as const) {
      expect(glide.part[number]).toEqual(AFTER.part[number]);
    }
    expect(glide.step(16)).toBe(false);
    // Also when it was still on its way.
    glide.follow(BEFORE);
    glide.step(16);
    glide.follow(AFTER, { box: "Home.Foot" });
    expect([glide.part.y, glide.step(16)]).toEqual([AFTER.part.y, false]);
  });
  it("is there within 80 milliseconds where a hand has taken a box away, and where it goes back", () => {
    const glide = new Glide(BEFORE);
    // Once more of a page that nobody has drawn yet, and then without that hand.
    for (const [laid, ghost] of [[AFTER, {}] as const, [BEFORE, undefined] as const]) {
      const head = numberOf(laid.page, "Home.Head");
      const goal = laid.part.y[head] ?? 0;
      const way = Math.abs(goal - (glide.part.y[at("Home.Head", glide.goal)] ?? 0));
      const left = Array.from({ length: 5 }, () => {
        glide.follow(laid, ghost);
        glide.step(16);
        return Math.abs(goal - (glide.part.y[head] ?? 0)) / way;
      });
      // It begins fast, and ends softly.
      expect(left.map((one) => Number(one.toFixed(2)))).toEqual([0.64, 0.36, 0.16, 0.04, 0]);
      expect(glide.step(16)).toBe(false);
    }
  });
  it("takes its time for whatever somebody has drawn", () => {
    const glide = added();
    for (let time = 0; time < 80; time += 16) {
      glide.step(16);
    }
    const goal = AFTER.part.y[at("Home.Head")] ?? 0;
    expect(Math.abs(goal - (glide.part.y[at("Home.Head")] ?? 0))).toBeGreaterThan(20);
    // Whoever wants no motion still gets all of it in one picture.
    glide.step(Number.POSITIVE_INFINITY);
    expect([glide.part.y, glide.step(16)]).toEqual([AFTER.part.y, false]);
  });
  it("stays the same while only the rest of the drawing is another one", () => {
    const glide = added();
    rest(glide);
    const { part } = glide;
    glide.follow({ ...AFTER, tree: BEFORE.tree });
    expect(glide.part).toBe(part);
    expect(glide.step(16)).toBe(false);
  });
});

it("moves nothing when a box shows another one of its states", () => {
  const filled = pageOf(`Home: screen, 390 x 844
  List: 300 high
    Row: 60 high, only in filled
    Hint: 40 high, only in empty
  Foot: 60 high`);
  const states = new Map([["Home.List", { is: "empty" }]]);
  const empty = layPage(filled.tree, "Home", { ...filled.means, states });
  const glide = new Glide(filled);
  for (const [laid, isThere] of [
    [empty, [false, true]],
    [filled, [true, false]],
  ] as const) {
    glide.follow(laid);
    const rows = ["Home.List.Row", "Home.List.Hint"].map((path) => numberOf(laid.page, path));
    expect(rows.map((row) => glide.part.isThere[row])).toEqual(isThere);
    // Whatever goes is gone, and whatever comes is there. So it's one picture.
    expect(glide.step(16)).toBe(false);
  }
});

describe("boxes that wait", () => {
  it("aren't there until somebody opens them, and nothing moves meanwhile", () => {
    const glide = added();
    glide.hide([FOOT, SAVE]);
    expect(glide.isWaiting && glide.isAwaited(FOOT)).toBe(true);
    // The others make room for them.
    rest(glide);
    expect(glide.part.y[at("Home.Head")]).toBe(AFTER.part.y[at("Home.Head")]);
    expect([glide.part.isThere[SAVE], glide.part.words[SAVE], glide.part.w[SAVE]]).toEqual([
      false,
      "",
      0,
    ]);
    // Nobody else sees that. The drawing has it all from the first moment.
    expect([AFTER.part.isThere[SAVE], AFTER.part.words[SAVE]]).toEqual([true, "Save"]);
    const { moves } = glide.part;
    expect(glide.step(16)).toBe(false);
    expect(glide.part.moves).toBe(moves);
  });
  it("open from their upper left corner, and speak once their words fit in", () => {
    const glide = added();
    glide.hide([FOOT, SAVE]);
    glide.open(FOOT);
    glide.open(SAVE);
    const wide = AFTER.part.w[SAVE] ?? 0;
    const seen: (readonly [share: number, words: string])[] = [];
    while (glide.step(16)) {
      expect(glide.part.x[SAVE]).toBe(AFTER.part.x[SAVE]);
      seen.push([(glide.part.w[SAVE] ?? 0) / wide, glide.part.words[SAVE] ?? ""]);
    }
    expect(seen[0]?.[0]).toBeLessThan(0.5);
    expect(seen.length).toBeGreaterThan(8);
    expect(seen.every(([share, words]) => (words === "Save") === share >= 0.8)).toBe(true);
    expect({ ...glide.part, moves: 0 }).toEqual({ ...AFTER.part, moves: 0, given: [] });
    expect(glide.isWaiting).toBe(false);
  });
  it("are there at once when somebody doesn't want to wait", () => {
    const glide = added();
    glide.hide([FOOT, SAVE]);
    glide.open(FOOT);
    glide.step(16);
    const { moves } = glide.part;
    glide.finish();
    // Whoever has drawn it before does that again.
    expect(glide.part.moves).toBeGreaterThan(moves);
    for (const what of ["isThere", "words", "x", "y", "w", "h"] as const) {
      expect(glide.part[what]).toEqual(AFTER.part[what]);
    }
    expect(glide.step(16)).toBe(false);
  });
  it("are there at once when somebody changes the page, but they were never seen", () => {
    const glide = added();
    glide.hide([FOOT, SAVE]);
    glide.open(FOOT);
    glide.step(16);
    const next = pageOf(`Home: screen, 390 x 844
  Main: rest
  Foot: 80 high, row
    "Save": button
    "Close": button
  Head: 60 high`);
    glide.follow(next);
    expect(glide.isWaiting).toBe(false);
    const names = next.page.cells.flatMap((cell) => (glide.isFresh(cell.at) ? cell.box.name : []));
    expect(names).toEqual(["Save", "Close"]);
    // Nothing opens there any more, whoever wants that.
    glide.open(at("Home.Foot.Close", next));
    expect(next.part.isThere.every(Boolean)).toBe(true);
  });
});

describe("boxes that come with a later step of a walk", () => {
  const later = new Set(["Home.Foot"]);
  it("aren't there, with all that is in them, until it's their step", () => {
    const glide = new Glide(AFTER);
    expect(glide.leave(later)).toEqual([]);
    expect([glide.part.isThere[FOOT], glide.part.isThere[SAVE]]).toEqual([false, false]);
    // Nothing else has moved for that, and nobody waits for them.
    expect(glide.part.y[at("Home.Head")]).toBe(AFTER.part.y[at("Home.Head")]);
    expect([glide.isWaiting, glide.step(16)]).toEqual([false, false]);
    // Whoever opens new boxes, such as the film of an agent, doesn't open these.
    glide.open(FOOT);
    glide.finish();
    expect(glide.part.isThere[FOOT]).toBe(false);
    expect(glide.leave(new Set())).toEqual([FOOT, SAVE]);
    expect(glide.isWaiting).toBe(true);
    glide.open(FOOT);
    glide.open(SAVE);
    rest(glide);
    expect(glide.part.words[SAVE]).toBe("Save");
    // And back again.
    glide.leave(later);
    expect(glide.part.isThere[SAVE]).toBe(false);
  });
  it("stay away when somebody draws on the page meanwhile", () => {
    const glide = new Glide(BEFORE);
    glide.leave(later);
    glide.follow(AFTER);
    expect([glide.part.isThere[FOOT], glide.part.isThere[at("Home.Head")]]).toEqual([false, true]);
  });
});
it("is there with one picture for whoever wants no motion", () => {
  const glide = added();
  glide.hide([FOOT, SAVE]);
  glide.open(FOOT);
  glide.open(SAVE);
  // Something has moved, and what stands beside it on the board goes along with the next picture.
  expect(glide.step(Number.POSITIVE_INFINITY)).toBe(true);
  expect({ ...glide.part, moves: 0 }).toEqual({ ...AFTER.part, moves: 0, given: [] });
});
