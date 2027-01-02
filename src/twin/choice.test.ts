// A choice as HTML and CSS: the browser's own element, with what there is to choose from. All of that can come from a server, so none of
// it is ever more than text.
import { describe, expect, it } from "vitest";
import {
  bold,
  choice,
  column,
  drawing,
  each,
  field,
  fill,
  type Filled,
  row,
  screen,
  text,
  tick,
} from "#draw/index";
import { newPart, take } from "#engine/given";
import { openChoiceSample } from "#engine/options";
import { prepare } from "#engine/page";
import { bones } from "#skin/bones";
import { inDark, withoutNames } from "#skin/skin";
import { contrast } from "#twin/contrast";
import { colors, hands } from "#twin/colors";
import { sizes } from "#twin/css";
import { Trial } from "#twin/trial";
import { pageHtml } from "#twin/html";
import { write } from "#twin/write";

const skin = withoutNames(bones);
const go = (): void => undefined;
const SIZES = [{ id: "s", says: "Small" }, { id: "m", says: "Medium" }, 46] as const;
const Order = drawing({
  Order: screen({
    "Size label": text("Shirt size").for("Size"),
    Size: choice("Choose a size"),
    "Size mistake": text("None of these is left").for("Size").onlyIn("wrong"),
    Role: choice("Role"),
    Dead: choice("Never").disabled,
  }),
});
/** All choices of the page, as a build writes them. `sent` is what code gives to the first one, and no compiler looks at that. */
function choicesIn(sent: object, more: object = {}): readonly string[] {
  const Size = { value: null, options: SIZES, onChoose: go, ...sent };
  const given = { Size, Role: { value: 46, options: SIZES, onChoose: go }, ...more };
  const { body } = write(fill(Order, "Order", given as never), skin);
  return [...body.matchAll(/<div class="b\d+">(<select.*?<\/i>)<\/div>/g)].map(
    ([, all = ""]) => all,
  );
}
const SIGN = '</select><i class="e" aria-hidden="true">▾</i>';
const hint = (words: string, isShown = true): string =>
  `<option value="" disabled hidden${isShown ? " selected" : ""}>${words}</option>`;

describe("what somebody chooses", () => {
  it("is an entry of the browser's own list, known by its number, and the hint is one that nobody can take", () => {
    const [size, role, dead] = choicesIn({});
    expect(size).toBe(
      `<select class="in" autocomplete="off" id="qd-2">${hint("Choose a size")}<option value="1">Small</option><option value="2">Medium</option><option value="3">46</option>${SIGN}`,
    );
    // Without a label, its own words are its name. What is chosen is its value.
    expect(role).toBe(
      `<select class="in" autocomplete="off" aria-label="Role">${hint("Role", false)}<option value="1">Small</option><option value="2">Medium</option><option value="3" selected>46</option>${SIGN}`,
    );
    expect(dead).toBe(
      `<select class="in" autocomplete="off" disabled aria-label="Never">${hint("Never")}${SIGN}`,
    );
  });
  it.each([
    ["nobody can choose now", { value: "m", onChoose: null }, "Medium"],
    ["nobody knows yet what there is", { value: "m", options: undefined }, "Choose a size"],
    ["there is nothing", { options: [] }, "Choose a size"],
  ])("is off when %s", (_, sent, words) => {
    const [size = ""] = choicesIn(sent);
    expect(size).toContain(' disabled id="qd-2">');
    expect(/ selected>(.*?)</.exec(size)?.[1]).toBe(words);
  });
  it("says what is wrong with it, as a field does", () => {
    const [size] = choicesIn({ wrong: "Sold out" });
    expect(size).toMatch(/^<select [^>]* aria-invalid="true" id="qd-2" aria-describedby="qd-3">/);
    expect(choicesIn({ wrong: "" })[0]).not.toContain("aria-invalid");
  });
  it("is called as code says, and has the words that code gives where the drawing has none", () => {
    const Bare = drawing({ Home: screen({ Size: choice, Card: row.many({ Fit: choice }) }) });
    const given = { value: null, options: ["s"], onChoose: go };
    const page = fill(Bare, "Home", {
      Size: { ...given, says: "Which one?", called: "Shirt size" },
      Card: each([1], () => ({ Fit: { ...given, says: "" } })),
    });
    const { body } = write(page, skin);
    expect(body).toContain(` aria-label="Shirt size">${hint("Which one?")}`);
    // An empty box says nothing to anybody. So without words, it shows its name.
    expect(body).toContain(` aria-label="Fit">${hint("Fit")}`);
  });
});

