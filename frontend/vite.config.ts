import { defineConfig, loadEnv } from "vite";
import react from "@vitejs/plugin-react";
import tailwindcss from "@tailwindcss/vite";
export default defineConfig(({ mode }) => {
  const hosted = mode === "hosted";
  const env = loadEnv("hosted", ".", "VITE_");
  const hasHostedConfig = Boolean(
    env.VITE_SUPABASE_URL &&
    env.VITE_SUPABASE_ANON_KEY?.startsWith("sb_publishable_"),
  );
  if (hosted && !hasHostedConfig) {
    throw new Error(
      "Configure hosted Supabase before starting the hosted client.",
    );
  }
  const proxy = {
    "/api": hosted ? "http://127.0.0.1:8792" : "http://127.0.0.1:8791",
  };
  return {
    define: {
      "import.meta.env.VITE_HAS_HOSTED_CONFIG": JSON.stringify(hasHostedConfig),
    },
    plugins: [react(), tailwindcss()],
    server: {
      proxy,
      host: "127.0.0.1",
      strictPort: true,
      port: hosted ? 5174 : 5173,
    },
    preview: { proxy, host: "127.0.0.1" },
  };
});
