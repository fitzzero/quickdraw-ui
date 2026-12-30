import {
  button,
  column,
  drawing,
  link,
  picture,
  row,
  same,
  screen,
  text,
  title,
} from "@fitzzero/quickdraw-ui/draw";

export default drawing({
  Ships: screen.row.wide(1280).high(800)({
    Sidebar: column.wide(240)({
      Brand: text("Harbour"),
      Nav: column.rest.scrolls({
        Ships: link("Ships"),
        Cargo: link("Cargo"),
        People: link("People"),
      }),
      Me: button.row.to(
        "Ships.My menu",
        "opens",
      )({
        Face: picture.wide(36).high(36),
        "My name": text("Ada Moss").example.at("left middle"),
      }),
    }),
    Page: column.rest({
      Header: row.high(56)({
        Where: title("Ships").example.rest,
        New: button("New ship").at("right middle"),
      }),
      Main: column.rest.scrolls({
        Words: text("Here stands what this page is about.").example,
      }),
    }),
    "My menu": column.wide(200).over("Ships").above("Me")({
      Account: link("Account"),
      Leave: button("Sign out").to("Ships.My menu", "closes"),
    }),
  }),

  "Ships phone": screen.wide(390).high(844)({
    Header: row.high(56)({
      "Open menu": button("☰").to("Ships phone.Sidebar", "opens"),
      Where: title("Ships").example.rest,
      New: button("+"),
    }),
    Main: same("Ships.Main"),
    Sidebar: same("Ships.Sidebar").over("Ships phone").at("left"),
    "My menu": same("Ships.My menu"),
  }),
});
