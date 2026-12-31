# Several languages

A drawing has its words in one language. When an app has several, all words in the drawing are [examples](drawing.md#what-a-box-is). Then one can read the page while one draws, and the compiler asks code for each of them. So none is forgotten.

```ts
import { button, drawing, field, row, screen, text, title } from "@fitzzero/quickdraw-ui/draw";

export default drawing({
  Dinner: screen.scrolls({
    Question: title("What do we eat tonight?").example,
    Dish: row.many({
      Name: text("Soup").example.rest,
      "Me too": button("Me too").example,
    }),
    Idea: field("Something else?").example,
  }),
});
```

```ts
import { each, fill, type Filled } from "@fitzzero/quickdraw-ui/draw";
import Drawing from "./drawing";

const english = {
  question: "What do we eat tonight?",
  dishes: "Dishes",
  meToo: "Me too",
  idea: "Something else?",
};
// The compiler says when one is missing here.
const german: typeof english = {
  question: "Was essen wir heute?",
  dishes: "Gerichte",
  meToo: "Ich auch",
  idea: "Etwas anderes?",
};
const isGerman = navigator.language.startsWith("de");
const words = isGerman ? german : english;
document.documentElement.lang = isGerman ? "de" : "en";

type Dish = { id: number; name: string };
type Hands = { vote: (id: number) => void; onType: (text: string) => void };

export function dinner(dishes: Dish[], idea: string, { vote, onType }: Hands): Filled {
  const rows = each(dishes, ({ id, name }) => ({
    Name: name,
    "Me too": { says: words.meToo, onPress: () => vote(id) },
  }));
  return fill(Drawing, "Dinner", {
    Question: words.question,
    Dish: { ...rows, says: words.dishes },
    Idea: { says: words.idea, value: idea, onType },
  });
}
```

- **The names of the boxes stay as they are.** In an app nobody sees them, but whoever can't see the page [hears some of them](accessibility.md#which-name-one-hears). That's why the list has a `says` here, and a button that shows only a sign gets a `called` in the same way.
- **When one can choose the language on the page,** hand `words` on as the third value of `each`. [A row only runs again](code.md#lists) when that is another one, or its item.
- **Other languages need more room.** [The lab](lab.md#what-one-sees) shows each page with its words twice as long.
- **With [several pages](pages.md#all-of-them),** pages that a search engine reads in each language have an address for each of them, such as `"/about"` and `"/de/about"`. For a language that somebody chooses on their device, put `keeps: { language: ["de"] }` with `start: () => ({ language: "en" })` on `pages`: whoever has chosen German sees German words and the German title on the first picture, and whoever hasn't loads nothing extra. If a first visit should follow `navigator.languages`, or set `document.documentElement.lang`, do that in `follow`.
- **A page goes from left to right,** also with Arabic or Hebrew words in it. Give its element no `dir="rtl"`: a button would then be somewhere else than where one sees it.
