// The browser's half of a choice: what somebody does with its element, and what code changes about it. It comes along with the word
// `choice`, because package.json puts this file in the place of `#choice-kit`. So an app without any loads nothing of it.
import { bringChoices } from "#engine/choice-kit";
import { CHOICES } from "#twin/choice-kit";
import { Choices } from "#web/choices";

/** For the word itself, and for whoever shows a drawing that has come as a text. */
export const bringThem = (): void => bringChoices({ ...CHOICES, player: Choices });
