/**
 * Cadastro de acesso às demos do Reporting Pack.
 *
 * O visitante informa o e-mail uma vez e o acesso vale para as três demos neste navegador (localStorage). O cadastro
 * vira um lead no CRM da Dexterity pelo formulário público do site (Odoo, `/website/form/crm.lead`), o mesmo endpoint
 * do formulário de contato. É uma barreira de cadastro, não de segurança: o site é estático e os dados são fictícios.
 */
import { EM_ARTIFACT } from "../lib/ambiente";

export type ProdutoId = "aplicacoes" | "captacoes" | "derivativos";

export const PRODUTOS_ACESSO: Record<ProdutoId, { nome: string; pagina: string }> = {
  aplicacoes: { nome: "Aplicações Financeiras", pagina: "aplicacoes.html" },
  captacoes: { nome: "Captações Financeiras", pagina: "captacoes.html" },
  derivativos: { nome: "Derivativos", pagina: "derivativos.html" },
};

export interface DadosCadastro {
  email: string;
  nome?: string;
  empresa?: string;
}

export interface Cadastro extends DadosCadastro {
  /** produto que motivou o cadastro */
  produto: ProdutoId;
  /** data e hora do cadastro (ISO) */
  em: string;
  /** o lead já foi entregue ao CRM? Se não, a próxima visita tenta de novo. */
  enviado: boolean;
}

const CHAVE = "dxt-reporting-pack-acesso";
const FORMULARIO_CRM = "https://www.dexterityit.com.br/website/form/crm.lead";

/** Usado quando o navegador bloqueia o localStorage (ex.: frame com restrição): o acesso vale até fechar a aba. */
let memoria: Cadastro | null = null;

export function lerCadastro(): Cadastro | null {
  try {
    const bruto = window.localStorage.getItem(CHAVE);
    if (!bruto) return memoria;
    const c = JSON.parse(bruto) as Partial<Cadastro>;
    return typeof c.email === "string" && emailValido(c.email) ? (c as Cadastro) : memoria;
  } catch {
    return memoria;
  }
}

function gravar(c: Cadastro) {
  memoria = c;
  try {
    window.localStorage.setItem(CHAVE, JSON.stringify(c));
  } catch {
    /* sem localStorage: fica só na memória da aba */
  }
}

/** No viewer de Artifacts do claude.ai a rede é bloqueada e a demo é interna: não pede cadastro. */
export function temAcesso(): boolean {
  return EM_ARTIFACT || lerCadastro() !== null;
}

export function emailValido(email: string): boolean {
  return /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(email.trim());
}

/** Em desenvolvimento local o cadastro libera o acesso, mas não cria lead no CRM. */
function ambienteLocal(): boolean {
  const h = window.location.hostname;
  return h === "localhost" || h === "127.0.0.1" || h === "[::1]" || h === "";
}

async function enviarLead(c: Cadastro): Promise<boolean> {
  if (ambienteLocal()) return true;
  const produto = PRODUTOS_ACESSO[c.produto].nome;
  const corpo = new FormData();
  corpo.append("name", `Demo Reporting Pack – ${produto} (${c.email})`);
  corpo.append("email_from", c.email);
  corpo.append("contact_name", c.nome || c.email.split("@")[0]);
  if (c.empresa) corpo.append("partner_name", c.empresa);
  corpo.append(
    "description",
    [
      "Cadastro para acessar as demos do Reporting Pack.",
      `Produto de interesse: ${produto}`,
      `Página: ${window.location.origin}${window.location.pathname}`,
      `Data: ${c.em}`,
    ].join("\n"),
  );
  try {
    // Outro domínio: envio simples (sem CORS), a resposta não é lida. `keepalive` deixa o envio terminar mesmo se a
    // página navegar para a demo logo em seguida.
    await fetch(FORMULARIO_CRM, { method: "POST", mode: "no-cors", body: corpo, keepalive: true });
    return true;
  } catch {
    return false;
  }
}

/**
 * Registra o visitante: libera o acesso na hora e entrega o lead ao CRM. Uma falha de rede no envio não bloqueia a
 * demo; o cadastro fica marcado para nova tentativa.
 */
export async function registrarAcesso(dados: DadosCadastro, produto: ProdutoId): Promise<Cadastro> {
  const email = dados.email.trim().toLowerCase();
  if (!emailValido(email)) throw new Error("Informe um e-mail válido.");
  const cadastro: Cadastro = {
    email,
    nome: dados.nome?.trim() || undefined,
    empresa: dados.empresa?.trim() || undefined,
    produto,
    em: new Date().toISOString(),
    enviado: false,
  };
  gravar(cadastro);
  const enviado = await enviarLead(cadastro);
  const final = { ...cadastro, enviado };
  gravar(final);
  return final;
}

/** Tenta de novo a entrega de um cadastro que ficou pendente (falha de rede na primeira vez). */
export async function reenviarPendente(): Promise<void> {
  const c = lerCadastro();
  if (!c || c.enviado) return;
  if (await enviarLead(c)) gravar({ ...c, enviado: true });
}
