export interface Point {
  x: number;
  y: number;
}

export interface Viewport {
  x: number;
  y: number;
  zoom: number;
}

const MIN_ZOOM = 0.05;
const MAX_ZOOM = 8;

export function screenToWorld(view: Viewport, screen: Point): Point {
  return {
    x: (screen.x - view.x) / view.zoom,
    y: (screen.y - view.y) / view.zoom,
  };
}

// Keeps the world point under the cursor fixed, so zooming feels anchored to the mouse.
export function zoomAt(view: Viewport, screen: Point, factor: number): Viewport {
  const zoom = Math.min(MAX_ZOOM, Math.max(MIN_ZOOM, view.zoom * factor));
  const anchor = screenToWorld(view, screen);
  return {
    x: screen.x - anchor.x * zoom,
    y: screen.y - anchor.y * zoom,
    zoom,
  };
}

export function fitToScreen(width: number, height: number, screenWidth: number, screenHeight: number): Viewport {
  const margin = 0.9;
  const zoom = Math.min((screenWidth / width) * margin, (screenHeight / height) * margin);
  return {
    x: (screenWidth - width * zoom) / 2,
    y: (screenHeight - height * zoom) / 2,
    zoom,
  };
}
