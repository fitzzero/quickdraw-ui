import {
  box,
  button,
  choice,
  drawing,
  field,
  link,
  row,
  screen,
  text,
  tick,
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
    About: field("A few words about you").lines(2),
    "Size label": text("Shirt size").for("Size"),
    Size: choice("Choose a size"),
    Berth: choice("Choose a berth").disabled,
    Open: row({
      Fit: choice("Slim", "Loose").row,
      Extras: choice("Bag", "Tag").row.several,
    }),
    Ticks: row({
      Packed: tick("Packed").on,
      Terms: tick("Terms"),
      Locked: tick("Locked").on.disabled,
    }),
    Rest: box.rest,
    Menu: row({
      Home: link("Home"),
      You: link("You").on,
      Shop: link("Shop").disabled,
    }),
  }),
});
