// What people type, and what stands out of that. Whoever has typed it can be anybody, so there is nothing that it falls over.
import { expect, it } from "vitest";
import { Dice } from "#board/robot";
import type { OwnWords } from "#engine/marks";
import { marked } from "#marks/index";

const own = (typed: string): OwnWords => marked(typed) as OwnWords;
/** Shorter than the HTML: `b` for bold words, `c` for code, and `a` for a link that leads to what stands behind it. */
const seen = (typed: string): string =>
  own(typed)
    .html.replaceAll(' translate="no"', "")
    .replaceAll(/<a href="([^"]*)">\1<\/a>/g, "<$1>")
    .replaceAll(/<a href="([^"]*)">/g, "<a $1>")
    .replaceAll("code>", "c>")
    .replaceAll("&amp;", "&")
    .replaceAll("&quot;", '"');

it("knows bold words, code, a link and an address alone", () => {
  expect(seen("See [the plan](/plans/7) or `bun dev`, and https://example.com")).toBe(
    "See <a /plans/7>the plan</a> or <c>bun dev</c>, and <https://example.com>",
  );
  expect(seen("**Today**, all of `it` **in `one` [bold **line**](/x) here**.")).toBe(
    "<b>Today</b>, all of <c>it</c> <b>in </b><b><c>one</c></b><b> </b><a /x><b>bold line</b></a><b> here</b>.",
  );
  expect(own("See [the plan](/plans/7), **now**").says).toBe("See the plan, now");
  expect(own("See [the plan](/plans/7), **now**").typed).toBe("See [the plan](/plans/7), **now**");
});

it("reads nothing in code any further", () => {
  expect(seen("`**a** [b](/c) https://a.example`")).toBe("<c>**a** [b](/c) https://a.example</c>");
  // Code counts before all else, also where it begins in something that isn't over yet.
  expect(seen("**a `b** c` d")).toBe("**a <c>b** c</c> d");
  expect(seen("[a `b](/c)` d](/e)")).toBe("<a /e>a <c>b](/c)</c> d</a>");
  expect(seen("``a ` b`` and `c`")).toBe("<c>a ` b</c> and <c>c</c>");
});

it.each([
  "don`t and won`t, 5` long and 6` wide",
  "` `, ``, ` a `, `a",
  "2 ** 3 ** 4, x**2 + y**2, 2**3**4",
  "f(*args, **kwargs), f(**a, **b), f(**a,**b)",
  "*one* _two_ __three__ ***four*** ~~five~~ ****",
  "** a**, **a **, ****, ** **",
  "un**believ**able",
  "**never ended\nand **here neither",
  "[a] (/b), [a](b), [a](/b c), [a]( /b), [a](/b, a](/b), [](/b), [ ](/b)",
  '[a](//b.example), [a](/\\b.example), [a](www.b.example), [a](/b"c), [a](/b`c)',
  "![a photo](/a.png), items[0](x), [1][2]",
  "xhttps://a.example, https://, https:// a, https://., ftp://a.example, www.a.example, a@b.example",
  "https://bank.example@evil.example, https://a:b@evil.example/x",
])("leaves everything else as it was typed: %s", (typed) => {
  expect(own(typed).stretches).toEqual([{ says: typed }]);
});

it("begins and ends bold words where words do, in languages without spaces as well", () => {
  expect(seen("**S**pecific and **M**easurable")).toBe("<b>S</b>pecific and <b>M</b>easurable");
  expect(seen("(**a**), **b**: **c.** **d**… “**e**”")).toBe(
    "(<b>a</b>), <b>b</b>: <b>c.</b> <b>d</b>… “<b>e</b>”",
  );
  expect(seen("これは**重要**です。**注意：**これは「**はい**」")).toBe(
    "これは<b>重要</b>です。<b>注意：</b>これは「<b>はい</b>」",
  );
  expect(seen("⚠️**Warning** 1️⃣**One**")).toBe("⚠️<b>Warning</b> 1️⃣<b>One</b>");
  expect(seen("**a **b** c** d**")).toBe("<b>a b c</b> d**");
  // What begins in a link ends in it.
  expect(seen("**[a**](/b) c** [d **e](/f) g**")).toBe(
    "<a /b><b>a**</b></a><b> c</b> <a /f>d **e</a> g**",
  );
});

