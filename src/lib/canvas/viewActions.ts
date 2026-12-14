import type { Action } from "$lib/actions/action";

// Ctrl with plus, minus and zero zoom the map the way they zoom a page, which the webview would otherwise do.
export function viewActions(zoom: (step: 1 | -1) => void, fit: () => void, pan: (held: boolean) => void): Action[] {
  const view = (id: string, label: string, keys: string[], run: () => void): Action => ({
    id: `view.${id}`,
    label,
    group: "View",
    scopes: ["global"],
    keys,
    run,
  });
  return [
    { ...view("zoomIn", "Zoom In", ["Ctrl+Equal", "Ctrl+Shift+Equal", "Ctrl+NumpadAdd"], () => zoom(1)), repeat: true },
    { ...view("zoomOut", "Zoom Out", ["Ctrl+Minus", "Ctrl+NumpadSubtract"], () => zoom(-1)), repeat: true },
    view("fit", "Fit to Window", ["Ctrl+Digit0", "Ctrl+Numpad0"], fit),
    {
      ...view("pan", "Pan", ["Space"], () => {}),
      hold: { press: () => pan(true), release: () => pan(false) },
    },
  ];
}
