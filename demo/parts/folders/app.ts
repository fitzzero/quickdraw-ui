import { each, type Fill, fill } from "@fitzzero/quickdraw-ui/draw";
import type { Screen } from "@fitzzero/quickdraw-ui/engine";
import Drawing from "./drawing";

interface FileItem {
  readonly id: string;
  readonly name: string;
}
interface Topic {
  readonly id: string;
  readonly name: string;
  readonly files: readonly FileItem[];
}
interface Folder {
  readonly id: string;
  readonly name: string;
  readonly topics: readonly Topic[];
}
interface Group {
  readonly id: string;
  readonly name: string;
  readonly folders: readonly Folder[];
}
interface Shared {
  readonly open: ReadonlySet<string>;
  readonly toggle: (id: string) => void;
}
interface State {
  readonly open: ReadonlySet<string>;
}

const GROUPS: readonly Group[] = [
  {
    id: "harbour",
    name: "Harbour",
    folders: [
      {
        id: "north",
        name: "North pier",
        topics: [
          {
            id: "nordlys",
            name: "Nordlys",
            files: [
              { id: "deck", name: "Deck plan" },
              { id: "log", name: "Crew log" },
            ],
          },
          { id: "tern", name: "Tern", files: [{ id: "rig", name: "Sail plan" }] },
        ],
      },
      {
        id: "south",
        name: "South pier",
        topics: [{ id: "gull", name: "Gull", files: [{ id: "berth", name: "Berth note" }] }],
      },
    ],
  },
  {
    id: "yard",
    name: "Boat yard",
    folders: [
      {
        id: "shed",
        name: "Dry shed",
        topics: [{ id: "spars", name: "Spars", files: [{ id: "mast", name: "Mast list" }] }],
      },
    ],
  },
];

const FileRow = ({ id, name }: FileItem): Fill<typeof Drawing, "File"> => ({
  to: `#${id}`,
  says: name,
});
const TopicRow = ({ id, name, files }: Topic, shared: Shared): Fill<typeof Drawing, "Topic"> => ({
  is: shared.open.has(id) ? "open" : null,
  "Open topic": { says: name, onPress: () => shared.toggle(id) },
  File: { ...each(files, FileRow, shared), says: name },
});
const FolderRow = (
  { id, name, topics }: Folder,
  shared: Shared,
): Fill<typeof Drawing, "Folder"> => ({
  is: shared.open.has(id) ? "open" : null,
  "Open folder": { says: name, onPress: () => shared.toggle(id) },
  Topic: { ...each(topics, TopicRow, shared), says: name },
});
const GroupRow = ({ id, name, folders }: Group, shared: Shared): Fill<typeof Drawing, "Group"> => ({
  is: shared.open.has(id) ? "open" : null,
  "Open group": { says: name, onPress: () => shared.toggle(id) },
  Folder: { ...each(folders, FolderRow, shared), says: name },
});

export const app: Screen<State> = {
  start: () => ({ open: new Set() }),
  show: ({ open }, set) => {
    const toggle = (id: string): void =>
      set((now) => {
        const next = new Set(now.open);
        if (next.has(id)) {
          next.delete(id);
        } else {
          next.add(id);
        }
        return { open: next };
      });
    return fill(Drawing, "Files", {
      Group: { ...each(GROUPS, GroupRow, { open, toggle }), says: "Files" },
    });
  },
};
