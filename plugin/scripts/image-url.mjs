import { readFileSync } from "node:fs";
import { extname } from "node:path";
import { SassString } from "sass";

// The phone receives only the built plugin. Keep images inside its stylesheets.
export const imageFunctions = {
  "image-url($file)"([file]) {
    const path = new URL("../assets/" + file.assertString("file").text, import.meta.url);
    const extension = extname(path.pathname).slice(1);
    const type = extension === "svg" ? "svg+xml" : extension;
    return new SassString(`url("data:image/${type};base64,${readFileSync(path, "base64")}")`, { quotes: false });
  },
};
