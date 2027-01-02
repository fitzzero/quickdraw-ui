// What stands around a part on this page: the list of all of them, the looks, and its code. All of it is drawn, as any page.
import { code, each, type Fill, fill, type Filled } from "@fitzzero/quickdraw-ui/draw";
import Drawing from "./around-drawing";
import { type LookName, LOOKS, type Part, PARTS } from "./parts";
import { type File, filesOn } from "./texts";

/** What somebody has chosen. All of it stands in the address. */
export interface Asked {
  readonly part: Part;
  readonly look: LookName;
  readonly isCode: boolean;
}
export interface Now extends Asked {
  /** The file that somebody has just copied. */
  readonly copied: string | undefined;
}
export interface Acts {
  /** The address of another part. */
  readonly to: (part: Part) => string;
  readonly go: (next: Partial<Asked>) => void;
  readonly copy: (file: File) => void;
  readonly read: (file: File) => void;
}

/** What an address asks for. What doesn't exist is the first part, or the bones. */
export function askedBy(search: string): Asked {
  const words = new URLSearchParams(search);
  return {
    part: PARTS.find(({ name }) => name === words.get("part")) ?? (PARTS[0] as Part),
    look: LOOKS.find((name) => name === words.get("look")) ?? LOOKS[0],
    isCode: words.has("code"),
  };
}
/**
 * The address for that. Whatever else stands in this one stays, such as `&text=2`. Only a server that is down is no matter of
 * another part.
 */
export function addressFor({ part, look, isCode }: Asked, search: string): string {
  const words = new URLSearchParams(search);
  if (askedBy(search).part !== part) {
    words.delete("no");
  }
  words.set("part", part.name);
  words.set("look", look);
  words.delete("code");
  return `?${words.toString()}${isCode ? "&code" : ""}`;
}

type With = readonly [now: Now, acts: Acts];
const PartRow = (name: string, [now, { to }]: With): Fill<typeof Drawing, "List.Part"> => {
  if (name === "chat") {
    return { to: "../talk/", says: "A chat", on: false };
  }
  const part = PARTS.find((one) => one.name === name) ?? now.part;
  return { to: to(part), says: part.title, on: part === now.part };
};
const WayRow = (says: string, [now, { go }]: With): Fill<typeof Drawing, "List.Way"> => {
  const isCode = says === "Its code";
  return { onPress: () => go({ isCode }), says, on: isCode === now.isCode };
};
/** Whoever wants another look wants to see it. */
const LookRow = (look: LookName, [now, { go }]: With): Fill<typeof Drawing, "List.Look"> => ({
  onPress: () => go({ look, isCode: false }),
  says: look.charAt(0).toUpperCase() + look.slice(1),
  on: look === now.look,
});
export function listFor(now: Now, acts: Acts, isPhone: boolean): Filled {
  const shared: With = [now, acts];
  const names = [...PARTS.map(({ name }) => name), "chat"];
  const values = {
    Part: { ...each(names, PartRow, shared), says: "Parts" },
    Way: { ...each(["See it", "Its code"], WayRow, shared), says: "What one sees of it" },
    Look: { ...each(LOOKS, LookRow, shared), says: "Looks" },
  };
  return isPhone ? fill(Drawing, "List phone", values) : fill(Drawing, "List", values);
}

const FileRow = (file: File, [now, { copy, read }]: With): Fill<typeof Drawing, "File"> => {
  const isCopied = now.copied === file.id;
  return {
    "Its name": file.id,
    Copy: {
      onPress: () => copy(file),
      says: isCopied ? "Copied" : "Copy",
      called: isCopied ? "Copied" : `Copy ${file.id}`,
      ...(isCopied && { onRead: () => read(file) }),
    },
    Line: code(file.words),
  };
};
export const codeFor = (now: Now, acts: Acts): Filled =>
  fill(Drawing, "Code", {
    Heading: now.part.title,
    File: { ...each(filesOn(now.part), FileRow, [now, acts]), says: "Its files" },
  });
