import { describe, expect, it } from "vitest";
import { drawAsset, sourceFor, type Pick } from "./pick";

const pick: Pick = {
  groupId: "trees",
  assets: [
    { path: "oak.png", pixelsPerCell: 256, weight: 3 },
    { path: "pine.png", pixelsPerCell: 256, weight: 1 },
  ],
};

describe("drawAsset", () => {
  it("draws each asset in proportion to its weight", () => {
    expect(drawAsset(pick, () => 0).path).toBe("oak.png");
    expect(drawAsset(pick, () => 0.74).path).toBe("oak.png");
    expect(drawAsset(pick, () => 0.75).path).toBe("pine.png");
    expect(drawAsset(pick, () => 0.99).path).toBe("pine.png");
  });
});

describe("sourceFor", () => {
  const sources = [
    { path: "C:\\assets\\forest", pixelsPerCell: 256, folderKinds: {}, excluded: false, excludedFolders: [] },
    { path: "C:\\assets\\forest-extra", pixelsPerCell: 128, folderKinds: {}, excluded: false, excludedFolders: [] },
  ];

  it("finds the library folder an asset lives in", () => {
    expect(sourceFor("C:\\assets\\forest-extra\\fern.png", sources)?.pixelsPerCell).toBe(128);
    expect(sourceFor("C:\\assets\\forest\\trees\\oak.png", sources)?.pixelsPerCell).toBe(256);
  });

  it("matches paths that spell the folder with forward slashes", () => {
    expect(sourceFor("C:/assets/forest\\trees\\oak.png", sources)?.pixelsPerCell).toBe(256);
  });

  it("finds nothing once the folder is gone from the library", () => {
    expect(sourceFor("D:\\elsewhere\\oak.png", sources)).toBeUndefined();
  });
});
