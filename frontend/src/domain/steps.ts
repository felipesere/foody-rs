// A list marker at the start of a line: "1." / "2)" / "3:", "Step 4" (with an
// optional separator), or a bullet. It must be followed by whitespace (or end
// the line) so quantities like "1.5 cups" or "10-15 minutes" are left alone.
const MARKER = /^\s*(?:step\s*\d+\s*[.):-]?|\d+[.):]|[-*•])(?=\s|$)\s*/i;

const hasMarker = (line: string) => MARKER.test(line);

/**
 * Splits pasted instructions into separate steps:
 * - numbered or bulleted lists: one step per marker, continuation lines join it
 * - otherwise, paragraphs separated by blank lines
 * - otherwise, one step per line
 * List markers are stripped and wrapped lines within a step are joined.
 */
export function splitSteps(text: string): string[] {
  const normalized = text.replace(/\r\n?/g, "\n");
  const lines = normalized.split("\n");
  let chunks: string[][];

  if (lines.filter(hasMarker).length >= 2) {
    chunks = [];
    for (const line of lines) {
      if (line.trim() === "") {
        continue;
      }
      if (hasMarker(line) || chunks.length === 0) {
        chunks.push([line]);
      } else {
        chunks[chunks.length - 1].push(line);
      }
    }
  } else if (/\n\s*\n/.test(normalized)) {
    chunks = [[]];
    for (const line of lines) {
      if (line.trim() === "") {
        chunks.push([]);
      } else {
        chunks[chunks.length - 1].push(line);
      }
    }
  } else {
    chunks = lines.map((line) => [line]);
  }

  return chunks
    .map((chunk) =>
      chunk
        .map((line, i) => (i === 0 ? line.replace(MARKER, "") : line).trim())
        .filter((line) => line !== "")
        .join(" "),
    )
    .filter((step) => step !== "");
}
