import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";
export default defineConfig({
  plugins: [react()],
  worker: { format: "es" },
  build: {
    rollupOptions: {
      input: {
        main: "index.html",
        diagnostics: "diagnostics.html",
        validation: "v3-validation.html",
      },
      output: {
        manualChunks: {
          three: ["three", "@react-three/fiber", "@react-three/drei"],
        },
      },
    },
  },
});
