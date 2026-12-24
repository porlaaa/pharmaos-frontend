import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";
import tailwind from "@tailwindcss/vite";
const server = {
  host: "127.0.0.1",
  port: 5173,
  strictPort: true,
  proxy: { "/api": "http://127.0.0.1:3000" },
};
export default defineConfig({
  plugins: [react(), tailwind()],
  build: {
    rollupOptions: {
      output: {
        manualChunks: {
          react: ["react", "react-dom", "react-router-dom"],
          validation: ["zod", "react-hook-form"],
          network: ["axios", "@tanstack/react-query"],
        },
      },
    },
  },
  server,
  preview: server,
});
