import { each, type Fill, fill } from "@fitzzero/quickdraw-ui/draw";
import type { Screen, Setter } from "@fitzzero/quickdraw-ui/engine";
import Drawing from "./drawing";

interface Photo {
  readonly id: number;
  readonly caption: string;
  readonly isLast: boolean;
}
interface State {
  readonly photos: readonly Photo[];
  readonly open: number | null;
}

function showPhoto(set: Setter<State>, id: number): void {
  set(({ photos }) => {
    const was = photos.find(({ isLast }) => isLast)?.id ?? null;
    return {
      open: id,
      ...(was === id ? {} : { photos: photos.map((one) => ({ ...one, isLast: one.id === id })) }),
    };
  });
}

const PhotoRow = ({ id, caption, isLast }: Photo, set: Setter<State>) => ({
  Shot: { src: null, letter: caption },
  Caption: caption,
  on: isLast,
  onPress: () => showPhoto(set, id),
});

function viewerOf(
  { photos, open }: State,
  set: Setter<State>,
): Fill<typeof Drawing, "Album.Viewer"> | null {
  const at = photos.findIndex(({ id }) => id === open);
  const photo = photos[at];
  if (!photo) {
    return null;
  }
  const before = photos[at - 1];
  const after = photos[at + 1];
  const close = (): void => set(() => ({ open: null }));
  return {
    Turn: [...(before ? ["before" as const] : []), ...(after ? ["after" as const] : [])],
    Large: { src: null, says: photo.caption },
    About: photo.caption,
    Before: { onPress: before ? () => showPhoto(set, before.id) : null, called: "Previous photo" },
    Where: `${at + 1} of ${photos.length}`,
    After: { onPress: after ? () => showPhoto(set, after.id) : null, called: "Next photo" },
    Close: close,
    onClose: close,
  };
}

export const app: Screen<State> = {
  start: () => ({
    photos: [
      { id: 1, caption: "North pier", isLast: false },
      { id: 2, caption: "Fuel dock", isLast: false },
      { id: 3, caption: "Sea wall", isLast: false },
      { id: 4, caption: "Dry shed", isLast: false },
    ],
    open: null,
  }),
  show: (now, set) =>
    fill(Drawing, "Album", {
      Photo: { ...each(now.photos, PhotoRow, set), says: "Harbour photos" },
      Viewer: viewerOf(now, set),
    }),
};
