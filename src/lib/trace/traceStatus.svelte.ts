export type TraceTool = "align" | "match";

// Shared by the header popup and the canvas. While a tool is set, it takes over the canvas from the mode's own tool.
export const traceStatus = $state({ tool: null as TraceTool | null, missing: false });
