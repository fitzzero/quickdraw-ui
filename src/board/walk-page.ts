// What an agent reads about walks, below `BOARD_PAGE`.

export const WALK_PAGE = `A walk shows a board step by step. The view goes to what matters, and boxes appear.
One line is one step, among the other lines or below them:

step 1: "What you say there", show Save, look at Toolbar
 words     in quotes. One or two short sentences, and people read them below the picture
 show      what appears with this step: boxes, and arrows as in show Save -> Confirm. Before their step
           they aren't there. What no step shows is there from the beginning
 look at   where the view goes: one box, several with commas, or everything. Without it the view stays,
           and only goes to what appears when one couldn't see it
Everything stays once it has appeared. Only what lies on top or belongs to a state is gone with the next
step, unless that one looks at it. So nothing ever has to be hidden.
A step says no sizes, no places and no times: a phone and a desk each find their own view.

step 3: ...                    says step 3 anew, or adds it at the end
set step 3: look at Save       changes only what it names
add step: ..., after 3         remove step 3           move step 3: after 5
`;
