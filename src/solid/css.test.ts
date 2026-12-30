// What a browser knows of the sides of things: of those that it draws itself, and of those that the engine has drawn.
import { expect, it } from "vitest";
import {
  button,
  column,
  drawing,
  field,
  link,
  picture,
  row,
  screen,
  text,
  toggle,
} from "#draw/index";
import { prepare } from "#engine/page";
import { asLook, dress as dressFlat } from "#flesh/dress";
import { bones } from "#skin/bones";
import type { Skin, WholeLook } from "#skin/skin";
import { dress } from "#solid/dress";
import { colors, hands } from "#twin/colors";
import { sizes } from "#twin/css";
import { ITSELF } from "#twin/off";

const Page = drawing({
  Home: screen({
    Save: button("Save"),
    Trips: link("Trips"),
    Loud: toggle("Loud"),
    Find: field("Find"),
    Face: picture.wide(40).high(40).to("Home"),
    Card: column({ Name: text("Ada") }),
    Shelf: row.to("Home").scrolls({ Book: text("A book") }),
    List: column.scrolls({ Chat: row.many({ About: text }) }),
  }),
});
const { paper, words } = asLook(bones);
const THICK = { thick: 5, hover: { rises: 4, leans: 3 } } as const;
const LOOK = {
  ...{ name: "x", words, paper: { ...paper, ring: 0x112233ff, depths: [0] } },
  behind: { fill: 0xff },
  kinds: {
    ...{ button: THICK, link: { hover: { rises: 2 } }, toggle: THICK, field: THICK },
    picture: THICK,
  },
  many: { thick: 6 },
  boxes: { Card: THICK, List: THICK, Shelf: THICK },
} as const satisfies WholeLook;
const pageOf = (skin: Skin): ReturnType<typeof prepare> => prepare(Page, "Home", skin);
const page = pageOf(dress(Page, LOOK));
/** A row has the name of its list, and comes after that. */
const idOf = (name: string): number =>
  [...page.cells, ...page.cells.flatMap(({ rows }) => rows?.cells ?? [])]
    .filter(({ box }) => box.name === name)
    .at(-1)?.id ?? -1;
/** All rules about the side of this box. They only hold while there's a picture below the page. */
const sidesOf = (sheet: string, name: string): readonly string[] => {
  const isIts = new RegExp(`canvas.* \\.b${idOf(name)}\\b`);
  return sheet.split("}").filter((rule) => isIts.test(rule));
};

it("makes the side a part of whatever can be pressed, and lets the ring go around both", () => {
  const always = hands(page);
  const save = sidesOf(always, "Save").join("\n");
  expect(save).toContain(`.qd>canvas:not([hidden])~.b0 .b${idOf("Save")}{contain:layout`);
  expect(save).toMatch(/::after\{content:"";[^}]*inset:0 0 -5px/);
  // The place that it has at rest belongs to it as well, wherever it is. That counts from the middle of its face.
  expect(save).toMatch(/::before\{content:"";[^}]*inset:0 0 -5px;[^}]*transform:var\(--qd-back\)/);
  expect(save).toContain("transform-origin:50% calc(50% - 2.5px)");
  // One without a side keeps its own ring.
  const trips = sidesOf(always, "Trips");
  expect(trips).toHaveLength(2);
  expect(trips[1]).toContain("inset:0 0 0px");
  // A row only is a thing when code lets somebody press it. And this one never comes.
  const chat = sidesOf(always, "Chat");
  expect(chat).toHaveLength(2);
  expect(chat.every((rule) => rule.includes("[data-press]"))).toBe(true);
  const { id: list } = page.cells.find(({ rows }) => rows !== undefined) ?? {};
  expect(always).not.toContain(` .b${list}[`);
});

/** The two rules of a ring: its own one goes, and another one goes around the side as well. */
const ringOf = (one: string, press = ""): readonly string[] => [
  `\n${one}${press}:focus-visible{contain:layout;outline-color:transparent}`,
  `${one}:where(${press}:focus-visible)::after{content:"";position:absolute;z-index:-1;align-self:auto;border-radius:inherit;inset:0 0 -5px;pointer-events:inherit;outline:inherit;outline-color:#112233ff;outline-offset:inherit}`,
];

it("lets the ring around the focus go around the side as well, whoever draws that", () => {
  const rules = `\n${hands(page).replaceAll("}", "}\n")}`;
  for (const rule of ringOf(`.b${idOf("Save")}`)) {
    expect(rules).toContain(rule);
  }
  // Those need the same room for their edge while the browser draws. Then they keep the ring around their face.
  for (const name of ["Face", "Shelf"]) {
    for (const rule of ringOf(`.qd>canvas:not([hidden])~.b0 .b${idOf(name)}`, "[data-press]")) {
      expect(rules, name).toContain(rule);
    }
  }
  // In somebody's own colors, one sees a ring without a color, too.
  expect(colors(page)).toContain(
    "@media(forced-colors:active){.qd ::after{outline:none!important}}",
  );
});

