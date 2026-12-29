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
  "Toy box": screen.wide(390).high(844)({
    All: column.rest.scrolls({
      Head: row({
        Title: title("Toy box").rest,
        Taken: text("2 taken").example,
      }),
      Dog: picture.high(280),
      Toys: column({
        Toy: row.many.high(92)({
          About: column.rest({
            Name: text("Dog").example,
            Parts: text("9 sticks, 14 balls").example,
          }),
          Take: button("Take one").at("right middle"),
        }),
      }),
    }),
    // It crawls over some of the toys, and every press goes through it.
    Crawler: picture.over("Toy box"),
  }),
});
