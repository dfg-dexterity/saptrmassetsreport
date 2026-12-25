// Gera docs/site/reporting-pack.html: o miolo da página /reporting-pack do site (Odoo), a partir do mesmo conteúdo do
// portal (src/portal). Uso: npm run site
import { mkdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { fileURLToPath, pathToFileURL } from "node:url";
import react from "@vitejs/plugin-react";
import { build } from "vite";

const raiz = fileURLToPath(new URL("..", import.meta.url));
const tmp = `${raiz}node_modules/.cache/pagina-site`;

await build({
  root: raiz,
  configFile: false,
  logLevel: "warn",
  plugins: [react()],
  build: { ssr: "scripts/pagina-site.tsx", outDir: tmp, emptyOutDir: true },
});
const { gerarBloco } = await import(pathToFileURL(`${tmp}/pagina-site.js`).href);
mkdirSync(`${raiz}docs/site`, { recursive: true });
writeFileSync(`${raiz}docs/site/reporting-pack.html`, gerarBloco(readFileSync(`${raiz}src/portal/portal.css`, "utf8")));
rmSync(tmp, { recursive: true, force: true });
console.log("docs/site/reporting-pack.html gerado");
