// What somebody looks at in the lab, as an address. Whoever gets it sees the very same. So each choice stands in there, but for
// those that are as usual, and nothing depends on the time or on the device.

export const DEVICES = ["desk", "phone"] as const;
export const LIGHTS = ["light", "dark"] as const;
export const WORDS = ["short", "drawn", "long"] as const;
/** What code can say at any time about whatever somebody presses. */
export const BUTTONS = ["drawn", "on", "off", "disabled"] as const;
/** The same for what somebody can fill: the fields and the pictures. */
export const FIELDS = ["empty", "filled"] as const;

export interface Asked {
  /** The key of a part or a page. */
  readonly piece: string;
  /** One look alone, by its words. The usual one is "usual". Without it, all of them stand side by side. */
  readonly look: string | undefined;
  readonly device: (typeof DEVICES)[number];
  readonly light: (typeof LIGHTS)[number];
  readonly words: (typeof WORDS)[number];
  readonly buttons: (typeof BUTTONS)[number];
  readonly fields: (typeof FIELDS)[number];
  /** The name of a skin. Without it, it's the first one. */
  readonly skin: string | undefined;
}
export const USUAL = "usual";
const START: Asked = {
  ...{ piece: "", look: undefined, skin: undefined },
  ...{ device: "desk", light: "light", words: "drawn", buttons: "drawn", fields: "empty" },
};
/** By these names they stand in the address. For whoever uses the lab, a look is a skin, and one of these is a state of the part. */
const NAMES = {
  ...{ look: "state", device: "on", light: "light", words: "words" },
  ...{ buttons: "buttons", fields: "fields", skin: "skin" },
};
type Name = keyof typeof NAMES;
const names = Object.keys(NAMES) as readonly Name[];

/** What stands behind the # for this. A space is a plus there, so one can still read it. */
export function addressOf(asked: Asked): string {
  const says = names.flatMap((name) => {
    const value = asked[name];
    return value === undefined || value === START[name] ? [] : [`${NAMES[name]}=${clean(value)}`];
  });
  return `#${clean(asked.piece)}${says.length > 0 ? `?${says.join("&")}` : ""}`;
}
const clean = (text: string): string =>
  encodeURIComponent(text).replaceAll("%20", "+").replaceAll("%2F", "/");

/** The other way round. Whatever nobody knows any more is as usual. */
export function askedBy(address: string): Asked {
  const [piece = "", rest = ""] = address.replace(/^#/, "").split("?");
  const says = new Map(
    rest.split("&").map((one) => {
      const [name = "", value = ""] = one.split("=", 2);
      return [name, plain(value)] as const;
    }),
  );
  const read = (name: Name): string | undefined => says.get(NAMES[name]) || undefined;
  const oneOf = <T extends string>(all: readonly T[], name: Name, usual: T): T =>
    all.find((one) => one === read(name)) ?? usual;
  return {
    ...{ piece: plain(piece), look: read("look"), skin: read("skin") },
    device: oneOf(DEVICES, "device", START.device),
    light: oneOf(LIGHTS, "light", START.light),
    words: oneOf(WORDS, "words", START.words),
    buttons: oneOf(BUTTONS, "buttons", START.buttons),
    fields: oneOf(FIELDS, "fields", START.fields),
  };
}
function plain(text: string): string {
  try {
    return decodeURIComponent(text.replaceAll("+", " "));
  } catch {
    // Somebody has cut it off in the middle of a letter.
    return "";
  }
}
