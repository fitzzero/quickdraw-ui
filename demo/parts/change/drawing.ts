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
  Today: screen.wide(390).high(844)({
    Head: row({
      Heading: title("Today").rest,
      Compare: button("A week ago"),
    }),
    Tiles: column.many({
      Label: text("Boats in port").example,
      Amount: title("42").example,
      Delta: row({
        Dot: picture.wide(12).high(12).at("left middle"),
        Words: text("6 more than yesterday").example,
      }),
    }),
  }),
});
