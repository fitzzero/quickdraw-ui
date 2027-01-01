// A link in a text: what it becomes, where it may lead, and what nobody gets into a page with one.
import { expect, it, vi } from "vitest";
import { Dice } from "#board/robot";
import {
  bold,
  button,
  code,
  column,
  drawing,
  each,
  fill,
  link,
  row,
  screen,
  text,
  title,
  words,
} from "#draw/index";
import { link as linkInText } from "#draw/text";
import type { Linked } from "#engine/linked";
import { newPart, take } from "#engine/given";
import type { OwnWords, Words } from "#engine/marks";
import { prepare } from "#engine/page";
import { leads, pressesIn } from "#marks/html";
import { marked } from "#marks/index";
import { bones } from "#skin/bones";
import { saidOf } from "#twin/html";
import { write } from "#twin/write";

const own = (one: Words): OwnWords => one as OwnWords;
const htmlOf = (one: Words): string => own(one).html.replaceAll(' translate="no"', "");
const nothing = (): void => undefined;

it("is a link with an address, and all of its words are one", () => {
  const all = words(
    "See ",
    link("the plan", "/plans/7"),
    ", or ",
    link("ask", "mailto:a@b.example"),
  );
  expect(htmlOf(all)).toBe(
    'See <a href="/plans/7">the plan</a>, or <a href="mailto:a@b.example">ask</a>',
  );
  expect([own(all).says, own(all).hasLinks]).toEqual(["See the plan, or ask", true]);
  // Some of them can be bold, or code. The link stands around all of that, whichever way somebody has put it together.
  const mixed = link(words("run ", code("bun dev"), bold(" now")), "/dev");
  const html = '<a href="/dev">run <code>bun dev</code><b> now</b></a>';
  expect(htmlOf(words(mixed))).toBe(html);
  expect(htmlOf(bold(link("all", "/")))).toBe('<a href="/"><b>all</b></a>');
  expect(htmlOf(words(link(bold("all"), "/")))).toBe('<a href="/"><b>all</b></a>');
  expect(own(words("Nothing leads ", bold("anywhere"))).hasLinks).toBe(false);
});

it.each([["/plans/7"], ["javascript:alert(1)"], [nothing], [null]])(
  "is the same link from `/draw/text`, which has no words of a drawing: %s",
  (to) => {
    const [one, other] = [link, linkInText].map((from) => {
      const { html, stretches } = own(words("See ", from("it", to)));
      return { html, stretches, presses: pressesIn(stretches) };
    });
    expect(other).toEqual(one);
  },
);

it("calls a function in the place of an address, and says that one can press it", () => {
  const [undo, tell] = [vi.fn(nothing), vi.fn(nothing)];
  const all = words("Gone. ", link(words("Und", bold("o")), undo), " or ", link("tell", tell), ".");
  const about = (k: number): string => `<a role="button" tabindex="0" data-press="${k}">`;
  expect(htmlOf(all)).toBe(`Gone. ${about(0)}Und<b>o</b></a> or ${about(1)}tell</a>.`);
  expect(pressesIn(own(all).stretches)).toEqual([undo, tell]);
  // Another function each time is no other text, as for a button.
  const again = (): Words =>
    words(
      "Gone. ",
      link("Undo", () => undefined),
    );
  expect(own(again()).html).toBe(own(again()).html);
});

it("is only words in a button and in a link of the drawing, and stays one in a row", () => {
  const Drawing = drawing({
    Home: screen({
      Save: button.row({ Name: text }),
      Go: link.column({ Row: row({ Where: title }) }),
      Card: row.to("Home")({ What: text }),
      Tile: button.row({ Spot: row.many({ Says: text }) }),
    }),
  });
  const says = words("See ", link(bold("the plan"), "/plans/7"), " or ", link("undo", nothing));
  const filled = fill(Drawing, "Home", {
    Save: { says: "Save", onPress: nothing },
    Go: { says: "Go", to: "/go" },
    Tile: { says: "Tile", onPress: nothing },
    ...{ Name: says, Where: says, What: says, Card: nothing },
    Spot: each([1], () => ({ Says: says })),
  });
  const { body } = write(filled, bones);
  // A browser that reads a link in another one ends the first one there.
  const inUsed = "See <b>the plan</b> or undo</";
  expect(body.split(inUsed)).toHaveLength(4);
  expect(body.match(/<a [^>]*>/g)).toEqual([
    expect.stringMatching(/^<a class="b\d+" .*href="\/go"/),
    '<a href="/plans/7">',
    '<a role="button" tabindex="0" data-press="0">',
  ]);
  expect(body).toMatch(/<p[^>]*>See <a href="\/plans\/7"><b>the plan<\/b><\/a> or <a role/);
});

