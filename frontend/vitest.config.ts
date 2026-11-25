import { defineConfig } from "vitest/config";
import react from "@vitejs/plugin-react-swc";
import path from "path";

export default defineConfig({
  plugins: [react()],
  test: {
    environment: "jsdom",
    globals: true,
    setupFiles: ["./src/test/setup.ts"],
    include: ["src/**/*.{test,spec}.{ts,tsx}"],
    // A local .env.local used for manual API testing must not change the mode
    // asserted by the suite; individual tests opt into `api` with vi.stubEnv.
    env: { VITE_AUTH_MODE: "demo" },
  },
  resolve: {
    alias: { "@": path.resolve(__dirname, "./src") },
  },
});
