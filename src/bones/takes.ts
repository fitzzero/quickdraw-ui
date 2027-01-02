// What somebody can type into a field: `takes email`. None of these words is only ours. Each has its place in HTML's own list for
// `autocomplete`, which browsers, phones and password managers read, and most of them have a name on schema.org. The short text,
// typed code, the HTML, a board and docs/drawing.md all ask here, so one more word is one more line.

/**
 * What each device has its own way to choose for: a calendar or a wheel, a clock, a palette, and a window with one's files, or the camera of
 * a phone. In HTML, it's the `type` of an element.
 */
export type Picks = "date" | "time" | "color" | "file";
/** What a browser and a phone can do for whoever types that. */
interface Typed {
  /** What HTML calls it. With "off", there is nothing that a browser could offer. */
  readonly fills: string;
  /** The same for a field with many lines, where HTML has another word for it. */
  readonly inLines?: string;
  /** Which keys a phone shows. Without a word, it's those for words. */
  readonly keys?: "email" | "tel" | "url" | "numeric" | "decimal";
  /** Each word in it begins with a capital letter. Or it's meant letter by letter, so nobody corrects it. */
  readonly spells?: "capitals" | "exactly";
  /** Its letters are never to be seen. */
  readonly isSecret?: true;
  /** What the key for a new line says there. */
  readonly enter?: "search";
  /** What the device opens for it. */
  readonly picks?: Picks;
  /** Which files somebody can give to it: any, or only those that the `accept` of an element names like that. */
  readonly files?: "any" | "image/*";
  /** What schema.org calls such a value, for whoever names a column in a contract. */
  readonly schema?: string;
}

const ALL = {
  name: { fills: "name", spells: "capitals", schema: "name" },
  "first name": { fills: "given-name", spells: "capitals", schema: "givenName" },
  "last name": { fills: "family-name", spells: "capitals", schema: "familyName" },
  "user name": { fills: "username", spells: "exactly", schema: "alternateName" },
  email: { fills: "email", keys: "email", spells: "exactly", schema: "email" },
  phone: { fills: "tel", keys: "tel", schema: "telephone" },
  "web address": { fills: "url", keys: "url", spells: "exactly", schema: "url" },
  password: { fills: "current-password", spells: "exactly", isSecret: true },
  "new password": { fills: "new-password", spells: "exactly", isSecret: true },
  code: { fills: "one-time-code", keys: "numeric" },
  street: { fills: "address-line1", inLines: "street-address", schema: "streetAddress" },
  postcode: { fills: "postal-code", schema: "postalCode" },
  city: { fills: "address-level2", schema: "addressLocality" },
  region: { fills: "address-level1", schema: "addressRegion" },
  country: { fills: "country-name", schema: "addressCountry" },
  company: { fills: "organization", schema: "legalName" },
  "job title": { fills: "organization-title", spells: "capitals", schema: "jobTitle" },
  number: { fills: "off", keys: "decimal", schema: "value" },
  search: { fills: "off", enter: "search", schema: "query" },
  date: { fills: "off", picks: "date", schema: "startDate" },
  birthday: { fills: "bday", picks: "date", schema: "birthDate" },
  time: { fills: "off", picks: "time", schema: "startTime" },
  color: { fills: "off", picks: "color", schema: "color" },
  files: { fills: "off", picks: "file", files: "any", schema: "associatedMedia" },
  picture: { fills: "off", picks: "file", files: "image/*", schema: "image" },
} as const satisfies Readonly<Record<string, Typed>>;

export type Takes = keyof typeof ALL;
/** All of them, in the order in which a list shows them. */
export const TAKES = Object.keys(ALL) as readonly Takes[];
export const aboutTaking = (takes: Takes): Typed => ALL[takes];
/**
 * The one that somebody means. Whoever knows the names in HTML or on schema.org writes one of those, such as "tel", "given-name", "file" or
 * "postalCode", and "e-mail" is no other word either.
 */
export function takenAs(word: string): Takes | undefined {
  const plain = (one: string): string => one.toLowerCase().replaceAll(/[^a-z\d]/g, "");
  const asked = plain(word);
  const isIt = (one: string | undefined): boolean =>
    one !== undefined && one !== "off" && plain(one) === asked;
  return (
    TAKES.find(isIt) ??
    TAKES.find((one) => {
      const { fills, inLines, picks, schema } = aboutTaking(one);
      return [fills, inLines, picks, schema].some(isIt);
    })
  );
}
/** Whether nobody shall ever see what stands in such a field. */
export const isSecret = (takes: Takes | undefined): boolean =>
  takes !== undefined && aboutTaking(takes).isSecret === true;
/** What the device opens for such a field. For most of them that's nothing, and one types. */
export const picksOf = (takes: Takes | undefined): Picks | undefined =>
  takes && aboutTaking(takes).picks;
/** Which files somebody gives to such a field. Nothing comes back for one in which they type or choose something else. */
export const filesOf = (takes: Takes | undefined): Typed["files"] =>
  takes && aboutTaking(takes).files;
/**
 * Whether such a field always has one line, however high it's drawn. In many lines, HTML knows neither a password nor a day. And where one
 * drops files, a high field is only easier to hit.
 */
export const hasOneLine = (takes: Takes | undefined): boolean =>
  isSecret(takes) || picksOf(takes) !== undefined;
