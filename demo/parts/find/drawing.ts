import {
  button,
  choice,
  column,
  drawing,
  row,
  screen,
  text,
  title,
} from "@fitzzero/quickdraw-ui/draw";

export default drawing({
  Harbour: screen.wide(390).high(844)({
    Bar: row({
      Heading: title("Harbour").rest,
      Open: button("Find").to("Jump", "opens"),
    }),
    Main: column.rest({
      Place: title("North pier").example,
      About: text("Ten boats, two free berths.").example,
    }),
    Jump: column.wide(320).over("Harbour").at("middle")({
      Ask: title("Go to"),
      Where: choice("Type a place").takes("search"),
      Cancel: button("Cancel").at("right").to("Jump", "closes"),
    }),
  }),
});
