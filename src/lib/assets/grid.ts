// Only rows near the viewport are rendered, so a folder of thousands of assets costs the same as a folder of fifty.
export function visibleRows(scrollTop: number, viewportHeight: number, rowHeight: number, rowCount: number, overscan = 2) {
  return {
    first: Math.max(0, Math.floor(scrollTop / rowHeight) - overscan),
    last: Math.min(rowCount, Math.ceil((scrollTop + viewportHeight) / rowHeight) + overscan),
  };
}
