import {
  button,
  column,
  drawing,
  row,
  screen,
  text,
  title,
  toggle,
} from "@fitzzero/quickdraw-ui/draw";

export default drawing({
  "High scores": screen.wide(390).high(844)({
    Head: row.high(56)({
      Title: title("High scores").rest,
      Order: button("By name"),
    }),
    Runs: column.rest.scrolls({
      Run: row.many.high(48)({
        Place: text("1").example.wide(32).at("left middle"),
        Who: text("Ada").example.at("left middle"),
        Points: text("1,200").example.at("right middle"),
      }),
    }),
    Others: toggle("Others play, too"),
  }),
});
