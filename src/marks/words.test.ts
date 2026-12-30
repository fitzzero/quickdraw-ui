import { expect, it } from "vitest";
import { Dice } from "#board/robot";
import { bold, code, words } from "#draw/index";
import type { OwnWords, Words } from "#engine/marks";
import { cut } from "#marks/fixture";

const rawOf = (one: Words): string => (one as OwnWords).html;
const htmlOf = (one: Words): string => rawOf(one).replaceAll(' translate="no"', "");
const saysOf = (one: Words): string => (one as OwnWords).says;

it("writes each kind of words with a tag of its own, and the others as they are", () => {
  const all = words("Run ", code("bun dev"), " first. ", bold("Today."));
  expect(htmlOf(all)).toBe("Run <code>bun dev</code> first. <b>Today.</b>");
  expect(saysOf(all)).toBe("Run bun dev first. Today.");
  // A browser's translator leaves that alone.
  expect(rawOf(code("4faeec6"))).toBe('<code translate="no">4faeec6</code>');
});

it("is the same for the same words, whichever way somebody puts them together", () => {
  const all = [
    bold(words("All of it, and ", code("this"), " too")),
    words(bold("All of it, "), bold(words("and ", code("th"), code("is"))), "", bold(" too")),
    bold(bold(words(words("All of it, and "), code("this"), words(" too"), bold("")))),
  ];
  const html = "<b>All of it, and </b><b><code>this</code></b><b> too</b>";
  expect(all.map(htmlOf)).toEqual([html, html, html]);
  // The order of the tags is always the same as well.
  expect(htmlOf(words(bold(code("x"))))).toBe("<b><code>x</code></b>");
});

it("takes what somebody has typed as words, and never as HTML", () => {
  const typed = `<img src=x onerror="alert(1)"> & </b>`;
  const html = `&lt;img src=x onerror=&quot;alert(1)&quot;&gt; &amp; &lt;/b&gt;`;
  expect(htmlOf(words(typed, bold(typed), code(typed)))).toBe(
    `${html}<b>${html}</b><code>${html}</code>`,
  );
  expect(saysOf(words(typed, bold(typed)))).toBe(typed + typed);
});

it("knows one end of a line, as a browser does, also where two pieces meet", () => {
  const all = words("One\r\ntwo\rthree", bold("\0four\r\n"), "five");
  expect(saysOf(all)).toBe("One\ntwo\nthreefour\nfive");
  expect(htmlOf(all)).toBe("One\ntwo\nthree<b>four\n</b>five");
});

it("ends a line beside a bit of code and never in it, or one would see an empty patch there", () => {
  expect(htmlOf(code("bun dev\n\nbun test"))).toBe("<code>bun dev</code>\n\n<code>bun test</code>");
  expect(htmlOf(words("Run", code("\r\nbun dev\n"), "first."))).toBe(
    "Run\n<code>bun dev</code>\nfirst.",
  );
  // Bold words have no patch, so there it's no matter.
  expect(htmlOf(bold(words("One\n", code("two\nthree"))))).toBe(
    "<b>One\n</b><b><code>two</code></b><b>\n</b><b><code>three</code></b>",
  );
});

it("shows what a server sends in the place of words, because no compiler looks at that", () => {
  const wrong = [7, null, undefined] as unknown as readonly string[];
  expect(saysOf(words("Plan ", ...wrong, "."))).toBe("Plan 7.");
  expect(htmlOf(bold(wrong[0] as string))).toBe("<b>7</b>");
  expect(htmlOf(code(wrong[1] as string))).toBe("");
  expect([saysOf(words()), htmlOf(words())]).toEqual(["", ""]);
});

it("says all that somebody has put in, however it's cut", () => {
  const dice = new Dice(7);
  const SAYS = "Whoever reads this reads all of it, <b>& none of it</b> twice.";
  for (let round = 0; round < 300; round++) {
    const one = cut(SAYS, () => dice.next()) as OwnWords;
    expect(one.says).toBe(SAYS);
    expect(one.stretches.map(({ says }) => says).join("")).toBe(SAYS);
    // Two that stand side by side are never the same, or there would be one too many.
    const isTwice = one.stretches.some(({ isBold, isCode, to }, k) => {
      const next = one.stretches[k + 1];
      return next && isBold === next.isBold && isCode === next.isCode && to === next.to;
    });
    expect(isTwice).toBe(false);
    expect(one.stretches.some(({ says }) => says === "")).toBe(false);
  }
});
