import { defineConfig } from "vite";
import tailwindcss from "@tailwindcss/vite";
import react from "@vitejs/plugin-react";
import { viteSingleFile } from "vite-plugin-singlefile";

// Três produtos vendidos separadamente, cada um com a sua página, mais o portal que os apresenta:
//   index.html       → Portal do Reporting Pack (os três produtos, destaques dos relatórios e cadastro de acesso)
//   aplicacoes.html  → Aplicações Financeiras
//   captacoes.html   → Captações Financeiras
//   derivativos.html → Derivativos
// base "./" + HashRouter: o build em dist/ funciona em qualquer subpasta do site (ou dentro de um <iframe>).
// `npm run build:single` gera dist-single/aplicacoes.html, captacoes.html e derivativos.html, cada um um único
// arquivo com JS, CSS e fontes embutidos.
export default defineConfig(({ mode }) => {
  const single = mode.startsWith("single-");
  const pagina = `${mode.replace("single-", "")}.html`;
  return {
    base: "./",
    plugins: [react(), tailwindcss(), ...(single ? [viteSingleFile()] : [])],
    build: single
      ? {
          outDir: "dist-single",
          emptyOutDir: mode === "single-aplicacoes",
          chunkSizeWarningLimit: 4000,
          rollupOptions: { input: pagina },
        }
      : {
          chunkSizeWarningLimit: 900,
          rollupOptions: {
            input: { portal: "index.html", aplicacoes: "aplicacoes.html", captacoes: "captacoes.html", derivativos: "derivativos.html" },
            output: {
              manualChunks: {
                react: ["react", "react-dom", "react-router"],
                charts: ["recharts"],
              },
            },
          },
        },
  };
});
