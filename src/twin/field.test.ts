// What a field says to a browser, and how the texts belong to it that are for it. With that alone, a page as a build writes it
// already has the right keys on a phone, and its labels work before any script has come.
import { describe, expect, it } from "vitest";
import { type Takes, TAKES } from "#bones/takes";
import {
  column,
  drawing,
  each,
  field,
  fill,
  type Filled,
  row,
  screen,
  text,
  toggle,
} from "#draw/index";
import { newPart, take } from "#engine/given";
import { prepare } from "#engine/page";
import { bones } from "#skin/bones";
import { withoutNames } from "#skin/skin";
import { hands } from "#twin/colors";
import { pageHtml } from "#twin/html";
import { sample } from "#twin/sample";
import { write } from "#twin/write";

const skin = withoutNames(bones);
const go = (): void => undefined;
const typed = (more: object = {}): { value: string; onType: () => void } => ({
  ...{ value: "", onType: go },
  ...more,
});
const turned = (more: object = {}): { on: boolean; onToggle: () => void } => ({
  ...{ on: false, onToggle: go },
  ...more,
});
const bodyOf = (page: Filled): string => write(page, skin).body;
/** All elements of the page with these tags, without the class of their box, or of the one that stands in it. */
const tagsOf = (page: Filled, tag = "input|textarea"): readonly string[] =>
  [...bodyOf(page).matchAll(new RegExp(`<(?:${tag})(?: class="(?:b\\d+|in)")?([^>]*)>`, "g"))].map(
    ([, says = ""]) => says.trim().replace(/^size="1" /, ""),
  );
/** A page with only this field. */
const only = (one: object, more: object = {}): Filled => {
  const Page = drawing({ Home: screen({ It: one as ReturnType<typeof field.takes> }) });
  return fill(Page, "Home", { It: typed({ says: "x", ...more }) } as never);
};

const [WORDS, EXACTLY] = [
  'autocapitalize="words"',
  'autocapitalize="none" autocorrect="off" spellcheck="false"',
];
/** What a browser reads for each word. This is the table of the plan, and docs/drawing.md has the same. */
const READS: Readonly<Record<Takes, string>> = {
  name: `autocomplete="name" ${WORDS}`,
  "first name": `autocomplete="given-name" ${WORDS}`,
  "last name": `autocomplete="family-name" ${WORDS}`,
  "user name": `autocomplete="username" ${EXACTLY}`,
  email: `autocomplete="email" inputmode="email" ${EXACTLY}`,
  phone: 'autocomplete="tel" inputmode="tel"',
  "web address": `autocomplete="url" inputmode="url" ${EXACTLY}`,
  password: `autocomplete="current-password" ${EXACTLY} type="password"`,
  "new password": `autocomplete="new-password" ${EXACTLY} type="password"`,
  code: 'autocomplete="one-time-code" inputmode="numeric"',
  street: 'autocomplete="address-line1"',
  postcode: 'autocomplete="postal-code"',
  city: 'autocomplete="address-level2"',
  region: 'autocomplete="address-level1"',
  country: 'autocomplete="country-name"',
  company: 'autocomplete="organization"',
  "job title": `autocomplete="organization-title" ${WORDS}`,
  number: 'autocomplete="off" inputmode="decimal"',
  search: 'autocomplete="off" enterkeyhint="search"',
  date: 'autocomplete="off" max="9999-12-31" type="date" data-reads="hint"',
  birthday: 'autocomplete="bday" max="9999-12-31" type="date" data-reads="hint"',
  time: 'autocomplete="off" type="time" data-reads="hint"',
  color: 'autocomplete="off" type="color" value="#807f7f" data-reads="hint"',
  files: 'autocomplete="off" type="file" data-reads="hint"',
  picture: 'autocomplete="off" accept="image/*" type="file" data-reads="hint"',
};

