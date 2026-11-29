// Replace the line for the given date or append it, keeping the rest of the journal text.
export function dayLine(text, pattern, date, line) {
  const lines = text.trimEnd().split("\n");
  const index = lines.findIndex(s => s.trim().match(pattern)?.[1] === date);

  if (index >= 0) lines[index] = line;
  else if (lines.length === 1 && !lines[0]) lines[0] = line;
  else lines.push(line);
  return lines.join("\n") + "\n";
}
