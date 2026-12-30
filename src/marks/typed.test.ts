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
  '[a](//b.example), [a](/\\b.example), [a](www.b.example), [a](/b"c), [a](/b`c), [a](https://?b)',
  "![a photo](/a.png), items[0](x), [1][2]",
  "xhttps://a.example, https://, https:// a, https://., ftp://a.example, www.a.example, a@b.example",
  "https://bank.example@evil.example, https://a:b@evil.example/x",
  "[a](https://bank.example@evil.example), [a](https://a:b@evil.example/x), [a](http://@evil.example)",
  "[\u200b](/a), [\u2060 \u00ad](/a)",
  "\u202ehttps://a.example/moc.knab//:sptth **a** `b` [c](/d)",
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

const [bank, evil] = ["https://bank.example", "https://evil.example"];
it("never lets one read another address than where a link leads", () => {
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
  expect(seen(`[${bank}](mailto:a@evil.example)`)).toBe(`[<${bank}>](mailto:a@evil.example)`);
  // The same place is fine, also when somebody has made the words shorter.
  expect(seen(`[${bank}/a…](${bank}/a/b/c)`)).toBe(`<a ${bank}/a/b/c>${bank}/a…</a>`);
  expect(seen(`[www.bank.example](${bank}/a)`)).toBe(`<a ${bank}/a>www.bank.example</a>`);
  expect(seen(`[**${bank}/a**](${bank}/a/b)`)).toBe(`<a ${bank}/a/b><b>${bank}/a</b></a>`);
  expect(seen("[https://**bank**.example](https://bank.example)")).toBe(
    `<a ${bank}>https://<b>bank</b>.example</a>`,
  );
  expect(seen(`([${bank}/a](${bank}/a)). [${bank}](${bank}), **[${bank}](${bank})**`)).toBe(
    `(<${bank}/a>). <${bank}>, <a ${bank}><b>${bank}</b></a>`,
  );
  expect(seen("[https://銀行.example](https://銀行.example/a)")).toBe(
    "<a https://銀行.example/a>https://銀行.example</a>",
  );
  // So is an address with another one in it, when one reads all of it.
  const both = `${bank}/of/https://a.example/`;
  expect(seen(`[${both}](${both}), [${both} (old)](${both})`)).toBe(
    `<${both}>, <a ${both}>${both} (old)</a>`,
  );
  // And whatever is no address can lead anywhere.
  for (const says of [
    ...["//nolint", "a // b", "and/or", "a@b.example", "bank.example", "\u200fقهوة\u200f"],
    ...["What is https:// for?", "www.", "https://…", "http-server", "HTTP/2", "http::get"],
  ]) {
    expect(seen(`[${says}](/x)`)).toBe(`<a /x>${says}</a>`);
  }
});

/** Each link that somebody has typed leads to what one reads there, or there is none. */
function expectHonest(typed: string, about = typed): void {
  for (const { says, to = says } of own(typed).stretches) {
    expect(to, about).toBe(says);
  }
}
/** One sees nothing where these stand, or hardly anything. Some of them are gone in the HTML already. */
const UNSEEN = [
  ...["\0", "\u0001", "\v", "\f", "\u007f", "\u00ad", "\u034f", "\u061c", "\u200a", "\u200b"],
  ...["\u200d", "\u200f", "\u2028", "\u202a", "\u202f", "\u2060", "\u2066", "\u2800", "\u3164"],
  ...["\ufe0f", "\ufeff", "\ufffc", "\u{e0001}", "\u{e0100}"],
];
it("isn't fooled by what stands in an address and is gone when one reads it", () => {
  for (const one of UNSEEN) {
    const code = one.codePointAt(0)?.toString(16);
    for (const says of [
      ...[`https:${one}//bank.example`, `https:/${one}/bank.example`, `ht${one}tps://bank.example`],
      ...[`${one}https://${one}bank.example`, `www${one}.bank.example`, `a${one}www.bank.example`],
    ]) {
      expectHonest(`[${says}](${evil})`, `${code}: ${says}`);
    }
  }
  for (const says of [
    ...["https:**//bank.example**", "https:/**/bank.example**", "**https:**//bank.example"],
    ...["https://**bank**.example", "ht**tps**://bank.example", "**www**.bank.example"],
    ...["`https:`//bank.example", "https:`//`**bank**.example", "_https://bank.example_"],
  ]) {
    expectHonest(`[${says}](${evil})`);
  }
  // Neither by an accent on a sign, nor by others that only look like these.
  for (const sign of [":\u0338//", ":/\u0338/", "://…", ":⁄⁄", "∶//", "∶∕∕"]) {
    expectHonest(`[https${sign}bank.example](${evil})`);
  }
  // Letters in the other order, which these signs turn around once more.
  expectHonest(`[\u202eelpmaxe.knab//:sptth](${evil})`);
  const parts = ["example", ".", "bank", "//", ":", "https"].join("\u200f");
  expectHonest(`[\u202b${parts}](${evil})`);
  expectHonest(`https:/[\u202b a\u200f/bank.example\u202c](${evil})`);
  // On a page that one reads from the right, these need no such sign.
  expectHonest(`[בנק//:https](${evil}) [בנק.www](${evil})`);
  // That's only so in the line in which they stand.
  expect(seen("\u202ea\n[b](/c)")).toBe("\u202ea\n<a /c>b</a>");
});
it.each([
  `[https:](${evil})[//bank.example/login](${evil})`,
  `[https:](${evil}/1)[//bank.example/login](${evil}/2)`,
  `[https:**//bank.example/login**](${evil})`,
  `https://[bank.example/login](${evil})`,
  `https://bank.example[/login](${evil})`,
  `https:[//bank.example](${evil})`,
  `[https:](${evil})//bank.example`,
  `[h](${evil})ttps://bank.example/`,
  `www.[bank.example](${evil})`,
  `**https**[://bank.example](/x)`,
  `[www](${evil})\u200b.[bank](${evil}).example`,
  `[https://bank.example/](${evil})[login](/x)`,
  `https://bank.example/…[/login](${evil})`,
  `[https://銀行.example](${evil})`,
  `[https://evil.example/,https://bank.example/login](${evil})`,
  `**https://evil.example/,**[https://bank.example/login](${evil})`,
  `https://evil.example/https://"[bank.example/login](${evil})`,
  // Without the last link, there is another address, and so on to the first one.
  `[https://bank.example](${bank}.evil.example)[.evil.example](/x)`,
  `[https://bank](${bank})[.example https://bank](${bank})[.example](/x)`,
])(
  "isn't fooled by links that say an address together, or with the words beside them: %s",
  (typed) => {
    expectHonest(typed);
  },
);
it("leads nowhere when something hangs on the host of an address alone", () => {
  for (const more of [
    ".**bank.example**",
    "\u200b.bank.example/a",
    "\u200b@bank.example/a",
    "\ufe0f\u200ba",
  ]) {
    expect(own(`${evil}${more}`).stretches.filter(({ to }) => to !== undefined)).toEqual([]);
  }
  expect(seen(`[${evil}](${evil}).bank.example`)).toBe(`[<${evil}>](<${evil}>).bank.example`);
  expect(seen(`${evil}\u200b and ${evil}/**a**`)).toBe(`<${evil}>\u200b and <${evil}/><b>a</b>`);
  // One sees a space as wide as that.
  expect(seen(`${evil}\u2003a, ${evil}’s, ${evil}、a`)).toBe(
    `<${evil}>\u2003a, <${evil}>’s, <${evil}>、a`,
  );
});
it("lets whatever stands beside an address lead wherever it wants", () => {
  expect(seen("https://a.example/b [c](/d), (https://a.example/b), [e](/f)")).toBe(
    "<https://a.example/b> <a /d>c</a>, (<https://a.example/b>), <a /f>e</a>",
  );
  expect(seen("詳しくはhttps://a.example/b。[計画](/c)を見て")).toBe(
    "詳しくは<https://a.example/b>。<a /c>計画</a>を見て",
  );
});