describe("a long list", () => {
  /** The page as whoever runs it writes it, or as a build does. */
  function listIn(count: number, value: number | null, isBuild: boolean): string {
    const options = Array.from({ length: count }, (_, k) => ({ id: k, says: `Size ${k}` }));
    const Home = drawing({ Home: screen({ Size: choice("Choose a size") }) });
    const filled = fill(Home, "Home", { Size: { value, options, onChoose: go } });
    const page = prepare(Home, "Home", skin);
    const part = newPart(page);
    take(part, filled.values);
    const html = isBuild ? write(filled, skin).body : pageHtml(page, part, () => "");
    return /<select[^>]*>(.*?)<\/select>/.exec(html)?.[1] ?? "";
  }
  const wordsOf = (list: string): readonly string[] =>
    [...list.matchAll(/<option[^>]*>(.*?)<\/option>/g)].map(([, says = ""]) => says);

  it("only has what one sees of it at first, or a page with many of them would open slowly", () => {
    expect(wordsOf(listIn(12, 7, false))).toHaveLength(13);
    expect(listIn(13, 7, false)).toBe(
      `${hint("Choose a size", false)}<option value="1" selected>Size 7</option>`,
    );
    expect(listIn(300, null, false)).toBe(hint("Choose a size"));
    // One that code calls so isn't there.
    expect(listIn(300, 300, false)).toBe(hint("Choose a size"));
  });
  it("is whole when a build writes it, because until its code comes, nobody could bring the rest", () => {
    const words = wordsOf(listIn(300, 7, true));
    expect(words).toHaveLength(301);
    expect(words.at(-1)).toBe("Size 299");
  });
});

describe("what a server sends", () => {
  const IMG = '<img src=x onerror="alert(1)">';
  const CLEAN = "&lt;img src=x onerror=&quot;alert(1)&quot;&gt;";
  it("stays text in the words, the id and the value of an option, and in what is wrong", () => {
    const options = [{ id: IMG, says: IMG }, IMG, { id: "a", says: `</option></select>${IMG}` }];
    const { body } = write(
      fill(Order, "Order", {
        Size: { value: IMG, options, onChoose: go, wrong: IMG, says: IMG },
        Role: { value: null, options, onChoose: go, called: IMG },
      }),
      skin,
    );
    expect(body).not.toContain("<img");
    expect(body.match(/<\/?select/g)).toHaveLength(6);
    expect(body).toContain(`<option value="1" selected>${CLEAN}</option>`);
    expect(body).toContain(`<option value="2">${CLEAN}</option>`);
    expect(body).toContain(`<option value="3">&lt;/option&gt;&lt;/select&gt;${CLEAN}</option>`);
    expect(body).toContain(`>${CLEAN}</p>`);
  });
  it("is no option when it only looks like one", () => {
    const like = JSON.parse(JSON.stringify({ ...bold("Small"), html: IMG })) as object;
    const options = [
      ...[like, [IMG], { id: { id: IMG }, says: "x" }, null, true],
      // One that has an id is called by that, whatever else stands in the place of its words.
      ...[
        { id: "s", says: like },
        { id: "m", says: bold("Medium") },
      ],
    ];
    const [size = ""] = choicesIn({ options });
    const words = [...size.matchAll(/<option [^>]*>(.*?)<\/option>/g)].map(([, says]) => says);
    expect(words).toEqual(["Choose a size", "s", "m"]);
  });
});

