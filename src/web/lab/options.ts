// What an app says to its lab.
import type { Drawing } from "#draw/check";
import type { Skin } from "#skin/skin";

/** A look of the app. Where each drawing has one of its own, it's a function that gets the name of the drawing. */
export type LabSkin = Skin | ((drawing: string) => Skin);
export interface LabOptions {
  /** The drawings of the app, by the names of their files, or whatever people call them. */
  readonly drawings: Readonly<Record<string, Drawing>>;
  /** The looks of the app, by what people call them. The first one is the usual one. Without any, all of it is in bones. */
  readonly skins?: Readonly<Record<string, LabSkin>> | undefined;
  /** The address of the app itself, for a link that leads back there. */
  readonly home?: string | undefined;
}
