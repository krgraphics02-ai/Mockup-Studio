import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";

// En local, `vite` sert le front. Pour que /api/render réponde, lance `vercel dev`
// (qui sert front + serverless sur le même port). Ce proxy permet aussi de faire
// tourner `vite` sur 5173 et `vercel dev` sur 3000 en parallèle si tu préfères.
export default defineConfig({
  plugins: [react()],
  server: {
    proxy: {
      "/api": "http://localhost:3000",
    },
  },
});
