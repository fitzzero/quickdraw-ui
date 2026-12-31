import {
  button,
  choice,
  column,
  drawing,
  field,
  link,
  picture,
  row,
  same,
  screen,
  text,
  title,
  toggle,
} from "@fitzzero/quickdraw-ui/draw";

/** All pages have this. */
export const barDrawn = row({ Dishes: link("All"), About: link("Us"), Days: link("Days") });

export default drawing({
  Bar: barDrawn,
  "All dishes": screen({
    Bar: same("Bar"),
    Question: title("What do we eat tonight?").example,
    Find: field("Find a dish"),
    Idea: field("Another idea"),
    Which: column({
      Kind: choice("Any kind"),
      "Quick label": text("Only what is there soon").for("Quick"),
      Quick: toggle("Quick ones"),
    }),
    Dishes: column.rest.scrolls({
      Dish: row.many({
        Name: link("Soup").example,
        Votes: text("1").example,
        Vote: button("Vote"),
      }),
    }),
  }),
  "All dishes wide": screen.row({
    Side: column.wide(300)({
      Bar: same("Bar"),
      Find: same("All dishes.Find"),
      Idea: same("All dishes.Idea"),
      Which: same("All dishes.Which"),
    }),
    Main: column.rest({
      Question: same("All dishes.Question"),
      Dishes: same("All dishes.Dishes"),
    }),
  }),
  "One dish": screen({
    Bar: same("Bar"),
    Name: title("Dish 1").example,
    Look: row({ Photo: picture.wide(40).high(40), Order: link("Order it") }),
    Called: field("Its name"),
    Own: link("Only this one"),
    Eat: button("Eat it"),
    Eaten: text("1 has been eaten 0 times").example,
    More: button("More"),
    Note: field("A note"),
    Noted: text("Nothing").example,
    Taste: text("Is it too salty?").example,
    Say: field("Say something").linesUpTo(4),
    Said: text("Nothing").example,
    Options: column.over("One dish").below("More")({
      Freeze: button("Freeze it"),
      Share: button("Share it"),
    }),
  }),
  "The next days": screen({
    Bar: same("Bar"),
    Late: row.states({ late: { Says: text("It's late already") } }),
    Early: row.states({ early: { Says: text("It's still early") } }),
    Day: row.many({ Called: text("Monday").example, Cook: button("Cook") }),
    Cooks: text("Nobody cooks").example,
    Hours: row.scrolls({ Hour: text("12:00").example.many }),
    Wishes: column.rest.scrolls({
      Wish: column.many({
        For: text("Monday").example,
        What: field("A wish"),
        Meal: choice("Any meal"),
      }),
    }),
  }),
  "About us": screen({ Bar: same("Bar"), Hungry: title("We are hungry").example }),
  "Not found": screen({ Bar: same("Bar"), Sorry: title("There is nothing here") }),
});
