import path from "node:path";
import react from "@vitejs/plugin-react";
import { defineConfig } from "vite";

export default defineConfig({
  root: path.resolve(__dirname, "studio"),
  base: "./",
  plugins: [react()],
  publicDir: path.resolve(__dirname, "studio/public"),
  resolve: {
    alias: {
      "@engine": path.resolve(__dirname, "src"),
    },
  },
  server: {
    fs: {
      allow: [path.resolve(__dirname)],
    },
  },
  build: {
    outDir: path.resolve(__dirname, "dist/studio"),
    emptyOutDir: true,
    sourcemap: false,
    target: "es2022",
  },
});
