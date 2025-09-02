import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";
import path from "path";

// Полностью рабочая конфигурация для Vite + React (JSX) + алиас "@"
export default defineConfig({
  plugins: [react()],
  resolve: {
    alias: {
      "@": path.resolve(__dirname, "./src"),
    },
  },
  server: {
    port: 5173,
    open: false,
  },
});