it("ends an address where the sentence goes on", () => {
  expect(
    seen("(see https://a.example/b_(c)). Or https://a.example/?d[]=1&e=2, https://a.example!"),
  ).toBe(
    "(see <https://a.example/b_(c)>). Or <https://a.example/?d[]=1&e=2>, <https://a.example>!",
  );
  expect(
    seen("\"https://a.example\" <https://a.example> 'https://a.example' _https://a.example/_"),
  ).toBe(
    "\"<https://a.example>\" &lt;<https://a.example>&gt; '<https://a.example>' _<https://a.example/>_",
  );
  expect(
    seen("**https://a.example** **See https://a.example/b.** https://a.example,https://b.example"),
  ).toBe(
    [
      "<a https://a.example><b>https://a.example</b></a> <b>See </b><a https://a.example/b><b>https://a.example/b</b></a>",
      "<b>.</b> <https://a.example>,<https://b.example>",
    ].join(""),
  );
  expect(
    seen(
      "詳しくはhttps://a.example/b。https://a.exampleを見て https://a.example에서 https://a.example…",
    ),
  ).toBe(
    "詳しくは<https://a.example/b>。<https://a.example>を見て <https://a.example>에서 <https://a.example>…",
  );
  expect(
    seen("HTTPS://A.EXAMPLE/É?ü=ж http://localhost:3000/x https://a.example:x https://a.example:"),
  ).toBe(
    "<HTTPS://A.EXAMPLE/É?ü=ж> <http://localhost:3000/x> <https://a.example>:x <https://a.example>:",
  );
});

it("takes as the address of a link what somebody means as one", () => {
  const all = [
    "/",
    "/a(b)c",
    "./a",
    "../a",
    "?a=b",
    "#a",
    "mailto:a@b.example",
    "tel:+1",
    "http://a.example",
  ];
  for (const to of all) {
    expect(seen(`[x](${to})`), to).toBe(`<a ${to}>x</a>`);
  }
  expect(seen("[[a]](/b) [a [b](/c) d](/e)")).toBe("<a /b>[a]</a> [a <a /c>b</a> d](/e)");
});

it("never lets one read another address than where a link leads", () => {
  const bank = "https://bank.example";
  for (const says of [
    bank,
    `${bank}/login`,
    "www.bank.example",
    `Go to ${bank}, now`,
    `\`${bank}\``,
  ]) {
    // The two addresses can be links, but each of them only to where one reads it.
    for (const { says: one, to = one } of own(`[${says}](https://evil.example)`).stretches) {
      expect(to, says).toBe(one);
    }
  }
  expect(seen(`[${bank}](https://bank.example@evil.example)`)).not.toContain("<a ");
  // The same place is fine, also when somebody has made the words shorter.
  expect(seen(`[${bank}/a…](${bank}/a/b/c)`)).toBe(`<a ${bank}/a/b/c>${bank}/a…</a>`);
  expect(seen(`[www.bank.example](${bank}/a)`)).toBe(`<a ${bank}/a>www.bank.example</a>`);
});

it("ends each mark in its line, and leaves all between two fences alone", () => {
  expect(seen("**a\nb** `c\nd` [e\nf](/g)\r\n**h**")).toBe("**a\nb** `c\nd` [e\nf](/g)\n<b>h</b>");
  const fence = "```js\nconst a = **b** `c`; // https://a.example\n```";
  expect(seen(`**a**\n${fence}\n**b**`)).toBe(`<b>a</b>\n${fence}\n<b>b</b>`);
  expect(seen("````\n```\n**a**\n````\n**b**")).toBe("````\n```\n**a**\n````\n<b>b</b>");
  // While an answer comes in, its fence hasn't ended yet.
  expect(seen("Run:\n```\nbun **dev")).toBe("Run:\n```\nbun **dev");
  expect(seen("```bun dev``` runs it")).toBe("<c>bun dev</c> runs it");
});

it("shows what a server sends in the place of words", () => {
  const all = [7, null, undefined, { says: "x" }, ["**x**"]] as unknown as readonly string[];
  expect(all.map((one) => own(one).says)).toEqual(["7", "", "", "", ""]);
});

