// Square sizes that divide the map evenly in both directions, so the map is always a whole number of squares.
export function wholeSquareSizes(width: number, height: number, min: number, max: number) {
  const sizes: number[] = [];
  for (let size = min; size <= max; size++) {
    if (width % size === 0 && height % size === 0) sizes.push(size);
  }
  return sizes;
}

// Compares by ratio, so 64 is as near to 32 as 128 is, matching how the size field scrubs.
export function nearestWholeSquareSize(size: number, sizes: number[]) {
  if (sizes.length === 0) return size;
  const distance = (s: number) => Math.abs(Math.log(s / size));
  return sizes.reduce((best, s) => (distance(s) < distance(best) ? s : best));
}