it("never stands in another link, and two with the same address side by side are one", () => {
  const inner = words("the ", link("whole", "/a"), " plan");
  expect(htmlOf(words(link(inner, "/b")))).toBe('<a href="/b">the whole plan</a>');
  expect(htmlOf(words(link("one ", "/a"), link("link", "/a"), link("two", "/b")))).toBe(
    '<a href="/a">one link</a><a href="/b">two</a>',
  );
});

it("is only words without an address, or without a word that one could press", () => {
  const nowhere = [null, undefined, "", "  ", 7, {}, ["/x"], true] as unknown as readonly string[];
  for (const to of nowhere) {
    expect(htmlOf(words("a ", link("b", to), " c")), String(to)).toBe("a b c");
  }
  expect(htmlOf(words("a", link(" ", "/x"), link("", "/y"), "c"))).toBe("a c");
  // A server can send anything for the words as well.
  const sent = [7, null, undefined, { says: "x" }] as unknown as readonly string[];
  expect(sent.map((says) => htmlOf(words(link(says, "/x"))))).toEqual([
    ...['<a href="/x">7</a>', "", "", ""],
  ]);
});

const EVIL = [
  "javascript:alert(1)",
  "JaVaScRiPt:alert(1)",
  "  javascript:alert(1)",
  "\n\tjavascript:alert(1)",
  "java\nscript:alert(1)",
  "java\r\nscript:alert(1)",
  "java\tscript:alert(1)",
  "javascript\n:alert(1)",
  "javascript :alert(1)",
  "\u0000javascript:alert(1)",
  "\u0001javascript:alert(1)",
  "\u00a0javascript:alert(1)",
  "\ufeffjavascript:alert(1)",
  "javascript://example.com/%0aalert(1)",
  "javascript:/*https://example.com*/alert(1)",
  "data:text/html,<script>alert(1)</script>",
  "DATA:text/html;base64,PHNjcmlwdD5hbGVydCgxKTwvc2NyaXB0Pg==",
  "vbscript:msgbox(1)",
  "blob:https://example.com/1",
  "file:///etc/passwd",
  "intent://x#Intent;end",
  "view-source:https://example.com",
  ":javascript:alert(1)",
];
it("leaves only the words where an address could run something, whoever gives it", () => {
  for (const to of EVIL) {
    expect(leads(to), to).toBe(false);
    const all = words("Look: ", link("here", to), bold(link("there", to)), link(code("x"), to));
    expect(htmlOf(all), to).toBe("Look: here<b>there</b><code>x</code>");
    expect([own(all).hasLinks, own(all).stretches.some((one) => "to" in one)]).toEqual([
      false,
      false,
    ]);
    // An address that stands in there is one like any other, and leads to where one reads it.
    const typed = htmlOf(marked(`[here](${to})`)).replace(/<a href="(https:[^"]*)">\1<\/a>/, "$1");
    expect(typed, to).not.toContain("<a");
    // Not even around one that is safe.
    expect(htmlOf(words(link(words("a ", link("b", "/x")), to)))).toBe("a b");
  }
  for (const to of [
    "/a:b",
    "?a=b:c",
    "#a:b",
    "./javascript:x",
    "HTTPS://A.EXAMPLE",
    "tel:+1",
    "x",
  ]) {
    expect(leads(to), to).toBe(true);
  }
});

