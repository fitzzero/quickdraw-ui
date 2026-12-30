// What a dressed box says in CSS. That it looks like what the engine draws is for browser/garden.spec.ts.
import { expect, it } from "vitest";
import { button, column, drawing, field, picture, row, screen, text, toggle } from "#draw/index";
import { prepare } from "#engine/page";
import { asLook, dress } from "#flesh/dress";
import { bones } from "#skin/bones";
import type { WholeLook } from "#skin/skin";
import { colors } from "#twin/colors";
import { ITSELF } from "#twin/off";
import { SHOWS } from "#twin/shown";

const Page = drawing({
  Home: screen({
    Face: picture.wide(40).high(40),
    Way: picture.wide(40).high(40).to("Home"),
    Save: button("Save"),
    Card: row.many({ Name: text }),
    List: column.scrolls({ Hint: text("Hi") }),
    Name: field("Name"),
    Mute: toggle("Mute"),
  }),
});
const { paper, words } = asLook(bones);
const BARE = { name: "x", words, paper: { ...paper, shadow: 0xff, depths: [] }, kinds: {} };
function rulesOf(name: string, look: Partial<WholeLook>): readonly string[] {
  const skin = dress(Page, { ...BARE, behind: { fill: 0x111111ff }, ...look });
  const page = prepare(Page, "Home", skin);
  const cells = [...page.cells, ...page.cells.flatMap(({ rows }) => rows?.cells ?? [])];
  const cell = cells.find(({ box, rows }) => box.name === name && !rows);
  const all = colors(page).replaceAll("}", "}\n").split("\n");
  return all.filter((rule) => new RegExp(`\\.b${cell?.id}\\b`).test(rule));
}
const saysOf = (rules: readonly string[], when = ""): string | undefined =>
  rules.find((one) =>
    one
      .replace(/^.*?\{(?=\.)/, "")
      .replace(/^\.b\d+/, "")
      .startsWith(`${when}{`),
  );

it("lays light over the shadow, and draws a flat edge inside of the box", () => {
  const [rule] = rulesOf("Save", {
    kinds: {
      button: {
        ...{ line: 1, fill: 0x222222ff, edge: 0x333333ff },
        ...{ shadow: { far: 2, soft: 8, strong: 1 }, glow: { far: 1, soft: 20, strong: 1 } },
      },
    },
  });
  const [light, dark] = ["0 0 20px 1px #333333ff", "0 2px 8px #000000ff"];
  expect(rule).toContain(`box-shadow:inset 0 0 0 1px #333333ff,${light},${dark};`);
  expect(rule).toContain("background-color:#222222ff;background-image:none;");
});

it("makes a run of three colors that can glide, and a picture of an edge that runs", () => {
  const edge = { from: 0xff0000ff, to: 0x0000ffff, goes: "up right" } as const;
  const fill = { from: 0x000000ff, to: 0xffffffff } as const;
  const [rule = ""] = rulesOf("Save", { kinds: { button: { fill, edge, line: 1.5, round: 9 } } });
  expect(rule).toContain("--qd-from:#000000ff;--qd-via:#808080ff;--qd-to:#ffffffff;");
  expect(rule).toContain("linear-gradient(to bottom,var(--qd-from),var(--qd-via),var(--qd-to))");
  // Twice as thick as the edge: the round corners cut off its outer half.
  const drawn = decodeURIComponent(/svg\+xml,(.*?)"/.exec(rule)?.[1] ?? "");
  expect(drawn).toContain(
    "<rect width='100%' height='100%' rx='9' fill='none' stroke='url(#a)' stroke-width='3'/>",
  );
  expect(drawn).toContain("<linearGradient id='a' y1='1'><stop stop-color='#ff0000ff'/>");
});

it("says each state after those that count less, and only a mouse can be on something", () => {
  const save = {
    ...{ fill: 0x10ff, hover: { fill: 0x20ff, ms: 90 }, press: { fill: 0x30ff } },
    ...{ on: { fill: 0x40ff }, off: { fill: 0x50ff } },
  };
  const rules = rulesOf("Save", { kinds: { button: save } });
  const order = rules.map((rule) => /background-color:#0000(..)ff/.exec(rule)?.[1]);
  expect(order).toEqual(["10", "20", "30", "30", "40", "50"]);
  expect(rules.map((rule) => rule.startsWith("@media(hover:hover)"))).toEqual([
    ...[false, true, false],
    ...[true, false, false],
  ]);
  expect(rules[0]).toContain("transition-duration:90ms");
  expect(rules[2]).toContain("transition-duration:70ms");
});

it("only lets something happen where somebody can do something", () => {
  const look = { many: { hover: { fill: 0x20ff }, press: { fill: 0x30ff } } };
  const rules = rulesOf("Card", look);
  // Whether a row can be pressed is up to code.
  expect(saysOf(rules, ":where([data-press]:hover)")).toContain("#000020ff");
  expect(saysOf(rules, `:where([data-press]:active${ITSELF})`)).toContain("#000030ff");
  expect(rulesOf("Hint", { kinds: { text: { hover: { fill: 0x20ff } } } })).toHaveLength(1);
});

it("draws the edge of what scrolls over its rows", () => {
  const rules = rulesOf("List", { kinds: { column: { line: 1, edge: 0x333333ff, fill: 0x10ff } } });
  expect(saysOf(rules)).toContain("box-shadow:none");
  expect(saysOf(rules, "::after")).toContain("box-shadow:inset 0 0 0 1px #333333ff");
});

it("draws the edge of a picture over it, in each state, and only where somebody can press it", () => {
  const look = {
    ...{ line: 2, edge: 0x333333ff, fill: 0x10ff },
    hover: { edge: { from: 0xff0000ff, to: 0x0000ffff } },
    press: { edge: 0 },
  } as const;
  const [face, way] = ["Face", "Way"].map((name) => rulesOf(name, { kinds: { picture: look } }));
  expect(face).toHaveLength(2);
  expect(saysOf(face ?? [])).toContain("box-shadow:none");
  expect(saysOf(face ?? [], "::after")).toBe(
    `${/^\.b\d+/.exec(face?.[0] ?? "")?.[0]}::after{box-shadow:inset 0 0 0 2px #333333ff}`,
  );
  expect(saysOf(way ?? [], "::after")).toContain("transition:inherit");
  expect(saysOf(way ?? [], ":where([data-press]:hover)::after")).toMatch(
    /\{background:url\(.*\);box-shadow:none\}$/,
  );
  expect(saysOf(way ?? [], `:where([data-press]:active${ITSELF})::after`)).toMatch(
    /\{background:none;box-shadow:none\}$/,
  );
  // When its picture comes, its fill goes at once, and doesn't fade.
  expect(saysOf(way ?? [], SHOWS)).toContain("transition-property:box-shadow");
});

it("has a color of its own for the hint of a field that nobody can use", () => {
  const rules = rulesOf("Name", { kinds: { field: { off: { ink: 0x777777ff } } } });
  expect(rules.at(-1)).toContain("::placeholder{color:#777777ff}");
  // Code can turn it off without taking the focus away, and then it says so in another way.
  expect(saysOf(rules, ":where(:is(:disabled,[aria-disabled=true]))")).toContain("color:#777777ff");
  // In the color of all other words, it would look like something that somebody has written there.
  const none = rulesOf("Name", { kinds: { field: { off: { fill: 0x777777ff } } } });
  expect(none.join("")).not.toContain("::placeholder");
});

it("puts dots on what the page lies on", () => {
  const behind = {
    fill: { from: 0x111111ff, to: 0x333333ff },
    dots: { every: 28, size: 1.5, ink: 0x444444ff },
  };
  const skin = dress(Page, { ...BARE, behind });
  const all = colors(prepare(Page, "Home", skin));
  expect(all).toContain(
    "background:radial-gradient(circle,#444444ff 1px,transparent 2px) 0 0/28px 28px,linear-gradient(to bottom,#111111ff,#222222ff,#333333ff) #222222ff",
  );
});

it("says about a switch what its track, its knob and its words look like, in each state", () => {
  const rules = rulesOf("Mute", {
    kinds: {
      toggle: {
        ...{ line: 1, fill: 0x111111ff, edge: 0x222222ff },
        press: { fill: 0x333333ff },
        on: { fill: 0x444444ff, edge: 0x555555ff, ink: 0x666666ff },
        off: { edge: 0x777777ff },
      },
    },
  });
  const all = (when = ""): readonly (string | undefined)[] =>
    ["", "::before", "::after"].map((part) => saysOf(rules, `${when}${part}`));
  const [own, track, knob] = all();
  expect(own).toMatch(/transition:.*transition-duration:140ms/);
  expect(track).toContain("background-color:#111111");
  expect(knob).toContain("background:#222222");
  // Holding it down is one thing, and being on another one.
  const [quick, held, heldKnob] = all(":where(:active)");
  expect(quick).toContain("transition-duration:70ms");
  expect(held).toContain("background-color:#333333");
  expect(heldKnob).toContain("background:#222222");
  const [inked, on, onKnob] = all(":where([aria-current],[aria-pressed=true],[aria-checked=true])");
  expect(inked).toContain("color:#666666");
  expect(on).toMatch(/background-color:#444444.*#555555/);
  expect(onKnob).toContain("background:#555555");
  expect(all(":where(:disabled)")[2]).toContain("background:#777777");
  expect(rules.join("")).toMatch(/::before,\.b\d+::after\{transition:inherit\}/);
});

it("draws the two lights far behind a page over its ground, and below its dots", () => {
  const behind = {
    fill: 0x11111aff,
    dots: { every: 32, size: 1, ink: 0xffffffff },
    far: { from: 0x5f8df540, to: 0xb04cc820 },
  };
  const page = prepare(Page, "Home", dress(Page, { ...BARE, behind }));
  const [, all = ""] = /background:(radial-gradient[^}]*)\}/.exec(colors(page)) ?? [];
  const [dots = "", right = "", left = ""] = all.split(/,(?=radial-gradient)/);
  expect(dots).toContain("0 0/32px 32px");
  // As strong as they are in their middle, and with nothing left where they end.
  expect(left).toMatch(
    /^radial-gradient\(circle farthest-corner at 36% 44%,#5f8df540 0%,.*#5f8df500 72%\)/,
  );
  expect(right).toMatch(
    /^radial-gradient\(circle farthest-corner at 64% 50%,#b04cc820 0%,.*#b04cc800 72%\)/,
  );
  expect(all).toMatch(/72%\) #11111aff\b/);
  expect(
    colors(prepare(Page, "Home", dress(Page, { ...BARE, behind: { fill: 0xff } }))),
  ).not.toContain("farthest");
});