describe("what somebody types there", () => {
  it.each(TAKES.map((takes) => [takes, READS[takes]] as const))("says %s: %s", (takes, says) => {
    const [tag = ""] = tagsOf(only(field.takes(takes)));
    expect(tag.replace(/ ?(placeholder|aria-label)="x"/g, "")).toBe(says);
  });
  it("is an address in many lines where a field has those", () => {
    const [tag] = tagsOf(only(field.takes("street").lines(3)));
    expect(tag).toContain('autocomplete="street-address"');
  });
  it("is anything without a word, and a browser fills in nothing", () => {
    expect(tagsOf(only(field))).toEqual(['autocomplete="off" placeholder="x" aria-label="x"']);
    expect(tagsOf(only(field.lines(3)))[0]).not.toContain("autocomplete");
  });
  it("is the name of whoever signs in, when a password comes right after an address", () => {
    const Page = drawing({
      In: screen({ Mail: field("x").takes("email"), Pass: field("x").takes("password") }),
      Join: screen({ Mail: field("x").takes("email"), Pass: field("x").takes("new password") }),
      Far: screen({
        Mail: field("x").takes("email"),
        Name: field("x").takes("name"),
        Pass: field("x").takes("password"),
      }),
    });
    const fillsOn = (page: Filled): readonly (string | undefined)[] =>
      tagsOf(page).map((tag) => /autocomplete="([^"]+)"/.exec(tag)?.[1]);
    const own = { Mail: typed(), Pass: typed() };
    expect(fillsOn(fill(Page, "In", own))).toEqual(["username", "current-password"]);
    // For a new one, a browser takes the address as the name by itself.
    expect(fillsOn(fill(Page, "Join", own))).toEqual(["email", "new-password"]);
    expect(fillsOn(fill(Page, "Far", { ...own, Name: typed() }))).toEqual([
      ...["email", "name", "current-password"],
    ]);
  });
  it("says what Enter does there, unless the word says that already", () => {
    expect(tagsOf(only(field.takes("city"), { onEnter: go }))[0]).toContain('enterkeyhint="go"');
    expect(tagsOf(only(field.takes("search"), { onEnter: go }))[0]).toContain(
      'enterkeyhint="search"',
    );
  });
});

describe("a password", () => {
  const SECRET = "correct horse";
  it("never stands in the HTML, not even while one sees it", () => {
    for (const takes of ["password", "new password"] as const) {
      for (const shown of [undefined, false, true]) {
        const page = only(field.takes(takes), { value: SECRET, shown });
        const whole = write(page, skin);
        expect(JSON.stringify(whole)).not.toContain(SECRET);
        expect(tagsOf(page)[0]).toContain(`type="${shown ? "text" : "password"}"`);
      }
    }
    // Only `true` shows it. A server that sends its values as text has "false" for that.
    const said = only(field.takes("password"), { value: SECRET, shown: "false" as never });
    expect(tagsOf(said)[0]).toContain('type="password"');
    // Any other field begins with what stands in it.
    expect(bodyOf(only(field.takes("city"), { value: SECRET }))).toContain(`value="${SECRET}"`);
    // `shown` only counts for a password.
    expect(tagsOf(only(field.takes("city"), { shown: true }))[0]).not.toContain("type");
  });
});

