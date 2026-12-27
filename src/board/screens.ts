// The screens that people draw for, by their names.
import type { Change } from "#bones/act";
import { entryAt } from "#bones/address";
import type { Box } from "#bones/tree";
import type { Laid } from "#board/lay";
import { DESK, PHONE } from "#board/view";

export const SCREENS = { Phone: PHONE, Tablet: [820, 1180], Desk: DESK } as const;
export type Screen = keyof typeof SCREENS;
export const isScreen = ({ wide, high }: Box, screen: Screen): boolean =>
  wide === SCREENS[screen][0] && high === SCREENS[screen][1];
export function onScreen({ tree }: Laid, path: string, screen: Screen): readonly Change[] {
  const [wide, high] = SCREENS[screen];
  const box = entryAt(tree, path)?.box;
  return !box || isScreen(box, screen) ? [] : [{ do: "set", box: path, facts: { wide, high } }];
}
