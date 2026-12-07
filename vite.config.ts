/// <reference types="vitest/config" />
import { moduleSettingsPlugin } from "./scripts/dev/moduleSettingsPlugin.ts";
import react from "@vitejs/plugin-react";
import { resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { defineConfig } from "vite";

const ROOT_DIRECTORY = fileURLToPath(new URL(".", import.meta.url));

export default defineConfig({
  // Relative base so the built assets resolve correctly at a GitHub Pages
  // repository subpath (https://<owner>.github.io/<repo>/) without hardcoding
  // the repository name here.
  base: "./",
  plugins: [react(), moduleSettingsPlugin()],
  build: {
    outDir: "dist",
    emptyOutDir: true,
    rollupOptions: {
      input: {
        index: resolve(ROOT_DIRECTORY, "index.html"),
        showcase: resolve(ROOT_DIRECTORY, "showcase.html"),
        course: resolve(ROOT_DIRECTORY, "course.html"),
      },
    },
  },
  optimizeDeps: {
    entries: ["index.html", "showcase.html", "course.html"],
  },
  test: {
    // Course assembly takes 2-3s per test; the default 5s fails while physics suites share the CPU.
    testTimeout: 15_000,
  },
});
