import { readFileSync } from "node:fs";
import { extname } from "node:path";
import { SassString } from "sass";

const types = { ".svg": "image/svg+xml", ".woff2": "font/woff2" };

// The phone receives only the built plugin. Keep images and fonts inside its stylesheets.
export const assetFunctions = {
  "asset-url($file)"([file]) {
    const path = new URL("../assets/" + file.assertString("file").text, import.meta.url);
    const extension = extname(path.pathname);
    const type = types[extension] ?? `image/${extension.slice(1)}`;
    return new SassString(`url("data:${type};base64,${readFileSync(path, "base64")}")`, { quotes: false });
  },
};
