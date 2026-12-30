// What a screen reader hears of what has come with a step.
import { expect, it } from "vitest";
import { asNotes } from "#board/fixture";
import { momentAt, type Step, stepsOf } from "#board/walk";
import { alone } from "#board/wire";
import { surfaceOn } from "#web/board/fixture";
import { newsSaid } from "#web/board/walk-news";

const TEXT = `Ada: screen, 390 x 844
  List: rest, scrolls
    New: 270 wide
      Says: text "I'm on my way"
    Hint: text "Nobody has written yet", only in empty
  Send: button
  Button 2: button "Save"
  Box 3: 40 high
  No connection: 320 wide, over Ada, middle
    Sorry: title "No connection"
    Waits: text "Your message waits here."
    Again: button "Try again"
Server: row, 630 wide
  Door: service, 190 wide, 96 high
  Shelf: 300 wide
    A: text "One"
    B: text "Two"
    C: text "Three"
    D: text "Four"
    E: text "Five"
    F: text "Six"
Send -> Door: sends
Door -> Shelf
`;
/** What one hears at the first of these steps. */
function heardOf(...shows: readonly (readonly string[])[]): string {
  const steps = shows.map((own, n): Step => ({ id: `${n}`, n, says: "Look.", shows: own }));
  const surface = surfaceOn(alone({ n: 0, text: TEXT, beside: { notes: asNotes(steps) } }));
  const moment = momentAt(surface.copy.shown, stepsOf(surface.copy.notes.values()), 0);
  surface.play(moment);
  return newsSaid(surface, moment);
}

it("says a box by its name, with the words in it, and nothing twice", () => {
  expect(heardOf(["Ada.List.New"])).toBe(`Now there: New, "I'm on my way".`);
  expect(heardOf(["Ada.No connection"])).toBe(
    'Now there: No connection, "Your message waits here.", "Try again".',
  );
  // It shows nothing but its own name.
  expect(heardOf(["Ada.Send"])).toBe("Now there: Send.");
  expect(heardOf(["Server.Door"])).toBe("Now there: Door, service.");
});
it("leaves out a name that nobody has chosen, when there is more to say", () => {
  expect(heardOf(["Ada.Button 2"])).toBe('Now there: "Save".');
  expect(heardOf(["Ada.Box 3"])).toBe("Now there: Box.");
});
it("says an arrow and a state, and several things one after another", () => {
  expect(heardOf(["Server.Door", "Ada.Send -> Server.Door"])).toBe(
    'Now there: Door, service; an arrow from Send to Door, "sends".',
  );
  expect(heardOf(["Server.Door -> Server.Shelf"])).toBe("Now there: an arrow from Door to Shelf.");
  expect(heardOf(["Ada.List.empty"])).toBe(
    `Now there: List, "I'm on my way", "Nobody has written yet", empty.`,
  );
});
it("leaves out what only comes with a later step, and most of a long list", () => {
  expect(heardOf(["Ada.No connection"], ["Ada.No connection.Again"])).toBe(
    'Now there: No connection, "Your message waits here.".',
  );
  expect(heardOf(["Server.Shelf"])).toBe(
    'Now there: Shelf, "One", "Two", "Three", "Four", and 2 more.',
  );
});
it("says nothing where nothing has come", () => {
  expect(heardOf([])).toBe("");
});
