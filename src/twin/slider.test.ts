// A slider as HTML and CSS: the browser's own element, and what one sees of it on top. All of that can come from a server, so none of it is
// ever more than a number.
import { describe, expect, it } from "vitest";
import { drawing, each, field, fill, type Filled, row, screen, slider, text } from "#draw/index";
import { prepare } from "#engine/page";
import { bones } from "#skin/bones";
import { withoutNames } from "#skin/skin";
import { colors } from "#twin/colors";
import { contrast } from "#twin/contrast";
import { sizes } from "#twin/css";
import { write } from "#twin/write";

const skin = withoutNames(bones);
const go = (): void => undefined;
const Sound = drawing({
  Sound: screen({
    "Loud label": text("Loudness").for("Loud"),
    Loud: slider,
    "Loud mistake": text("Too loud").for("Loud").onlyIn("wrong"),
    Bass: slider,
    Dead: slider.disabled,
  }),
});
/** Both elements of all sliders on a page, as a build writes them. */
const slidersIn = (page: Filled): readonly string[] =>
  [
    ...write(page, skin).body.matchAll(
      /<div class="b\d+">(<input[^>]*type="range".*?<\/i>)<\/div>/g,
    ),
  ].map(([, all = ""]) => all);
/** The first one of the page. `sent` is what code gives to it, and no compiler looks at that. */
const slid = (sent: object): string =>
  slidersIn(
    fill(Sound, "Sound", {
      Loud: { value: 30, onChoose: go, ...sent },
      Bass: { value: null, onChoose: go },
    } as never),
  )[0] ?? "";
const LINE = '<i class="t" aria-hidden="true"';

describe("a slider", () => {
  it("is the browser's own element, and says in numbers where its knob is", () => {
    const [loud, bass, dead] = slidersIn(
      fill(Sound, "Sound", {
        Loud: { value: 30, least: 10, most: 60, step: 5, onChoose: go },
        Bass: { value: null, onChoose: go },
      }),
    );
    // Its label is another element, and says its name.
    expect(loud).toBe(
      `<input class="in" type="range" autocomplete="off" min="10" max="60" step="5" id="qd-2" value="30">${LINE} style="--at:0.4"></i>`,
    );
    // Without a number, nobody hears the one in the middle, and nobody sees a knob.
    expect(bass).toBe(
      `<input class="in" type="range" autocomplete="off" min="0" max="100" step="1" aria-valuetext=" " aria-label="Bass">${LINE}></i>`,
    );
    expect(dead).toMatch(/^<input [^>]* disabled aria-label="Dead">/);
  });

  it("is off as long as code can't hear of it, and says what is wrong with it as a field does", () => {
    expect(slid({ onChoose: null })).toMatch(/^<input [^>]* disabled id="qd-2" value="30">/);
    expect(slid({})).not.toContain("disabled");
    expect(slid({ wrong: "Too loud" })).toMatch(
      /^<input [^>]* aria-invalid="true" id="qd-2" aria-describedby="qd-3" value="30">/,
    );
    expect(slid({ wrong: "" })).not.toContain("aria-invalid");
  });

  it("can be called another thing in each row", () => {
    const Rooms = drawing({ Rooms: screen({ Room: row.many({ Name: text, Warmth: slider }) }) });
    const Room = each(["Attic", "Cellar"], (name) => ({
      Name: name,
      Warmth: { value: 20, says: `Warmth of ${name}`, onChoose: go },
    }));
    const all = slidersIn(fill(Rooms, "Rooms", { Room }));
    expect(all.map((one) => /aria-label="([^"]*)"/.exec(one)?.[1])).toEqual([
      "Warmth of Attic",
      "Warmth of Cellar",
    ]);
  });

  it("takes nothing but numbers from a server", () => {
    const evil = '"><img src=x onerror="alert(1)">';
    const sent = { value: evil, least: evil, most: [evil], step: { toString: () => evil } };
    expect(slid(sent)).toBe(
      `<input class="in" type="range" autocomplete="off" min="0" max="100" step="1" aria-valuetext=" " id="qd-2">${LINE}></i>`,
    );
  });
});

describe("its style sheet", () => {
  const pageOf = (boxes: object, own = skin): ReturnType<typeof prepare> =>
    prepare(drawing({ Home: screen(boxes as { Loud: typeof slider }) }), "Home", own);
  const [one, none] = [pageOf({ Loud: slider }), pageOf({ Loud: field("Loud") })];

  it("is only there on a page that has one", () => {
    expect(sizes(one)).toContain(".qd input[type=range]{");
    expect(contrast(one)).toContain(".qd .t{");
    for (const sheet of [sizes(none), colors(none), contrast(none)]) {
      expect(sheet).not.toMatch(/range|\.t[{[:]/);
    }
  });

  it("lets a finger scroll the page, and shows nothing of the browser's own", () => {
    const rules = sizes(one);
    expect(rules).toMatch(/\.qd input\[type=range\]\{[^}]*touch-action:pan-y/);
    // A rule with a name in it that a browser doesn't know counts for nothing there. So each of them stands alone.
    for (const name of ["-webkit-slider-thumb", "-moz-range-thumb"]) {
      expect(rules).toContain(`.qd input[type=range]::${name}{appearance:none;border:0;`);
    }
    // Firefox would make it higher with its letters. And only what has a place of its own would come before its neighbors.
    expect(rules).toMatch(/\.qd input\[type=range\]\{font-size:0;/);
    expect(rules).not.toMatch(/\.t[^{]*\{[^}]*position/);
    // On paper, a browser leaves out all fills, and then nobody would know which number it is.
    expect(rules).toMatch(/\.qd \.t\{[^}]*print-color-adjust:exact/);
  });

  it("shows a knob only where there is a number, and has a color for each of its states", () => {
    expect(sizes(one)).toMatch(/\.qd \.t\[style\]::after\{/);
    expect(sizes(one)).not.toMatch(/\.t::after\{/);
    const sheet = colors(one);
    for (const state of ["", ":has(>[aria-invalid=true])", ":has(>:disabled)"]) {
      expect(sheet).toMatch(new RegExp(`${`.b1${state}>.t`.replaceAll(/[.[()]/g, "\\$&")}\\{`));
    }
    // While a hand holds it down, it only looks different where the skin says so.
    expect(sheet).not.toContain(":active");
    const on = { fill: 0x1d4ed8ff, edge: 0x000000ff, ink: 0 };
    const own = { ...skin.kinds.toggle, pressed: 0x112233ff, on };
    const held = pageOf({ Loud: slider }, { ...skin, kinds: { ...skin.kinds, slider: own } });
    expect(colors(held)).toContain(".b1:active>.t{background:#112233ff}");
  });

  it("leaves the room at both ends of its line to the element, so one can press there as well", () => {
    const roomy = {
      ...skin,
      kinds: { ...skin.kinds, slider: { ...skin.kinds.toggle, pad: [0, 14] as const } },
    };
    expect(sizes(pageOf({ Loud: slider }, roomy))).toContain(
      ".b1>.t{min-width:calc(100% - 28px);margin:0 14px 0 calc(14px - 100%)}",
    );
  });
});
