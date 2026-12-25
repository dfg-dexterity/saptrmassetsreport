import { renderToStaticMarkup } from "react-dom/server";
import { ConteudoSite } from "../src/portal/Portal";

const DEMO = "https://reporting-pack.dexterityit.com.br/";
const SITE = "https://www.dexterityit.com.br";

/**
 * Bloco pronto para o "Código incorporado" do Odoo: estilos rp-* (portal.css, recebido como texto) + o miolo do portal,
 * com os links ajustados ao site.
 */
export function gerarBloco(portalCss: string): string {
  const css = portalCss
    .replace(/@import[^;]+;/g, "")
    .replace(/\/\*[\s\S]*?\*\//g, "")
    .replace(/\s+/g, " ")
    .replace(/\s*([{};,])\s*/g, "$1")
    .replace(/;}/g, "}")
    .trim();
  const html = renderToStaticMarkup(<ConteudoSite />)
    .replaceAll('href="./', `href="${DEMO}`)
    .replaceAll(`href="${SITE}/`, 'href="/');
  return `<style>${css}</style>\n${html}\n`;
}
