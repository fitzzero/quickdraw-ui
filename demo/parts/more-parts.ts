// The other half of the parts to take, kept beside parts.ts so neither file grows past the lint limit.
import type { Part } from "./parts";

export const MORE_PARTS: readonly Part[] = [
  {
    ...{ name: "cards", title: "Cards", takes: ["Recipes.List"] },
    moments: [{ sees: "Potato soup" }, { sees: "Kept Potato soup", presses: ["Keep Potato soup"] }],
  },
  {
    ...{ name: "steps", title: "Step by step", takes: ["Booking.Where", "Booking.Step"] },
    moments: [
      { sees: "Your boat" },
      { sees: "How many nights", presses: ["Next"] },
      { sees: "Where to write", presses: ["Next", "Next"] },
      { sees: "Check your berth", presses: ["Next", "Next", "Next"] },
      { sees: "Berth booked", presses: ["Next", "Next", "Next", "Book it"] },
    ],
  },
  {
    ...{ name: "where", title: "Where one is", takes: ["Deck.Nav"] },
    moments: [
      { sees: "Wooden sloop at berth 4." },
      { sees: "Four bunks and a map table.", presses: ["Cabin"] },
      { sees: "Two piers and ten boats.", presses: ["Harbour"] },
    ],
  },
  {
    ...{ name: "pages", title: "The pages of a list", takes: ["Boats.Nav", "Boats phone.Nav"] },
    moments: [
      { sees: "Boat 1" },
      { sees: "Boat 4", presses: ["2"], on: "desk" },
      { sees: "Boat 10", presses: ["Next page", "Next page", "Next page"] },
      { sees: "Boat 58", presses: ["20"], on: "desk" },
    ],
  },
  {
    ...{ name: "more", title: "Show more", takes: ["Log.List"] },
    moments: [
      { sees: "08:15 · North gate opened" },
      { sees: "One moment…", presses: ["Show more"], server: "slow" },
      { sees: "11:05 · Fuel dock opened", presses: ["Show more"] },
      { sees: "15:10 · Buoy lamp checked", presses: ["Show more", "Show more"] },
      { sees: "More couldn't come. Try again.", presses: ["Show more"], server: "down" },
    ],
  },
  {
    ...{ name: "folders", title: "Folders", takes: ["Files.Tree"] },
    moments: [
      { sees: "Harbour" },
      { sees: "North pier", presses: ["Harbour"] },
      { sees: "Deck plan", presses: ["Harbour", "North pier", "Nordlys"] },
    ],
  },
  {
    ...{ name: "bar", title: "The lower bar of a phone", takes: ["Harbour.Nav"] },
    moments: [
      { sees: "Ten boats are tied up tonight." },
      { sees: "North gate opened at eight.", presses: ["Log"] },
      { sees: "Two free berths by the sea wall.", presses: ["Map"] },
    ],
  },
  {
    ...{ name: "timeline", title: "What happened when", takes: ["History.Log"] },
    moments: [{ sees: "Nordlys tied up" }, { sees: "18:00", presses: ["Gate closed"] }],
  },
  {
    ...{ name: "code", title: "Lines of code", takes: ["Guide.Sample"] },
    moments: [{ sees: "Terminal" }, { sees: "Copied", presses: ["Copy"] }],
  },
  {
    ...{ name: "photos", title: "Photos", takes: ["Album.Grid", "Album.Viewer"] },
    moments: [
      { sees: "North pier" },
      { sees: "1 of 4", presses: ["North pier"] },
      { sees: "2 of 4", presses: ["North pier", "Next photo"] },
      { sees: "4 of 4", presses: ["North pier", "Next photo", "Next photo", "Next photo"] },
    ],
  },
  {
    ...{
      name: "words",
      title: "Small words",
      takes: ["Boats.Filters", "Boats.Chosen", "Boats.List"],
    },
    moments: [
      { sees: "Boats ✕" },
      { sees: "Wood ✕", presses: ["Wood"] },
      { sees: "Dory", presses: ["All"] },
    ],
  },
  {
    ...{ name: "faces", title: "Faces in a row", takes: ["Crew.Who"] },
    moments: [{ sees: "and 2 more" }, { sees: "and 3 more", presses: ["Join watch"] }],
  },
  {
    ...{ name: "change", title: "A number with its change", takes: ["Today.Tiles"] },
    moments: [
      { sees: "6 more than yesterday" },
      { sees: "3 less than a week ago", presses: ["A week ago"] },
    ],
  },
  {
    ...{ name: "find", title: "Find anything", takes: ["Harbour.Jump"] },
    moments: [
      { sees: "Ten boats, two free berths." },
      { sees: "Go to", presses: ["Find"] },
      { sees: "Open until six this evening.", presses: ["Find"], types: "Fuel" },
    ],
  },
];
