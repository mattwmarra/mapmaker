import { describe, expect, it } from "vitest";
import { createStamp, stampScale } from "./stamp";

describe("stampScale", () => {
  it("makes a 200 px per square asset fill a 256 px map square", () => {
    expect(200 * stampScale(256, 200)).toBe(256);
  });
});

describe("createStamp", () => {
  it("places an untinted, opaque stamp centered on the point", () => {
    const stamp = createStamp("abc.png", { x: 40, y: 80 }, 1.28);

    expect(stamp).toMatchObject({ asset: "abc.png", x: 40, y: 80, scale: 1.28, rotation: 0, tint: "#ffffff", opacity: 1 });
  });

  it("gives every stamp its own id", () => {
    expect(createStamp("a.png", { x: 0, y: 0 }, 1).id).not.toBe(createStamp("a.png", { x: 0, y: 0 }, 1).id);
  });
});