/** Letters that mean something here, and some that don't. */
const SIGNS = [
  ...[
    "**",
    "**",
    "*",
    "`",
    "``",
    "```",
    "[",
    "]",
    "(",
    ")",
    "](/a)",
    "](https://a.example/b)",
    "![",
    "\\",
  ],
  ...[
    "https://",
    "https://a.example",
    "http://b.example/c?d=e#f",
    "/",
    "@",
    ":",
    ".",
    ",",
    "<",
    ">",
    '"',
    "&",
  ],
  ...[
    " ",
    " ",
    " ",
    "\n",
    "\r\n",
    "\t",
    "\0",
    "a",
    "Ada",
    "7",
    "é",
    "の",
    "ا",
    "👍🏽",
    "\ud83d",
    "\u200b",
    "javascript:",
  ],
];
it("never falls over, and says the words that somebody has typed without their marks", () => {
  const dice = new Dice(5);
  let [bold, links, codes] = [0, 0, 0];
  for (let round = 0; round < 2000; round++) {
    const typed = Array.from({ length: dice.below(30) }, () => dice.pick(SIGNS)).join("");
    const { says, stretches, html } = own(typed);
    const plain = typed.replaceAll(/\r\n?/g, "\n").replaceAll("\0", "");
    // Nothing is new, and nothing has gone elsewhere: all of it stands in what was typed, in that order.
    let at = 0;
    let gone = "";
    for (const letter of says) {
      const next = plain.indexOf(letter, at);
      expect(next, JSON.stringify(typed)).toBeGreaterThanOrEqual(0);
      gone += plain.slice(at, next);
      at = next + letter.length;
    }
    gone += plain.slice(at);
    // Only marks are away, and the addresses of links.
    expect(/^[[\]()*`:/.a-z]*$/.test(gone), JSON.stringify([typed, says])).toBe(true);
    expect(html).not.toMatch(/href="(?!https?:|\/a")/);
    bold += Number(stretches.some(({ isBold }) => isBold));
    links += Number(stretches.some(({ to }) => to !== undefined));
    codes += Number(stretches.some(({ isCode }) => isCode));
  }
  // The random texts have some of each.
  expect(Math.min(bold, links, codes)).toBeGreaterThan(40);
});

it("finds all marks again that somebody has put around random words", () => {
  const dice = new Dice(9);
  const WORDS = ["Low", "tide", "is at 13:20", "naïve", "明日", "3 of 4", "don't", "a_b"];
  for (let round = 0; round < 500; round++) {
    const pieces = Array.from({ length: 1 + dice.below(8) }, () => {
      const says = dice.pick(WORDS);
      return dice.pick([
        ...[[says, { says }] as const, [`**${says}**`, { says, isBold: true }] as const],
        ...[[`\`${says}\``, { says, isCode: true }] as const],
        ...[[`[${says}](/plans/7)`, { says, to: "/plans/7" }] as const],
        ...[[`**[${says}](/x)**`, { says, to: "/x", isBold: true }] as const],
        [
          "https://a.example/b",
          { says: "https://a.example/b", to: "https://a.example/b" },
        ] as const,
      ]);
    });
    const typed = pieces.map(([one]) => one).join("\n");
    const found = own(typed).stretches.filter(({ says }) => says !== "\n");
    const wanted = pieces.map(([, one]) => one as object);
    // Plain words go together with the ends of the lines around them.
    const isPlain = (one: object): boolean => Object.keys(one).length === 1;
    const clean = ({ says, isBold, isCode, to }: OwnWords["stretches"][number]): object =>
      Object.fromEntries(
        Object.entries({ says, isBold, isCode, to }).filter(([, one]) => one !== undefined),
      );
    expect(
      found.map(clean).filter((one) => !isPlain(one)),
      typed,
    ).toEqual(wanted.filter((one) => !isPlain(one)));
    expect(own(typed).says).toBe(pieces.map(([, one]) => one.says).join("\n"));
  }
});

it("takes no longer for a line that somebody has made to be slow", () => {
  const many = (one: string, count = 60_000): string => one.repeat(Math.ceil(count / one.length));
  const slow = {
    brackets: many("["),
    "closed ones": many("[a]("),
    "one in another": `${many("[")}${many("](/x)")}`,
    "bad ones in good ones": `${many("[a](/")}<${many(")")}`,
    "words that lie": `${many("[")}${many("https://a.example](https://b.example)")}`,
    "links without words": `${many("[ ")}${many("](/x)")}`,
    backticks: many("` "),
    "backticks of all lengths": Array.from({ length: 340 }, (_, k) => "`".repeat(k + 1)).join(" "),
    stars: `${many("**a ")}${many("b** ")}`,
    names: many("https://a@"),
    paths: many("https://a/("),
    "the end of an address": `https://a.example/${many("!")}a`,
    "the end of another one": `[www.${many(".")}a](/x)`,
    spaces: `[a](/${many(" ")}x)`,
    fences: many("```\n"),
  };
  const timeOf = (typed: string): number => {
    const from = performance.now();
    marked(typed);
    return performance.now() - from;
  };
  timeOf(many("a [b](/c) `d` **e** "));
  for (const [name, typed] of Object.entries(slow)) {
    // Whoever goes through it once for each letter takes minutes.
    expect(timeOf(typed), name).toBeLessThan(3000);
  }
});
