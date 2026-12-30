// What a server sends has the type that somebody claims, and a message is just where a stranger's words go. Words that stand out bring HTML
// that goes into a page as it is. So nothing but what `words`, `bold` and `code` have made may pass for them.
import { expect, it, vi } from "vitest";
import { bold, code, column, drawing, each, fill, screen, text, title, words } from "#draw/index";
import type { OwnWords } from "#engine/marks";
import { bones } from "#skin/bones";
import { write } from "#twin/write";

const Chat = drawing({
  Chat: screen({
    Name: title,
    Words: text,
    List: column({ Message: column.many({ Says: text }) }),
  }),
});
/** The HTML of the boxes with words, each without its own tag. No compiler looks at what they get. */
function insideOf(sent: unknown): readonly string[] {
  const Row = (): object => ({ Says: sent });
  const { body } = write(
    fill(Chat, "Chat", { Name: sent, Words: sent, Message: each([1], Row) } as never),
    bones,
  );
  expect(body).not.toContain("<img");
  return [...body.matchAll(/<(h[12]|p|span) class="b\d+"[^>]*>(.*?)<\/\1>/g)].map(
    ([, , all = ""]) => all,
  );
}
const IMG = "<img src=x onerror=alert(1)>";
const overTheLine = (sent: object): unknown => JSON.parse(JSON.stringify(sent));
const LIKE_OURS = overTheLine({ says: "hello", stretches: [], html: IMG });

it.each([
  ["a string", IMG, "&lt;img src=x onerror=alert(1)&gt;"],
  ["an object that looks like ours", LIKE_OURS, "hello"],
  ["the same beside a press", { says: LIKE_OURS }, ""],
  ["any other object", overTheLine({ html: IMG, bold: IMG }), ""],
  ["a list", overTheLine([IMG]), ""],
  ["ours after a server had them", overTheLine({ ...bold("hello"), html: IMG }), "hello"],
])("never takes what a server sends for HTML: %s", (_, sent, seen) => {
  expect(insideOf(sent)).toEqual([seen, seen, seen]);
});

it("takes none of that as a piece either", () => {
  const sent = LIKE_OURS as string;
  const stretches = overTheLine({ says: "", stretches: [{ says: IMG }], html: IMG }) as string;
  expect(insideOf(words("See ", sent, bold(stretches), code(sent), "."))).toEqual(
    Array.from({ length: 3 }, () => "See ."),
  );
});

it("has nothing left of ours when somebody mixes in what a server has sent", () => {
  const own = bold("hello");
  const plain = ["hello", "hello", "hello"];
  expect(insideOf({ ...own, ...(LIKE_OURS as object) })).toEqual(plain);
  expect(insideOf(Object.assign({}, own, LIKE_OURS))).toEqual(plain);
  // And nobody changes one that is there already.
  expect(() => Object.assign(own, LIKE_OURS)).toThrow(TypeError);
  expect(Reflect.set(own, "html", IMG)).toBe(false);
  expect(insideOf(own)).toEqual(plain.map((says) => `<b>${says}</b>`));
});

it("knows those that another copy of this package has made", async () => {
  vi.resetModules();
  const other = await import("#draw/index");
  expect(other.bold).not.toBe(bold);
  const theirs = other.words("See ", other.bold("plan 7"));
  expect(insideOf(theirs)[0]).toBe("See <b>plan 7</b>");
  const both = words("Please: ", theirs, ".") as OwnWords;
  expect(both.html).toBe("Please: See <b>plan 7</b>.");
});