/** What a browser takes for the place that an address leads to, by its own rules. */
const placeOf = (address: string): string | undefined =>
  URL.canParse(address) ? new URL(address).host.replace(/^www\./, "") : undefined;
/** The beginning of an address of which one knows for certain where it leads, and all that hangs on it. */
const READ =
  /(?:https?:\/\/+(?:www\.)?|www\.)([a-z]+(?:\.[a-z]+)*)(?![\p{L}\p{N}\p{M}_.@:-])(?=((?:(?!\*\*)[^\s`()[\]]|\([^\s()[\]*]*\)|\[[^\s()[\]*]*\]|[([])*))/giu;
it("leads to each address that one reads in a line, whatever somebody types", () => {
  const dice = new Dice(21);
  const PIECES = [
    ..."https:// https: // www. bank.example evil.example bank .example https://bank.example/".split(
      " ",
    ),
    ..."[https://bank.example [https://bank.example/ [https://evil.example/ [www.bank.example".split(
      " ",
    ),
    ..."](https://bank.example/a) ](https://bank.example) ](https://evil.example) ](/b)".split(" "),
    ..."[ [ [ ** ** ** ` ( ) / : ? @ . , a".split(" "),
    ...[" ", " ", "\u200b", "\0", "\ufe0f", "\u200f", "\u202b"],
  ];
  const lies: string[] = [];
  let count = 0;
  for (let round = 0; round < 20_000; round++) {
    const typed = Array.from({ length: 3 + dice.below(12) }, () => dice.pick(PIECES)).join("");
    let line = "";
    const links = own(typed).stretches.flatMap(({ says, to }) => {
      const from = line.length;
      line += says.replaceAll(/[\p{C}\p{DI}]/gu, "");
      return typeof to === "string" ? { from, end: line.length, to, isAlone: to === says } : [];
    });
    for (const { 0: start, 1: host, 2: more = "", index } of line.matchAll(READ)) {
      for (const { from, end, to, isAlone } of links) {
        // An address alone says that itself. So only what hangs on its host could be a lie.
        const isIn = from < index + start.length + more.length && end > Math.max(from, index);
        if (isAlone ? from === index : isIn) {
          count += isAlone ? 0 : 1;
          lies.push(...(placeOf(to) === host ? [] : [typed]));
        }
      }
    }
  }
  expect(lies.slice(0, 5)).toEqual([]);
  expect(count).toBeGreaterThan(300);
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
    // Each address goes on to the end of the line. That only takes long with more of them.
    letters: `${many("[www.x](mailto:a", 400_000)}${many(")", 25_000)}`,
    calls: `${many("[www.x](tel:a", 400_000)}${many(")", 31_000)}`,
    // Without the last link, the one before it says another address, and so on.
    "one after the other": `${many("[.b https://a](https://a.b)", 400_000)}[.b](/x)`,
    addresses: `[a](/b)${many("www.a,https://b,", 400_000)}`,
    "bad addresses": `[a](/b)${many("www.:a,http:..b,", 400_000)}`,
    accents: `[a](/b)${many(":\u0338/")}${many("\u0338/")}`,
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
