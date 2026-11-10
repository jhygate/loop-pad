import { defineConfig } from "vite";
import { fileURLToPath } from "node:url";

export default defineConfig({
  base: "./",
  resolve: {
    alias: { "@": fileURLToPath(new URL("./src", import.meta.url)) },
  },
  server: { port: 8009 },
  build: {
    rollupOptions: {
      input: {
        main: "index.html",
        architecture: "architecture.html",
      },
    },
  },
});
