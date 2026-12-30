import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";
import tailwindcss from "@tailwindcss/vite";
const proxy = { "/api": "http://127.0.0.1:8791" };
export default defineConfig({
  plugins: [react(), tailwindcss()],
  server: { proxy, host: "127.0.0.1" },
  preview: { proxy, host: "127.0.0.1" },
});