describe("its style sheet", () => {
  const pageOf = (boxes: object): ReturnType<typeof prepare> =>
    prepare(drawing({ Home: screen(boxes as { Size: typeof choice }) }), "Home", skin);
  const [one, none] = [pageOf({ Size: choice("Size") }), pageOf({ Size: field("Size") })];

  it("is only there on a page that has one", () => {
    expect(sizes(one)).toContain(".qd .e{");
    expect(hands(one)).toContain(".qd option{");
    for (const sheet of [sizes(none), hands(none), colors(none)]) {
      expect(sheet).not.toMatch(/option|\.e\{/);
    }
  });
  it("gives the entries of an open list colors that always hold, or Chrome would show nothing there", () => {
    const drawn = drawing({ Home: screen({ Size: choice("Size") }) });
    // Nothing shines through them, because nobody knows what is behind that list.
    const colorsIn = (side: typeof skin): readonly (string | undefined)[] =>
      /\.qd option\{color:(#[0-9a-f]{6})ff;background:(#[0-9a-f]{6})ff\}/
        .exec(hands(prepare(drawn, "Home", side)))
        ?.slice(1) ?? [];
    const [day, night] = [colorsIn(skin), colorsIn(inDark(skin))];
    expect(new Set([...day, ...night]).size).toBe(4);
  });
  it("lays the sign on the end of its element, and gives nothing a place that its neighbors haven't", () => {
    const rules = sizes(one);
    expect(rules).toMatch(/\.b1>\.in\{[^}]*padding:0px 30px 0px 12px/);
    expect(rules).toMatch(/\.b1>\.e\{margin:0 12px 0 -24px;font:/);
    expect(rules).not.toMatch(/\.b1\{[^}]*position/);
    // Without this, a row that is only as wide as what is in it would get as wide as the longest option.
    expect(rules).toMatch(/\.b1>\.in\{[^}]*;width:1px;/);
    // Only the player gives it a style of its own. In a page that a build has written, the letters count from those of the browser.
    expect(rules).toContain(".b1>select[style]{font-size:calc(16px*var(--hint,1))}");
  });
  it("shows the hint in the color of all hints, and in another one when nobody can choose", () => {
    const sheet = colors(one);
    expect(sheet).toMatch(/\.qd select:has\(>\[value=""\]:checked\)\{color:/);
    expect(sheet).toMatch(
      /\.b1:has\(>:is\(:disabled,\[aria-disabled=true\]\)\) select:has\(>\[value=""\]:checked\)\{color:/,
    );
    expect(sheet).toMatch(/\.b1:has\(>\[aria-invalid=true\]\)\{/);
  });
  it("draws its edge once more for whoever has colors of their own, and tells the hint from what is chosen", () => {
    const sheet = contrast(one);
    expect(sheet).toMatch(/\.b1\{outline:1px solid CanvasText/);
    expect(sheet).toMatch(/\.b1:has\(>\[aria-invalid=true\]\):not\(:focus-visible\)/);
    expect(sheet).toContain('.qd select:has(>[value=""]:checked){color:GrayText!important}');
    // The edge and the sign are those of the box around it.
    expect(sheet).toMatch(
      /\.b1:has\(>:is\(:disabled,[^{]*\{color:GrayText!important;outline-color/,
    );
    expect(contrast(none)).not.toContain("select");
  });
});

it("grows with the letters that somebody has set, before any code comes", () => {
  const Page = drawing({ Home: screen({ Card: column({ Size: choice("Size").high(50) }) }) });
  const page: Filled = fill(Page, "Home", {
    Size: { value: null, options: ["s"], onChoose: go },
  });
  const { head } = write(page, skin);
  // Its words, and the sign beside them.
  expect(head).toMatch(/\.b2>\.in,\.b2>\.e\{font-size:1em;line-height:round\(/);
  expect(head).toMatch(/\.b2\{height:max\(50px,/);
});

it("writes native radio and checkbox groups for open choices and ticks, without <label for> on the group", () => {
  const Form = drawing({
    Form: screen({
      "Size label": text("Shirt size").for("Size"),
      Size: choice("Small", "Medium").row,
      "Size mistake": text("Pick one").for("Size").onlyIn("wrong"),
      Extras: choice("Bag", "Tag").several,
      "Terms label": text("Rules").for("Terms"),
      Terms: tick("I agree"),
    }),
  });
  const { body } = write(
    fill(Form, "Form", {
      Size: {
        value: "m",
        options: [
          { id: "s", says: "Small" },
          { id: "m", says: "Medium" },
        ],
        onChoose: go,
        wrong: true,
      },
      Extras: { value: ["Tag"], options: ["Bag", "Tag"], onChoose: go },
      Terms: { on: true, onToggle: go },
    }),
    skin,
  );
  // The group label has an id for aria-labelledby, and no `for` attribute that would target Option 1.
  expect(body).toMatch(
    /<label class="b\d+" id="([^"]+)">Shirt size<\/label>.*aria-labelledby="\1"/,
  );
  expect(body).toContain('role="radiogroup"');
  expect(body).toContain('aria-invalid="true"');
  expect(body).toMatch(
    /<label class="b\d+"><span class="in">Medium<\/span><input class="e" type="radio" name="[^"]+" aria-invalid="true" checked><\/label>/,
  );
  expect(body).toContain('role="group" aria-label="Extras"');
  expect(body).toMatch(
    /<label class="b\d+"><span class="in">Tag<\/span><input class="e" type="checkbox" checked><\/label>/,
  );
  // A tick's external label still uses `<label for>` to toggle its checkbox.
  expect(body).toMatch(/<label class="b\d+" id="[^"]+" for="([^"]+)">Rules<\/label>.*id="\1"/);
});

it("treats several words on a closed choice as example options, not as its hint or aria-label", () => {
  const Closed = drawing({
    Closed: screen({
      Size: choice("Small", "Medium", "Large"),
      "Fit label": text("Shirt fit").for("Choice 2"),
      "Choice 2": choice("Slim", "Wide"),
    }),
  });
  const { body } = write(
    fill(Closed, "Closed", {
      Size: { value: null, options: ["Small", "Medium", "Large"], onChoose: go },
      "Choice 2": { value: null, options: ["Slim", "Wide"], onChoose: go },
    }),
    skin,
  );
  // Unlabelled `Size` uses its box name for both aria-label and empty placeholder, never "Small".
  expect(body).toContain(
    ` aria-label="Size">${hint("Size")}<option value="1">Small</option><option value="2">Medium</option><option value="3">Large</option>`,
  );
  // Labelled `Choice 2` has an empty placeholder instead of repeating "Slim".
  expect(body).toContain(
    `>${hint("")}<option value="1">Slim</option><option value="2">Wide</option>`,
  );
});

it("writes combobox inputs, removable chips, listbox options, and high-contrast rules for search choices", () => {
  const Invite = drawing({
    Invite: screen({
      "Who label": text("Who comes along?").for("Who"),
      Who: choice("A name").takes("search"),
      Guests: choice("Names").takes("search").several,
    }),
  });
  const { body, head } = write(
    fill(Invite, "Invite", {
      Who: openChoiceSample({
        value: "ada",
        options: [
          { id: "ada", says: "Ada" },
          { id: "ben", says: "Ben" },
        ],
        onChoose: go,
      }),
      Guests: {
        value: ["ada", "cleo"],
        options: [
          { id: "ada", says: "Ada" },
          { id: "cleo", says: "Cleo" },
        ],
        onChoose: go,
        wrong: true,
      },
    }),
    skin,
  );
  expect(body).not.toContain('type="search"');
  expect(body).toMatch(
    /<label class="b\d+" id="[^"]+" for="([^"]+)">Who comes along\?<\/label>.*<input class="in" type="text" size="1" autocomplete="off" role="combobox" aria-autocomplete="list" aria-haspopup="listbox" aria-expanded="true" aria-controls="([^"]+)" aria-activedescendant="\2-0" placeholder="A name" id="\1" value="Ada">/,
  );
  expect(body).toContain('role="listbox" tabindex="-1" aria-label="Who comes along?"');
  expect(body).toContain('role="option" aria-selected="true"');
  expect(body).toContain('role="option" aria-selected="false"');
  expect(body).toContain(
    '<span class="c" data-chip="0"><span class="cs">Ada</span><button type="button" class="cx" tabindex="-1" aria-label="Remove Ada">✕</button></span>',
  );
  expect(body).toContain('aria-label="Remove Cleo"');
  expect(head).toContain(".qd span.c{background:Canvas!important;outline:1px solid CanvasText");
  expect(head).toContain(".qd [role=option][aria-selected=true]");
});

it("keeps search preview state independent from wrong state in Trial", () => {
  const Invite = drawing({
    Invite: screen({
      "Who label": text("Who comes along?").for("Who"),
      Who: choice("A name").takes("search"),
      "Who mistake": text("Pick somebody").for("Who").onlyIn("wrong"),
    }),
  });
  const trial = new Trial({
    tree: Invite,
    page: "Invite",
    onChange: go,
    onSay: go,
  });
  const whoLooks = () => trial.looks.filter(({ name }) => name === "Who");
  expect(whoLooks()).toHaveLength(2);
  const openLook = () => whoLooks()[0]?.all.find(({ says }) => says === "open");
  const wrongLook = () => whoLooks()[1]?.all.find(({ says }) => says === "wrong");

  openLook()?.choose();
  wrongLook()?.choose();
  expect([openLook()?.isOn, wrongLook()?.isOn]).toEqual([true, true]);
  const bothValues = (trial.filled().values as { Who: { wrong?: boolean } }).Who;
  expect(bothValues.wrong).toBe(true);
  expect(write(trial.filled(), skin).body).toContain('aria-expanded="true"');
  expect(write(trial.filled(), skin).body).toContain('aria-invalid="true"');

  openLook()?.choose();
  expect([openLook()?.isOn, wrongLook()?.isOn]).toEqual([false, true]);
  expect(write(trial.filled(), skin).body).toContain('aria-expanded="false"');
  expect(write(trial.filled(), skin).body).toContain('aria-invalid="true"');
});