it("takes the place of what a picture or a box that scrolls has there, because one doesn't see that now", () => {
  for (const name of ["Face", "Shelf"]) {
    const its = sidesOf(hands(page), name).join("\n");
    expect(its, name).toMatch(/\[data-press\]::after\{content:"";[^}]*pointer-events:inherit/);
    expect(its, name).toMatch(/\[data-press\]::before\{content:"";[^}]*align-self:auto/);
  }
});

it("says nothing about what can't be pressed as a whole", () => {
  for (const name of ["Loud", "Find", "Card", "List", "Home"]) {
    expect(sidesOf(hands(page), name), name).toEqual([]);
  }
});

/** What a rule says in the colors of a page. */
const saysOf = (skin: Skin, name: string, where = ""): string =>
  colors(pageOf(skin))
    .split("}")
    .find((one) => one.trim().startsWith(`.b${idOf(name)}${where}{`)) ?? "";

it("lets a browser draw the side itself, as hard shadows below the face", () => {
  const paint = { fill: 0x204060ff, edge: 0xffffff80, line: 1, round: 8 } as const;
  const own = (more: object): Skin =>
    dress(Page, {
      ...{ ...LOOK, paper: { ...LOOK.paper, shadow: 0x000000ff } },
      ...{ kinds: { button: { ...paint, ...more } }, boxes: {} },
    } as WholeLook);
  const thick = own({ thick: 6, press: { rises: -4 } });
  /** The bands of a side. They lie behind the edge, which is a shadow inside. */
  const shadows = (rule: string): readonly string[] =>
    /box-shadow:inset [^;]*,var\(--qd-side\).*--qd-side:([^;]*)/.exec(rule)?.[1]?.split(",") ?? [];
  // The half next to the face, the darker one, and the thin line at its end.
  const [near = "", far = "", end = "", ...others] = shadows(saysOf(thick, "Save"));
  expect([near, far, end].map((one) => one.split(" 0 ")[0])).toEqual([
    "0 2px",
    "0 calc(6px - var(--qd-light))",
    "0 6px",
  ]);
  const lightOf = (shadow: string): number => Number.parseInt(shadow.split("#")[1] ?? "", 16) >>> 8;
  expect(lightOf(near)).toBeGreaterThan(lightOf(far));
  expect(lightOf(end)).toBeGreaterThan(lightOf(near));
  expect(others).toEqual([]);
  // A press lets it go in, and nothing else moves it.
  const pressed = saysOf(thick, "Save", ":where(:active)");
  expect(pressed).toContain("transform:translateY(4px)");
  expect(shadows(pressed).map((one) => one.split(" 0 ")[0])).toEqual([
    "0",
    "0 calc(2px - var(--qd-light))",
    "0 2px",
  ]);
  // What it leaves above by that still belongs to it, but only then.
  expect(saysOf(thick, "Save", ":where(:active)::after")).toContain("inset:-4px 0 -2px");
  expect(saysOf(thick, "Save", "::after")).toBe("");
  // One that somebody has chosen stays in, unless the look says something else about that.
  const chosen = ":where([aria-current],[aria-pressed=true],[aria-checked=true])";
  expect(saysOf(thick, "Save", chosen)).toContain("transform:translateY(4px)");
  const other = own({ thick: 6, press: { rises: -4 }, on: { fill: 0xffffffff } });
  expect(saysOf(other, "Save", chosen)).toContain("transform:none");
  // It glides there as its side does. And with less motion, both are there at once.
  expect(saysOf(thick, "Save")).toMatch(/transition:[^;]*box-shadow 1ms[^;]*transform 1ms/);
  expect(saysOf(thick, "Save")).not.toContain("transform:");
  expect(colors(pageOf(thick))).toMatch(/reduced-motion:reduce\)\{[^}]*property:(?!.*shadow)/);
  // Its light and its shadow go around all of it, as well as a browser can.
  const [glow, shadow] = [
    { soft: 14, strong: 0.5 },
    { far: 4, soft: 10, strong: 0.5 },
  ];
  expect(saysOf(own({ thick: 6, glow, shadow }), "Save")).toMatch(
    /,0 3px 14px 1.5px #\w+,0 7px 10px 1.5px #/,
  );
  expect(saysOf(own({ glow, shadow }), "Save")).toMatch(/,0 0 14px 0 #\w+,0 4px 10px #/);
  // Where one sees through it, there's only one band, or they would add up.
  const clear = shadows(saysOf(own({ thick: 6, fill: 0x20406080 }), "Save"));
  expect(clear.map((one) => one.slice(0, 7))).toEqual(["0 6px 0"]);
  expect(saysOf(own({}), "Save")).toMatch(/box-shadow:inset [^;,]*;/);
});

