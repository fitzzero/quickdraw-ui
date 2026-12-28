import { expect, it } from "vitest";
import { column, drawing, each, fill, type Filled, row, screen, text, title } from "#draw/index";
import { newPart, take } from "#engine/given";
import { prepare } from "#engine/page";
import { bones } from "#skin/bones";
import { levelsOf } from "#twin/html";
import { write } from "#twin/write";

const App = drawing({
  Home: screen({
    Ask: column.over("Home").at("middle")({ Sure: title("Sure?") }),
    Line: row.many({ Who: title }),
    Bar: row.onlyIn("chat")({ Chat: title("Night walk") }),
    Main: column.onlyIn("ready")({ Heading: title("Your chats"), Next: title("Older") }),
    End: text("The end"),
  }),
  Press: screen({ Way: title("One chat").to("Home"), Heading: title("Lines") }),
});
type Is = readonly ("chat" | "ready")[];
const home = (is: Is): Filled =>
  fill(App, "Home", { is, Ask: true, Line: each(["Ada"], (Who) => ({ Who })) });
/** The tag of each title in the text. */
const tagsOf = (page: Filled): Readonly<Record<string, string>> =>
  Object.fromEntries(
    [...write(page, bones).body.matchAll(/<(h\d)[^>]*>([^<]*)/g)].map(([, tag, says]) => [
      says,
      tag,
    ]),
  );
const REST = { "Sure?": "h2", Ada: "h2", Older: "h2" };

it("makes the first title that is there the main one, but none in a row or on top", () => {
  expect(tagsOf(home(["chat", "ready"]))).toEqual({
    ...REST,
    ...{ "Night walk": "h1", "Your chats": "h2" },
  });
  expect(tagsOf(home(["ready"]))).toEqual({
    ...REST,
    ...{ "Night walk": "h2", "Your chats": "h1" },
  });
  // Without any, nobody has the rank.
  expect(tagsOf(home([]))).toEqual({ ...REST, "Night walk": "h2", "Your chats": "h2" });
});

it("hands the rank on while the page runs, and says nothing where the tag is right", () => {
  const page = prepare(App, "Home", bones);
  const part = newPart(page);
  const levels = (is: Is): object => {
    take(part, home(is).values);
    // As a build has written it with the first chat closed.
    const all = levelsOf(part, (at) => (page.cells[at]?.box.name === "Heading" ? "h1" : "h2"));
    return Object.fromEntries(
      all.flatMap(([at, level]) => (level ? [[page.cells[at]?.box.name, level]] : [])),
    );
  };
  expect(levels(["ready"])).toEqual({});
  expect(levels(["chat", "ready"])).toEqual({ Chat: "1", Heading: "2" });
  expect(levels(["ready"])).toEqual({});
  expect(levels([])).toEqual({ Heading: "2" });
});

it("takes the next title when somebody can press the first one, because that is a button", () => {
  const page = (Way: (() => void) | null): Filled => fill(App, "Press", { Way });
  expect(tagsOf(page(() => undefined))).toEqual({ "One chat": "h2", Lines: "h1" });
  expect(tagsOf(page(null))).toEqual({ "One chat": "h1", Lines: "h2" });
});
