// npm packs a folder, and says what is in it.
import { execFileSync } from "node:child_process";

export interface Packed {
  readonly filename: string;
  /** In bytes, as somebody downloads it. */
  readonly size: number;
  readonly unpackedSize: number;
  readonly files: readonly { readonly path: string }[];
}

/** With `--dry-run` it only says what it would take. */
export function pack(folder: string, ...how: readonly string[]): Packed {
  const said = execFileSync("npm", ["pack", folder, "--json", ...how], { encoding: "utf8" });
  // Up to npm 11 it's a list, and from then on an object with names.
  const [packed] = Object.values(JSON.parse(said) as Record<string, Packed>);
  if (packed === undefined) {
    throw new Error(`npm has packed nothing: ${said}`);
  }
  return packed;
}