describe("a day, a time and a color", () => {
  /** What the element says about it, and what lies on it. */
  const readOf = (page: Filled): readonly string[] =>
    [/ data-reads="[^"]*"/, /<i class="p[^]*?<\/i>/].flatMap((one) => one.exec(bodyOf(page)) ?? []);
  const on = (reads: string, words: string, style = ""): readonly string[] => [
    ...(reads ? [` data-reads="${reads}"`] : []),
    `<i class="p" aria-hidden="true"${style}><span>${words}</span></i>`,
  ];

  it("show their hint, and what is chosen as soon as anybody knows how to write that", () => {
    for (const takes of ["date", "birthday", "time", "color"] as const) {
      expect(readOf(only(field.takes(takes)))).toEqual(on("hint", "x"));
    }
    // Only the browser knows how its reader writes a day. So that shows it until the page runs.
    expect(readOf(only(field.takes("date"), { value: "2027-03-12" }))).toEqual(on("own", ""));
    expect(readOf(only(field.takes("time"), { value: "18:30" }))).toEqual(on("own", ""));
    const blue = only(field.takes("color"), { value: "#2155C4" });
    expect(readOf(blue)).toEqual(on("", "#2155C4", ' style="--c:#2155C4"'));
    expect(readOf(only(field.takes("city"), { value: "Aarhus" }))).toEqual([]);
    // A hint has one line, as in every other field, and nobody gets any HTML in with it.
    expect(readOf(only(field.takes("date"), { says: "a <b>\nday" }))).toEqual(
      on("hint", "a &lt;b&gt;day"),
    );
  });
  it("are only called one by a build, because whoever runs a page does that when there is time", () => {
    const running = (takes: Takes): string => {
      const { drawing: tree, screen: name, values } = only(field.takes(takes));
      const page = prepare(tree, name, skin);
      const part = newPart(page);
      take(part, values);
      return /<input[^>]*>/.exec(pageHtml(page, part, () => ""))?.[0] ?? "";
    };
    for (const takes of ["date", "birthday", "time"] as const) {
      expect(running(takes)).toContain('data-reads="hint"');
      expect(running(takes)).not.toContain("type=");
    }
    // These cost a browser no more than any other field, and a password can't wait for anything.
    expect(running("color")).toContain('type="color"');
    expect(running("files")).toContain('type="file"');
    expect(running("picture")).toContain('type="file"');
    expect(running("password")).toContain('type="password"');
  });
  it("have what is chosen in the element, and a color always has one", () => {
    const valueOf = (takes: Takes, value: string): string | undefined =>
      / value="([^"]*)"/.exec(tagsOf(only(field.takes(takes), { value }))[0] ?? "")?.[1];
    expect(valueOf("date", "")).toBeUndefined();
    expect(valueOf("birthday", "1815-12-10")).toBe("1815-12-10");
    expect(valueOf("time", "18:30")).toBe("18:30");
    expect(valueOf("color", "#2155c4")).toBe("#2155c4");
    // Without one, a browser would take black, and then nobody could choose that. And whatever else a server sends is no color.
    for (const none of ["", "red", "#25c", "#2155c4;background:url(//x.example)"]) {
      expect(valueOf("color", none)).toBe("#807f7f");
      expect(bodyOf(only(field.takes("color"), { value: none }))).not.toContain("--c");
    }
  });
  it("know between which ones somebody can choose", () => {
    const limitsOf = (takes: Takes, more: object): string =>
      [...(tagsOf(only(field.takes(takes), more))[0] ?? "").matchAll(/ (?:min|max)="[^"]*"/g)]
        .join("")
        .trim();
    const [least, most] = ["2027-03-01", "2027-03-31"];
    expect(limitsOf("date", { least, most })).toBe(`min="${least}" max="${most}"`);
    expect(limitsOf("birthday", { most })).toBe(`max="${most}"`);
    expect(limitsOf("time", { least: "08:00", most: undefined })).toBe('min="08:00"');
    expect(limitsOf("number", { least: 1, most: 6 })).toBe('min="1" max="6"');
    // In Chrome, somebody could type a year with six digits otherwise.
    for (const none of [undefined, ""]) {
      expect(limitsOf("date", { least: none, most: none })).toBe('max="9999-12-31"');
      expect(limitsOf("time", { least: none, most: none })).toBe("");
    }
    expect(limitsOf("date", {})).toBe('max="9999-12-31"');
    expect(limitsOf("time", {})).toBe("");
  });
  it("say when nobody can choose, each in a way that a browser knows", () => {
    const off = (takes: Takes): string =>
      tagsOf(only(field.takes(takes), { onType: null }))[0] ?? "";
    for (const takes of ["date", "birthday", "time"] as const) {
      expect(off(takes)).toMatch(/ readonly aria-disabled="true"/);
      expect(off(takes)).not.toMatch(/ disabled/);
    }
    // One could still choose a color that is only `readonly`.
    expect(off("color")).toMatch(/ disabled/);
    expect(off("color")).not.toContain("readonly");
  });
  it("tell whoever listens what they ask for, as long as nothing is chosen", () => {
    const Trip = drawing({
      Home: screen({
        Label: text("Start").for("Start"),
        Start: field("Any day in March").takes("date"),
        Bare: field("Until").takes("date"),
      }),
    });
    const trip = (value: string): Filled =>
      fill(Trip, "Home", { Start: typed({ value }), Bare: typed({ value }) });
    const [start, bare] = tagsOf(trip(""));
    expect(start).toContain('aria-description="Any day in March"');
    expect(start).not.toContain("aria-label");
    // Without a label, that's the name already.
    expect(bare).toContain('aria-label="Until"');
    expect(bare).not.toContain("aria-description");
    expect(tagsOf(trip("2027-03-12")).join("")).not.toContain("aria-description");
    expect(bodyOf(trip(""))).not.toContain("placeholder");
  });
  it("have one line, however high they are drawn, and so has a password", () => {
    for (const takes of ["date", "time", "color", "password", "new password"] as const) {
      const body = bodyOf(only(field.takes(takes).high(200), { value: "correct horse" }));
      expect(body).toContain("<input");
      expect(body).not.toMatch(/textarea|correct horse<|>correct/);
    }
  });
});

