const isWordStart = (text: string, at: number) => at === 0 || !/[\p{L}\p{N}]/u.test(text[at - 1]);

// Where the letter next matches, preferring the start of a word over the middle of one, so "si" finds the "S" and
// "I" of "Select Inside" rather than stopping at the "i" of "Select". A run already going keeps going.
function nextMatch(text: string, letter: string, from: number) {
  if (text[from] === letter) return from;
  for (let at = from; at < text.length; at++) if (text[at] === letter && isWordStart(text, at)) return at;
  return text.indexOf(letter, from);
}

// How well the query's letters match the text in order, or null when they don't. Runs of letters and letters that
// start a word count for more, and shorter text wins a tie, so "zi" puts "Zoom In" ahead of "Resize Image".
export function fuzzyScore(query: string, text: string) {
  const letters = query.toLowerCase().replace(/\s+/g, "");
  const lower = text.toLowerCase();
  let score = 0;
  let run = 0;
  let at = -1;
  for (const letter of letters) {
    const next = nextMatch(lower, letter, at + 1);
    if (next === -1) return null;
    run = next === at + 1 ? run + 1 : 0;
    score += 1 + run * 2 + (isWordStart(lower, next) ? 3 : 0);
    at = next;
  }
  return score - lower.length / 100;
}
