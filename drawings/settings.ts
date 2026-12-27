import {
  box,
  button,
  drawing,
  field,
  link,
  row,
  screen,
  text,
  title,
  toggle,
} from "@fitzzero/quickdraw-ui/draw";

export default drawing({
  Settings: screen.wide(390).high(844)({
    Tabs: row({
      Mine: button("Mine").on,
      Team: button("Team"),
      Bills: button("Bills").disabled,
    }),
    Sounds: title("Sounds"),
    Mute: toggle("Mute").on,
    Loud: toggle("Louder at night"),
    Buzz: toggle("Buzz").on.disabled,
    Blink: toggle("Blink").disabled,
    Name: row({
      Hint: text("For owners only"),
      Team: field("Team name").rest.disabled,
    }),
    About: field("A few words about you").lines(4),
    Rest: box.rest,
    Menu: row({
      Home: link("Home"),
      You: link("You").on,
      Shop: link("Shop").disabled,
    }),
  }),
});