describe("files", () => {
  const Boat = drawing({
    Boat: screen({
      "Photo label": text("Photo").for("Photo"),
      Photo: field("Add a picture").takes("picture").high(120),
      Papers: field("Add papers").takes("files").high(120),
    }),
  });
  const boat = (more: object = {}): Filled =>
    fill(Boat, "Boat", { Photo: { onFiles: go, ...more }, Papers: { onFiles: go, ...more } });

  it("are given to the browser's own element, one or several at once", () => {
    expect(tagsOf(boat())).toEqual([
      // With a label, one hears its hint beside that, and no file ever takes its place.
      'autocomplete="off" accept="image/*" aria-description="Add a picture" id="qd-2" type="file" data-reads="hint"',
      'autocomplete="off" aria-label="Add papers" type="file" data-reads="hint"',
    ]);
    expect(tagsOf(boat({ several: true })).map((one) => one.includes(" multiple"))).toEqual([
      ...[true, true],
    ]);
    // A server that sends its values as text has "false" for that.
    for (const several of [undefined, false, "false"]) {
      expect(tagsOf(boat({ several })).join("")).not.toContain("multiple");
    }
  });
  it("have one line, however high the field is, and one reads its hint in there", () => {
    const body = bodyOf(boat());
    expect(body).not.toContain("textarea");
    for (const words of ["Add a picture", "Add papers"]) {
      expect(body).toContain(`<i class="p" aria-hidden="true"><span>${words}</span></i>`);
    }
  });
  it("never stand in the HTML, whatever somebody sends for them", () => {
    const body = bodyOf(boat({ value: "C:\\fakepath\\boat.png" }));
    expect(body).not.toMatch(/value=|fakepath|boat\.png/);
    expect(body).toContain('data-reads="hint"');
  });
  it("wait for nobody, because HTML can't say that somebody can only read there", () => {
    for (const tag of tagsOf(boat({ onFiles: null }))) {
      expect(tag).toMatch(/ disabled/);
      expect(tag).not.toMatch(/readonly|aria-disabled/);
    }
  });
});

const Form = drawing({
  Join: screen({
    "Email label": text("E-mail address").for("Email"),
    Email: field("you@example.com").takes("email"),
    "Email hint": text("Nobody else sees it").for("Email"),
    "Email mistake": text("That's no address").for("Email").onlyIn("wrong"),
    Row: row({
      "Rules label": text("The rules").for("Rules"),
      Rules: toggle("I've read them"),
    }),
    "Rules mistake": text("You have to").for("Rules").onlyIn("wrong"),
  }),
});
const join = (email: object = {}, rules: object = {}): Filled =>
  fill(Form, "Join", { Email: typed(email), Rules: turned(rules) });

