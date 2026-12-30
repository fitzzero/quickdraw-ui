// No word for what a field takes is only ours. The lists in here are those of the standards, so a new word has to be in them.
import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { aboutTaking, isSecret, takenAs, TAKES } from "#bones/takes";

/** All that `autocomplete` can say, as https://html.spec.whatwg.org/#autofill has it. */
const IN_HTML = [
  ...["name", "honorific-prefix", "given-name", "additional-name", "family-name"],
  ...["honorific-suffix", "nickname", "organization-title", "username", "new-password"],
  ...["current-password", "one-time-code", "organization", "street-address", "address-line1"],
  ...["address-line2", "address-line3", "address-level4", "address-level3", "address-level2"],
  ...["address-level1", "country", "country-name", "postal-code", "cc-name", "cc-given-name"],
  ...["cc-additional-name", "cc-family-name", "cc-number", "cc-exp", "cc-exp-month"],
  ...["cc-exp-year", "cc-csc", "cc-type", "transaction-currency", "transaction-amount"],
  ...["language", "bday", "bday-day", "bday-month", "bday-year", "sex", "url", "photo", "tel"],
  ...["tel-country-code", "tel-national", "tel-area-code", "tel-local", "tel-local-prefix"],
  ...["tel-local-suffix", "tel-extension", "email", "impp"],
];
/** Only a field with many lines can have this one. */
const ONLY_IN_LINES = "street-address";
/** Properties of https://schema.org: of a Person, an Organization, a PostalAddress, a PropertyValue and a SearchAction. */
const ON_SCHEMA = [
  ...["name", "givenName", "additionalName", "familyName", "alternateName", "email", "telephone"],
  ...["url", "jobTitle", "birthDate", "legalName", "streetAddress", "postalCode"],
  ...["addressLocality", "addressRegion", "addressCountry", "value", "query"],
];

describe("the names of the standards", () => {
  it("stand in the list of HTML, but for what no browser can know", () => {
    for (const one of TAKES) {
      const { fills, inLines } = aboutTaking(one);
      if (fills !== "off") {
        expect(IN_HTML, one).toContain(fills);
        expect(fills, one).not.toBe(ONLY_IN_LINES);
      }
      expect([undefined, ONLY_IN_LINES], one).toContain(inLines);
    }
    const unknown = TAKES.filter((one) => aboutTaking(one).fills === "off");
    expect(unknown).toEqual(["number", "search"]);
  });
  it("aren't there twice, so a browser never fills in the same twice", () => {
    const all = TAKES.map((one) => aboutTaking(one).fills).filter((fills) => fills !== "off");
    expect(new Set(all).size).toBe(all.length);
  });
  it("are those of schema.org, but for a secret", () => {
    const named = TAKES.flatMap((one) => aboutTaking(one).schema ?? []);
    expect(named.filter((one) => !ON_SCHEMA.includes(one))).toEqual([]);
    expect(new Set(named).size).toBe(named.length);
    const nameless = TAKES.filter((one) => aboutTaking(one).schema === undefined);
    expect(nameless).toEqual(["password", "new password", "code"]);
  });
  it("are said in docs/drawing.md as they are here", () => {
    const [, table = ""] = readFileSync("docs/drawing.md", "utf8").split("| `.takes(...)`");
    const rows = [...table.matchAll(/^\| `"([a-z ]+)"` *\| (.*?) *\|.*\| (.*?) *\|$/gm)];
    const said = rows.map(([, word, fills = "", schema = ""]) => [
      word,
      [...fills.matchAll(/`([a-z\d-]+)`/g)].map(([, one]) => one),
      /`(\w+)`/.exec(schema)?.[1],
    ]);
    expect(said).toEqual(
      TAKES.map((one) => {
        const { fills, inLines, schema } = aboutTaking(one);
        return [one, [fills, ...(inLines ? [inLines] : [])], schema];
      }),
    );
  });
});

it("keeps only passwords from everybody's eyes", () => {
  expect(TAKES.filter(isSecret)).toEqual(["password", "new password"]);
  expect(isSecret(undefined)).toBe(false);
});

it.each([
  ["email", "email"],
  ["E-Mail", "email"],
  ["username", "user name"],
  // What HTML calls it, and what schema.org does.
  ["tel", "phone"],
  ["telephone", "phone"],
  ["given-name", "first name"],
  ["familyName", "last name"],
  ["street-address", "street"],
  ["address-line1", "street"],
  ["postalCode", "postcode"],
  ["addressLocality", "city"],
  ["current-password", "password"],
  ["one-time-code", "code"],
  ["query", "search"],
  // Nobody means one of ours with these.
  ["off", undefined],
  ["", undefined],
  ["-", undefined],
  ["cc-number", undefined],
])("reads %j as %s", (word, takes) => {
  expect(takenAs(word)).toBe(takes);
});
