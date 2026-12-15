import { defineConfig, type Plugin } from "vite";
import { fileURLToPath } from "node:url";
import { createHash } from "node:crypto";
import { readdirSync, readFileSync, statSync, writeFileSync } from "node:fs";
import { join } from "node:path";

/**
 * Writes sw.js at build time: it lists every built file so the app works offline, and carries a hash of
 * all of them, so any change (code, styles, help text) produces a new service worker and the update message.
 */
function serviceWorker(): Plugin {
  return {
    name: "einvoice-service-worker",
    apply: "build",
    writeBundle(options) {
      const dir = options.dir!;
      const files = (readdirSync(dir, { recursive: true }) as string[])
        .map((f) => f.split("\\").join("/"))
        .filter((f) => f !== "sw.js" && statSync(join(dir, f)).isFile())
        .sort();
      const hash = createHash("sha256");
      for (const f of files) hash.update(f).update(readFileSync(join(dir, f)));
      const urls = files.map((f) => "./" + f.replace(/index\.html$/, ""));
      const source = readFileSync(fileURLToPath(new URL("./src/sw.template.js", import.meta.url)), "utf8")
        .replace("__BUILD__", JSON.stringify(hash.digest("hex").slice(0, 12)))
        .replace("__URLS__", JSON.stringify(urls));
      writeFileSync(join(dir, "sw.js"), source);
    },
  };
}

export default defineConfig({
  base: "./",
  plugins: [serviceWorker()],
  build: {
    target: "es2022",
    sourcemap: false,
    // Never inline files as data: URLs. The CSP (connect-src 'self') blocks fetching them, e.g. the PDF colour profile.
    assetsInlineLimit: 0,
    rollupOptions: {
      input: {
        main: fileURLToPath(new URL("./index.html", import.meta.url)),
        help: fileURLToPath(new URL("./help/index.html", import.meta.url)),
      },
    },
  },
  define: { __APP_VERSION__: JSON.stringify(process.env.npm_package_version ?? "dev") },
});
