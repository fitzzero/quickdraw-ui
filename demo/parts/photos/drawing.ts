import {
  button,
  column,
  drawing,
  picture,
  row,
  screen,
  text,
  title,
} from "@fitzzero/quickdraw-ui/draw";

export default drawing({
  Album: screen.wide(1280).high(800)({
    Heading: title("Harbour photos"),
    Grid: row.wraps.rest.scrolls({
      Photo: column.rest.many.wide(220).to("Viewer", "opens")({
        Shot: picture.high(140),
        Caption: text("North pier").example,
      }),
    }),
    Viewer: column.wide(300).over("Album").at("middle")({
      Large: picture.wide(240).high(180).at("middle"),
      About: title("North pier").example,
      Turn: row({
        Before: button("‹").onlyIn("before"),
        Where: text("1 of 4").example.rest,
        After: button("›").onlyIn("after"),
        Close: button("Close").to("Viewer", "closes"),
      }),
    }),
  }),
});
