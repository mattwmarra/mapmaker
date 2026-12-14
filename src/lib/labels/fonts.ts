import type { LabelFont } from "$lib/map/document";

// Fonts every Windows install has, so labels look the same on any builder's machine without fetching anything, with
// look-alikes for other systems after them. Families are as CSS writes them, which Pixi reads too.
export const labelFonts: Record<LabelFont, { name: string; family: string }> = {
  serif: { name: "Serif", family: '"Palatino Linotype", "Book Antiqua", Palatino, Georgia, serif' },
  fantasy: { name: "Fantasy", family: "Gabriola, Papyrus, fantasy" },
  handwritten: { name: "Handwritten", family: '"Ink Free", "Segoe Print", "Bradley Hand", cursive' },
  plain: { name: "Plain", family: '"Segoe UI", "Helvetica Neue", Arial, sans-serif' },
};
