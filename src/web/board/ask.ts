// Whoever has just made something says right away what it says, or what it's called.
import { asks } from "#board/thing";
import { entryAt } from "#bones/address";
import type { Field } from "#web/board/field";
import type { Surface } from "#web/board/surface";

/** It has to come before the press is over, or a phone opens no keyboard. */
export function askFor({ copy }: Surface, field: Field, box: string): void {
  if (asks(entryAt(copy.shown, box)?.box.kind)) {
    field.write(box);
  }
}