describe("a text for a field", () => {
  it("is its label for a browser, too, and all others say more about it", () => {
    expect(tagsOf(join(), "label")).toEqual(['id="qd-1" for="qd-2"', 'id="qd-6" for="qd-7"']);
    // Its label says what it's called, so it says no name itself.
    expect(tagsOf(join())).toEqual([
      `${READS.email} placeholder="you@example.com" aria-describedby="qd-3"`.replace(
        "autocomplete",
        'id="qd-2" size="1" autocomplete',
      ),
    ]);
    expect(tagsOf(join(), "p")).toEqual([...['id="qd-3"', 'id="qd-4" hidden', 'id="qd-8" hidden']]);
  });
  it("names a switch in so many words, because that's a button for a browser", () => {
    expect(tagsOf(join(), "button")).toEqual([
      'id="qd-7" type="button" role="switch" aria-checked="false" aria-labelledby="qd-6 qd-7"',
    ]);
  });
  it("says what is wrong as long as something is", () => {
    const wrong = join({ wrong: "There's a dot too many" }, { wrong: true });
    expect(tagsOf(wrong)[0]).toMatch(/ aria-invalid="true" aria-describedby="qd-3 qd-4"$/);
    expect(tagsOf(wrong, "button")[0]).toContain('aria-invalid="true"');
    expect(tagsOf(wrong, "button")[0]).toContain('aria-describedby="qd-8"');
    expect(bodyOf(wrong)).toContain('id="qd-4">There\'s a dot too many</p>');
    expect(bodyOf(wrong)).toContain('id="qd-8">You have to</p>');
  });
  it("leads nowhere while it isn't there, or one would hear it all the same", () => {
    const Late = drawing({
      Home: screen({ Label: text("Name").for("Name").onlyIn("open"), Name: field("Ada") }),
    });
    const late = (is: "open" | null): Filled => fill(Late, "Home", { is, Name: typed() });
    expect(tagsOf(late(null), "label")).toEqual(['id="qd-1" hidden']);
    expect(tagsOf(late(null))[0]).toContain('aria-label="Ada"');
    expect(tagsOf(late("open"), "label")).toEqual(['id="qd-1" for="qd-2"']);
    expect(tagsOf(late("open"))[0]).not.toContain("aria-label");
  });
  it("is a plain one without such a field, also in a drawing that has others", () => {
    const Bare = drawing({ Home: screen({ Hint: text("Hello"), Name: field("Ada") }) });
    expect(bodyOf(fill(Bare, "Home", { Name: typed() }))).toMatch(
      /<p class="b1">Hello<\/p><input class="b2" size="1" autocomplete="off" placeholder="Ada" aria-label="Ada">/,
    );
  });
  it("has names of its own in each row, also in a row of a row, whatever its items are called", () => {
    const Crew = drawing({
      Crew: screen({
        Sailor: column.many({
          Label: text("Phone").for("Phone"),
          Phone: field.takes("phone"),
          Boat: column.many({ Label: text("Length").for("Length"), Length: field }),
        }),
      }),
    });
    const names = [1, "1", "a b", "a-b", "a_b", 'a"b', "ä", 12, "2"];
    const boats = [1, 2, "2 "];
    const page = fill(Crew, "Crew", {
      // Two items with the same name are a mistake of the app, and `watch` says so.
      Sailor: each([...new Set(names.map(String))], () => ({
        Phone: typed(),
        Boat: each(boats, () => ({ Length: typed() })),
      })),
    });
    const body = bodyOf(page);
    const ids = [...body.matchAll(/ id="([^"]+)"/g)].map(([, id = ""]) => id);
    const leads = [...body.matchAll(/ for="([^"]+)"/g)].map(([, id = ""]) => id);
    expect(ids).toHaveLength(new Set(names.map(String)).size * (2 + boats.length * 2));
    expect(new Set(ids).size).toBe(ids.length);
    for (const id of ids) {
      expect(id).toMatch(/^qd-\d+-[\w.-]+$/);
    }
    // Each label leads to its own field, and to no other one.
    expect(leads).toHaveLength(ids.length / 2);
    expect(leads.every((id) => ids.includes(id)) && new Set(leads).size === leads.length).toBe(
      true,
    );
  });
});

describe("what a browser fills in", () => {
  const sheetOf = (page: Filled): string =>
    hands(prepare(page.drawing, page.screen, skin)).replaceAll("\n", "");
  it("says so by itself, and only where it can fill in something", () => {
    expect(sheetOf(only(field.takes("city")))).toContain("@keyframes qd-filled");
    for (const one of [field, field.takes("search"), field.takes("number")]) {
      expect(sheetOf(only(one))).not.toContain("autofill");
    }
  });
  it("has the ink of all other words, and the browser's own ground never comes", () => {
    const sheet = sheetOf(only(field.takes("city")));
    expect(sheet).toMatch(/\.b1:autofill\{-webkit-text-fill-color:#[\da-f]+;text-shadow:none\}/);
    expect(sheet).toContain("transition:background-color 1ms 1e6s");
  });
});

it("shows a drawing with what can be wrong as one state more", () => {
  const values = sample(Form, "Join", { "Email/wrong": ["wrong"] }) as Record<string, object>;
  expect([values["Email"], values["Rules"]].map((one = {}) => "wrong" in one)).toEqual([
    ...[true, false],
  ]);
  const page = { drawing: Form, screen: "Join", values } as Filled;
  expect(bodyOf(page)).toContain(">That's no address</p>");
  expect(bodyOf(page)).toMatch(/hidden>You have to</);
});
