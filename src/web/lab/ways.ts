// The switches of the lab: how one looks at a part. Each choice is a link to the same with only that changed.
import { each, type Fill } from "#draw/index";
import { addressOf, type Asked } from "#lab/address";
import type { Lab } from "#web/lab/drawing";
import type { Now } from "#web/lab/now";

interface Choice {
  readonly id: string;
  readonly says: string;
  readonly to: string;
  readonly on: boolean;
}
interface Way {
  readonly id: string;
  /** What it's about, above the choices. */
  readonly about: string;
  readonly choices: readonly Choice[];
}
type Name = "device" | "light" | "words" | "buttons" | "fields";
type Says<N extends Name> = Readonly<Record<Asked[N], string>>;
const WAYS: { readonly [N in Name]: readonly [about: string, says: Says<N>] } = {
  device: ["Width", { desk: "On a desk", phone: "On a phone" }],
  light: ["Light", { light: "Day", dark: "Night" }],
  words: ["Words", { short: "Short", drawn: "As drawn", long: "Long" }],
  buttons: ["Buttons", { drawn: "As drawn", on: "On", off: "Off", disabled: "Disabled" }],
  fields: ["Fields and pictures", { empty: "Empty", filled: "Filled" }],
};
/** The looks of the app come between these. */
const [FIRST, LAST] = [
  ["device", "light"],
  ["words", "buttons", "fields"],
] as const;
function wayOf(asked: Asked, id: Name): Way {
  const [about, says] = WAYS[id];
  const choices = Object.entries<string>(says).map(([is, words]) => ({
    ...{ id: is, says: words, on: is === asked[id] },
    to: addressOf({ ...asked, [id]: is }),
  }));
  return { id, about, choices };
}
/** The looks of the app itself. With only one of them, there is nothing to choose. */
function skinsOf({ asked, skins }: Now): readonly Way[] {
  const now = skins.find((name) => name === asked.skin) ?? skins[0];
  const choices = skins.map((name) => ({
    ...{ id: name, says: name, on: name === now },
    to: addressOf({ ...asked, skin: name === skins[0] ? undefined : name }),
  }));
  return skins.length > 1 ? [{ id: "skin", about: "Skin", choices }] : [];
}
const ChoiceRow = ({ says, to, on }: Choice): Fill<typeof Lab, "Choice"> => ({ says, to, on });
const WayRow = ({ about, choices }: Way): Fill<typeof Lab, "Lab.Way"> => ({
  About: about,
  Choice: each(choices, ChoiceRow),
});
export const waysOf = (now: Now): Fill<typeof Lab, "Lab">["Way"] =>
  each(
    [
      ...FIRST.map((id) => wayOf(now.asked, id)),
      ...skinsOf(now),
      ...LAST.map((id) => wayOf(now.asked, id)),
    ],
    WayRow,
  );