/** What a browser takes for the beginning of an address, by its own rules: it knows no spaces around it, and no line in it. */
function schemeOf(address: string): string | undefined {
  // eslint-disable-next-line no-control-regex
  const seen = address.replace(/^[\0- ]+|[\0- ]+$/g, "").replaceAll(/[\t\n\r]/g, "");
  return /^([a-z][a-z0-9+.-]*):/i.exec(seen)?.[1]?.toLowerCase();
}
it("has nothing but the four that are safe, however somebody writes an address", () => {
  const dice = new Dice(11);
  const SIGNS = [
    "\t",
    "\n",
    "\r",
    " ",
    "\0",
    "\u0001",
    "\u001f",
    "\u00a0",
    "\ufeff",
    "%0a",
    "&#10;",
    "/",
    "\\",
    ":",
  ];
  const NAMES = [
    "javascript",
    "data",
    "vbscript",
    "https",
    "http",
    "mailto",
    "tel",
    "file",
    "blob",
  ];
  let count = 0;
  for (let round = 0; round < 5000; round++) {
    const name = [...dice.pick(NAMES)]
      .map((letter) => (dice.next() < 0.3 ? letter.toUpperCase() : letter))
      .map((letter) => (dice.next() < 0.06 ? dice.pick(SIGNS) + letter : letter));
    const start = dice.next() < 0.3 ? dice.pick(SIGNS) : "";
    const end = dice.next() < 0.2 ? dice.pick(SIGNS) : "";
    const to = `${start}${name.join("")}${end}:${dice.pick(["alert(1)", "//a.example", "//%0aalert(1)", "a@b"])}`;
    for (const one of [words(link("x", to)), marked(`[x](${to})`)]) {
      const [, found] = /href="([^"]*)"/.exec(own(one).html) ?? [];
      if (found !== undefined) {
        count += 1;
        const address = found.replaceAll("&amp;", "&").replaceAll("&lt;", "<");
        expect([undefined, "http", "https", "mailto", "tel"], JSON.stringify(to)).toContain(
          schemeOf(address),
        );
      }
    }
  }
  expect(count).toBeGreaterThan(500);
});

it("stays an address and nothing else in the HTML, whatever stands in it", () => {
  const to = `/x" onmouseover="alert(1)" y='<b>&amp;</b>`;
  expect(htmlOf(words(link("x", to)))).toBe(
    `<a href="/x&quot; onmouseover=&quot;alert(1)&quot; y='&lt;b&gt;&amp;amp;&lt;/b&gt;">x</a>`,
  );
});

it("only takes what `link` has made, and nothing that looks like it", () => {
  const sent: unknown = JSON.parse('{"says":"x","to":"/y"}');
  expect(htmlOf(words("a", sent as Linked, "b"))).toBe("ab");
  const real = link("x", "/y");
  expect(htmlOf(words({ ...(real as object) } as Linked))).toBe("");
  expect(() => Object.assign(real, { to: "javascript:alert(1)" })).toThrow(TypeError);
  // As a box of a drawing, it has only its words. In a text, that's nothing.
  expect(htmlOf(words("a", link("x") as unknown as string, "b"))).toBe("ab");
});

const Chat = drawing({
  Chat: screen({
    Card: text.to("Chat"),
    Message: column.many({ Says: text, Who: text("Ada") }),
  }),
});
const rowWith = (one: Words | string): object => ({ onPress: nothing, Says: one });
const pageWith = (one: Words | string): string => {
  const Message = { items: [1], row: () => rowWith(one), shared: undefined };
  const values = { Card: { says: one, onPress: nothing }, Message };
  return write(fill(Chat, "Chat", values as never), bones).body;
};

it("stands in a row or a text that one can press, and then all of that is no button any more", () => {
  const [plain, withLink] = [pageWith("Nothing"), pageWith(words("See ", link("it", "/x")))];
  // The row and the text, each a button as long as it's one thing.
  expect(plain.match(/ role="button"/g)).toHaveLength(2);
  expect(withLink.match(/ role="button"/g)).toBeNull();
  expect(withLink.match(/ data-press/g)).toHaveLength(2);
  expect(withLink.match(/<a href="\/x">it<\/a>/g)).toHaveLength(2);
  expect(pageWith(bold("Nothing")).match(/ role="button"/g)).toHaveLength(2);
});

it("says so again when a link comes into a row, and when it goes", () => {
  const { cells } = prepare(Chat, "Chat", bones);
  const rows = cells.find((cell) => cell.rows)?.rows;
  const part = newPart(rows as NonNullable<typeof rows>);
  const roles = ["Nothing", words("See ", link("it", nothing)), "Nothing"].map((one) => {
    take(part, rowWith(one));
    return saidOf(part, part.list.cells[0] as (typeof cells)[number])["role"];
  });
  expect(roles).toEqual(["button", undefined, "button"]);
});