it("lets what nobody can use lie lower, and glide up from there", () => {
  const own = { fill: 0x204060ff, thick: 6, off: { fill: 0x102030ff, rises: -4 } } as const;
  const skinWith = (look: object): Skin =>
    dress(Page, {
      ...LOOK,
      kinds: { button: look, picture: own, toggle: own },
      boxes: {},
    } as WholeLook);
  const skin = skinWith(own);
  const [OFF, ON] = [":where(:disabled)", ":where([aria-current],[aria-pressed=true]"];
  const off = saysOf(skin, "Save", OFF);
  expect(off).toContain("transform:translateY(4px)");
  expect(off).toMatch(/--qd-side:[^;}]*0 2px 0 #/);
  // Nothing is said about the mouse or a press, and it glides all the same. In the light of day, it's where it always was.
  expect(saysOf(skin, "Save")).toMatch(/transition:[^;]*transform 1ms.*duration:140ms/);
  expect(saysOf(skin, "Save")).not.toContain("transform:");
  expect(colors(pageOf(skin))).toMatch(
    new RegExp(`\\.b${idOf("Save")}${ON.replaceAll(/[[\]()]/g, "\\$&")}[^}]*transform:none`),
  );
  expect(sidesOf(hands(pageOf(skin)), "Save").join("\n")).toContain("transform:translate(0)");
  // It never stands out further than one that can be used. And one that says nothing about it stays where it is.
  expect(saysOf(skinWith({ ...own, off: { rises: 4 } }), "Save", OFF)).not.toContain("transform");
  expect(saysOf(skinWith({ ...own, off: {} }), "Save", OFF)).not.toContain("transform");
  // The knob of a switch lies in its track then, and no deeper than that.
  expect(saysOf(skin, "Loud", `${OFF}::after`)).toMatch(/translate:none;transform:none/);
  // On paper, it stands beside the others as if somebody could use it.
  expect(colors(pageOf(skin))).toMatch(
    /@media print\{.*:is\(button,[^{]*\{transform:none!important/,
  );
});

it("leaves a picture and a box that scrolls where they are when somebody presses them", () => {
  const own = { fill: 0x204060ff, thick: 4, press: { rises: -3 } } as const;
  const skin = dress(Page, { ...LOOK, kinds: { picture: own }, boxes: { Shelf: own } });
  for (const name of ["Face", "Shelf"]) {
    const held = `:where([data-press]:active${ITSELF})`;
    const pressed = saysOf(skin, name, held);
    expect(pressed, name).toContain("background-color");
    expect(pressed, name).not.toContain("transform");
    expect(saysOf(skin, name, `${held}::after`), name).not.toContain("inset");
  }
});

it("draws the knob of a switch the same way, but for one that nobody can use", () => {
  const skin = dress(Page, {
    ...LOOK,
    kinds: { toggle: { ...THICK, edge: 0x808080ff, press: { rises: -2 }, on: { fill: 0xff } } },
  });
  const knob = (where = ""): string => saysOf(skin, "Loud", `${where}::after`);
  expect(knob()).toContain("translate:0 -1px");
  expect(knob()).toMatch(/--qd-side:[^;}]*0 5px 0 #/);
  // It goes in while somebody presses, and its side gets shorter by that. One that is on stands out again.
  expect(knob(":where(:active)")).toMatch(/--qd-side:[^;}]*0 3px 0 #.*transform:translateY\(2px\)/);
  const on = ":where([aria-current],[aria-pressed=true],[aria-checked=true])";
  expect(knob(on)).toMatch(/--qd-side:[^;}]*0 5px 0 #.*transform:none/);
  expect(knob(":where(:disabled)")).toMatch(/box-shadow:none;translate:none;transform:none/);
  // Its track lies flat.
  expect(saysOf(skin, "Loud", "::before")).not.toContain("--qd-side");
});

it("has nothing of its element in the sizes and colors of a page, and a flat look has none of it", () => {
  const flat = pageOf(dressFlat(Page, { ...LOOK, kinds: {}, many: {}, boxes: {} }));
  expect(sizes(page)).toBe(sizes(flat));
  expect(hands(flat)).not.toContain("canvas");
  expect(colors(page)).not.toContain("canvas");
});

it("lets a panel stand turned before any code comes, and no other box", () => {
  const boxes = { ...LOOK.boxes, Card: { ...THICK, turned: { left: 6 } } } as const;
  const turned = hands(pageOf(dress(Page, { ...LOOK, boxes })));
  const all = [...turned.matchAll(/\.qd:not\(\.flat\) (\.b\d+)\{transform:matrix3d\(/g)];
  expect(all.map(([, name]) => name)).toEqual([`.b${idOf("Card")}`]);
  expect(hands(page)).not.toContain("matrix3d");
  // How large everything is, and which color it has, knows nothing of that.
  const dressed = pageOf(dress(Page, { ...LOOK, boxes }));
  expect(`${sizes(dressed)}${colors(dressed)}`).not.toContain("matrix3d");
});
