// Test fixtures describe child rows with indentation and checkboxes.
const ITEM = /^(\s*)- (?:\[(.)\] )?(.*)$/;

export function parseNote(path, text) {
  const items = [], open = [];   // open: the items this one may be indented under, by indent
  let skip = null;   // the closer of the code block or the comment this line is in

  text.split("\n").forEach((raw, line) => {
    if (skip) {
      if (skip === "-->" ? raw.includes(skip) : raw.trimStart().startsWith(skip)) skip = null;
      return;
    }

    skip = raw.trimStart().match(/^(```|~~~)/)?.[1]
      ?? (raw.startsWith("<!--") && !raw.includes("-->") ? "-->" : null);
    const m = skip ? null : raw.match(ITEM);

    if (!m) { open.length = 0; return; }

    const indent = m[1].length;

    while (open.length && open.at(-1).indent >= indent) open.pop();
    const item = { path, line, raw, text: m[3], status: m[2] ?? null, parent: open.at(-1)?.line };

    items.push(item);
    open.push({ indent, line });
  });

  return items;
}
