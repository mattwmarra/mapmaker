import { describe, expect, it } from "vitest";
import { ItemViews } from "./itemViews";

function tracked() {
  const destroyed: string[] = [];
  const views = new ItemViews<{ id: string; destroy(): void }>();
  const take = (id: string) => views.take(id, () => ({ id, destroy: () => destroyed.push(id) }));
  return { views, take, destroyed };
}

describe("ItemViews", () => {
  it("keeps an item's view from one sync to the next", () => {
    const { views, take } = tracked();
    const first = take("oak");
    views.dropUntaken();

    expect(take("oak")).toBe(first);
  });

  it("destroys the views of items a sync did not take", () => {
    const { views, take, destroyed } = tracked();
    take("oak");
    take("pine");
    views.dropUntaken();

    take("oak");
    views.dropUntaken();

    expect(destroyed).toEqual(["pine"]);
    expect(views.get("pine")).toBeUndefined();
  });
});
