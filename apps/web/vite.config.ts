import { defineConfig } from "vite";

export default defineConfig({
  base: "./",
  build: { target: "es2022", sourcemap: false },
  define: { __APP_VERSION__: JSON.stringify(process.env.npm_package_version ?? "dev") },
});
