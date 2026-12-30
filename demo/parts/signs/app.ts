import { each, type Fill, fill } from "@fitzzero/quickdraw-ui/draw";
import type { Screen, Setter } from "@fitzzero/quickdraw-ui/engine";
import Drawing from "./drawing";

interface Photo {
  readonly id: number;
  readonly says: string;
}
interface State {
  readonly photos: readonly Photo[];
  /** So much has happened since somebody has looked. */
  readonly news: number;
}

const signsOf = ({ news }: State, set: Setter<State>) => ({
  Find: () => undefined,
  News: {
    is: news > 0 ? ("with news" as const) : null,
    onPress: () => set(() => ({ news: 0 })),
    // A sign says nothing to whoever can't see it, and a number alone says little.
    says: news > 0 ? `News, ${news} new` : "News",
  },
  "How many": `${news}`,
  "Add a photo": () =>
    set(({ photos }) => ({ photos: [{ id: photos.length + 1, says: "New" }, ...photos] })),
});

const PhotoRow = ({ says }: Photo): Fill<typeof Drawing, "Photo"> => ({ src: null, says });

export const app: Screen<State> = {
  start: () => ({
    photos: [
      { id: 1, says: "Harbour" },
      { id: 2, says: "Lamp" },
    ],
    news: 3,
  }),
  show: (now, set) =>
    fill(Drawing, "Photos", {
      ...signsOf(now, set),
      Photo: { ...each(now.photos, PhotoRow), says: "Photos" },
    }),
};
