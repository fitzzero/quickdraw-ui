import {
  box,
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
  Photos: screen.wide(390).high(844)({
    Bar: row({
      Heading: title("Photos").rest,
      Find: button("⌕"),
      News: button.row({
        Bell: text("✉").wide(20).at("middle"),
        "How many": text("3").example.onlyIn("with news"),
      }),
    }),
    Album: column.rest.scrolls({
      Photo: picture.many.high(200),
      Room: box.high(72),
    }),
    "Add a photo": button("+").over("Album").at("bottom right"),
  }),
});
