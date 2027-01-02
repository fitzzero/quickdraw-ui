// The page of the lab itself. It's drawn like any other app: what one can pick at the left, and beside it one part or page in
// all its looks. Those stand in the box "Looks", which this page leaves empty.
import {
  box,
  button,
  column,
  drawing,
  field,
  link,
  row,
  same,
  screen,
  text,
  title,
} from "#draw/index";

export const Lab = drawing({
  Lab: screen.row.wide(1280).high(800)({
    Nav: column.wide(240)({
      Back: link("Back to the app").onlyIn("in an app"),
      Find: field("Find a part or a page"),
      Files: column.rest.scrolls.states({
        some: {
          File: column.many({
            Called: text("frame").example,
            Piece: link.row.many({
              Name: text("Sidebar").example.rest,
              Count: text("9").example.at("right middle"),
            }),
          }),
        },
        none: { None: text("Nothing here is called that.") },
      }),
    }),
    Main: column.rest({
      Head: row.high(52)({
        Title: title("Sidebar").example,
        "This look": text("signed out").example.onlyIn("alone"),
        All: link("All 9 states").example.onlyIn("alone"),
        Room: box.rest,
        "Shown on": button("On 6 pages").example.onlyIn("a part"),
      }),
      Ways: row.high(66).scrolls({
        Way: column.many({
          About: text("Width").example,
          // An app can have more skins than fit beside each other on a phone.
          Choices: row.scrolls({ Choice: link("On a phone").example.many }),
        }),
      }),
      "Asks for": text("E-mail address: email, can be wrong").example.onlyIn("asks"),
      Looks: box.rest,
    }),
    "Its pages": column.wide(260).scrolls.over("Lab").below("Lab.Main.Head.Shown on").at("right")({
      "Its page": link("Your chats").example.many,
    }),
  }),

  "Lab phone": screen.wide(390).high(844)({
    Head: row.high(56)({
      Open: button.row.wide(44).high(44).at("left middle")({ Lines: text("☰").at("middle") }),
      Title: title("Sidebar").example.rest,
      More: button.row.wide(44).high(44).at("right middle")({ Dots: text("⋯").at("middle") }),
    }),
    "One look": row.onlyIn("alone")({
      "This look": text("signed out").example.rest,
      All: link("All 9 states").example,
    }),
    "Asks for": text("E-mail address: email, can be wrong").example.onlyIn("asks"),
    Looks: box.rest,
    Nav: same("Lab.Nav").over("Lab phone").at("left"),
    Choices: column.wide(320).scrolls.over("Lab phone").below("Lab phone.Head.More").at("right")({
      Way: same("Lab.Main.Ways.Way"),
      "Shown on": text("On 6 pages").example.onlyIn("a part"),
      "Its page": link("Your chats").example.many,
    }),
  }),
});
