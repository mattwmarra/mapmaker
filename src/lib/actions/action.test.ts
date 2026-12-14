import { describe, expect, it } from "vitest";
import { menuItem, offered, overlaps, steppedTool, type Action } from "./action";
import { actions } from "./actions.svelte";

function action(id: string, scopes: string[], more: Partial<Action> = {}): Action {
  return { id, label: id, group: "Test", scopes, run: () => {}, ...more };
}

describe("overlaps", () => {
  it("counts global as overlapping every scope", () => {
    expect(overlaps(action("a", ["global"]), action("b", ["structure.floor"]))).toBe(true);
  });

  it("lets two modes share a key", () => {
    expect(overlaps(action("a", ["paint"]), action("b", ["light"]))).toBe(false);
  });

  it("puts a tool inside its mode but not inside a mode with a longer name", () => {
    expect(overlaps(action("a", ["structure"]), action("b", ["structure.floor"]))).toBe(true);
    expect(overlaps(action("a", ["place"]), action("b", ["placement"]))).toBe(false);
    expect(overlaps(action("a", ["place.placing"]), action("b", ["place.selecting"]))).toBe(false);
  });

  it("checks every scope of each", () => {
    expect(overlaps(action("a", ["paint", "structure.floor"]), action("b", ["structure"]))).toBe(true);
  });
});

describe("offered", () => {
  it("offers an action only in the scopes it lists", () => {
    const floorBrush = action("a", ["structure.floor"]);

    expect(offered(floorBrush, ["global", "structure", "structure.floor"])).toBe(true);
    expect(offered(floorBrush, ["global", "structure", "structure.room"])).toBe(false);
  });

  it("holds back a disabled action", () => {
    expect(offered(action("a", ["global"], { enabled: () => false }), ["global"])).toBe(false);
  });
});

describe("steppedTool", () => {
  function paintTools(active: string | null) {
    const tools = ["brush", "rectangle", "ellipse"].map((id) => action(id, ["paint"], { active: () => id === active }));
    const paint = action("mode.paint", ["global"], { tools: tools.map((t) => t.id) });
    return { paint, all: [paint, ...tools] };
  }

  it("steps to the next tool and wraps around", () => {
    const rectangle = paintTools("rectangle");
    const ellipse = paintTools("ellipse");
    expect(steppedTool(rectangle.paint, rectangle.all, 1)?.id).toBe("ellipse");
    expect(steppedTool(ellipse.paint, ellipse.all, 1)?.id).toBe("brush");
  });

  it("steps back with Shift", () => {
    const { paint, all } = paintTools("brush");
    expect(steppedTool(paint, all, -1)?.id).toBe("ellipse");
  });

  it("starts from the first tool, or the last going back, when none is active", () => {
    const { paint, all } = paintTools(null);
    expect(steppedTool(paint, all, 1)?.id).toBe("brush");
    expect(steppedTool(paint, all, -1)?.id).toBe("ellipse");
  });

  it("skips disabled tools", () => {
    const { paint, all } = paintTools("brush");
    all[2].enabled = () => false;
    expect(steppedTool(paint, all, 1)?.id).toBe("ellipse");
  });
});

describe("menuItem", () => {
  it("shows the key, the current mode checked and a disabled action greyed", () => {
    const save = action("map.save", ["global"], { active: () => true, enabled: () => false });

    expect(menuItem(save, "Ctrl+S")).toMatchObject({ label: "map.save", shortcut: "Ctrl+S", checked: true, disabled: true });
  });
});

describe("actions", () => {
  it("takes away only the actions one feature registered", () => {
    const unregisterLight = actions.register([action("light.circle", ["light"])]);
    const unregisterPaint = actions.register([action("paint.brush", ["paint"])]);

    unregisterLight();

    expect(actions.all.map((a) => a.id)).toEqual(["paint.brush"]);
    unregisterPaint();
  });
});
