import { premissasNaDataBase, ptaxDoMes } from "../../shared/data/mercado";
import { ptaxNaData, type MoedaEstrangeira } from "../../shared/lib/taxas";
import { ultimoDiaUtilDoMes } from "../lib/calendario";

/**
 * Dados de mercado dos derivativos por data-base (dados fictícios do ambiente de teste, importados do SAP).
 *
 * O que já existe nas premissas gerais (`shared/data/mercado`) é reaproveitado: CDI, IPCA 12 meses, TLP real e PTAX.
 * O que só os derivativos usam – curva pré (DI), cupom cambial em dólar e em euro, curva de juro real (cupom de IPCA)
 * e volatilidade implícita do dólar – é derivado aqui de forma determinística: uma pequena tabela mensal de parâmetros
 * (sem aleatoriedade) dá o formato de cada curva, sempre ancorada nas premissas gerais da data.
 */

export type { MoedaEstrangeira };

/** Vértice de uma curva: prazo em dias úteis (curva pré e juro real) ou em dias corridos (cupom cambial e volatilidade) */
export interface Vertice {
  prazo: number;
  rotulo: string;
  taxa: number;
}

export interface MercadoDerivativos {
  /** Data de referência dos dados de mercado */
  data: string;
  /** CDI a.a. (base 252) vigente – âncora da curva pré */
  cdi: number;
  /** IPCA acumulado em 12 meses (taxa anual de correção do mês) */
  ipca12m: number;
  /** Câmbio à vista = PTAX de venda (R$ por unidade de moeda) */
  spot: Record<MoedaEstrangeira, number>;
  /** Curva pré (DI × pré): prazo em dias úteis, taxa a.a. base 252 */
  curvaPre: Vertice[];
  /** Cupom cambial por moeda: prazo em dias corridos, taxa linear a.a. base 360 */
  cupomCambial: Record<MoedaEstrangeira, Vertice[]>;
  /** Curva de juro real (cupom de IPCA): prazo em dias úteis, taxa a.a. base 252 */
  juroReal: Vertice[];
  /** Volatilidade implícita do dólar (no dinheiro): prazo em dias corridos, volatilidade a.a. */
  volatilidadeUSD: Vertice[];
}

// ---------------------------------------------------------------------------
// Parâmetros mensais (formato das curvas)
// ---------------------------------------------------------------------------

interface ParametrosMes {
  /** Taxa pré longa (vértice de 5 anos) para a qual a curva converge a partir do CDI */
  preLongo: number;
  /** Cupom cambial curto (30 dias) em dólar e em euro */
  cupomUSD: number;
  cupomEUR: number;
  /** Volatilidade implícita do dólar para 30 dias */
  volUSD: number;
}

export const PRIMEIRO_MES_MERCADO = "2024-12";
export const ULTIMO_MES_MERCADO = "2026-12";

const PARAMETROS_MENSAIS: Record<string, ParametrosMes> = {
  "2024-12": { preLongo: 0.152, cupomUSD: 0.056, cupomEUR: 0.035, volUSD: 0.175 },
  "2025-01": { preLongo: 0.149, cupomUSD: 0.0555, cupomEUR: 0.034, volUSD: 0.16 },
  "2025-02": { preLongo: 0.148, cupomUSD: 0.055, cupomEUR: 0.033, volUSD: 0.15 },
  "2025-03": { preLongo: 0.146, cupomUSD: 0.0545, cupomEUR: 0.032, volUSD: 0.145 },
  "2025-04": { preLongo: 0.139, cupomUSD: 0.054, cupomEUR: 0.031, volUSD: 0.155 },
  "2025-05": { preLongo: 0.138, cupomUSD: 0.054, cupomEUR: 0.0305, volUSD: 0.14 },
  "2025-06": { preLongo: 0.134, cupomUSD: 0.0535, cupomEUR: 0.03, volUSD: 0.135 },
  "2025-07": { preLongo: 0.136, cupomUSD: 0.053, cupomEUR: 0.0295, volUSD: 0.138 },
  "2025-08": { preLongo: 0.135, cupomUSD: 0.0525, cupomEUR: 0.0295, volUSD: 0.132 },
  "2025-09": { preLongo: 0.133, cupomUSD: 0.051, cupomEUR: 0.029, volUSD: 0.128 },
  "2025-10": { preLongo: 0.132, cupomUSD: 0.05, cupomEUR: 0.029, volUSD: 0.13 },
  "2025-11": { preLongo: 0.13, cupomUSD: 0.049, cupomEUR: 0.0285, volUSD: 0.126 },
  "2025-12": { preLongo: 0.131, cupomUSD: 0.048, cupomEUR: 0.0285, volUSD: 0.129 },
  "2026-01": { preLongo: 0.1295, cupomUSD: 0.0475, cupomEUR: 0.028, volUSD: 0.125 },
  "2026-02": { preLongo: 0.129, cupomUSD: 0.047, cupomEUR: 0.028, volUSD: 0.127 },
  "2026-03": { preLongo: 0.128, cupomUSD: 0.0465, cupomEUR: 0.0275, volUSD: 0.123 },
  "2026-04": { preLongo: 0.1265, cupomUSD: 0.046, cupomEUR: 0.0275, volUSD: 0.12 },
  "2026-05": { preLongo: 0.126, cupomUSD: 0.0455, cupomEUR: 0.027, volUSD: 0.124 },
  "2026-06": { preLongo: 0.1245, cupomUSD: 0.045, cupomEUR: 0.027, volUSD: 0.119 },
  "2026-07": { preLongo: 0.124, cupomUSD: 0.0445, cupomEUR: 0.0265, volUSD: 0.121 },
  "2026-08": { preLongo: 0.1225, cupomUSD: 0.044, cupomEUR: 0.0265, volUSD: 0.117 },
  "2026-09": { preLongo: 0.1215, cupomUSD: 0.0435, cupomEUR: 0.026, volUSD: 0.115 },
  "2026-10": { preLongo: 0.121, cupomUSD: 0.043, cupomEUR: 0.026, volUSD: 0.118 },
  "2026-11": { preLongo: 0.12, cupomUSD: 0.0425, cupomEUR: 0.0255, volUSD: 0.114 },
  "2026-12": { preLongo: 0.119, cupomUSD: 0.042, cupomEUR: 0.0255, volUSD: 0.112 },
};

/** Vértices da curva pré e da curva de juro real (dias úteis) */
const VERTICES_PRE: { prazo: number; rotulo: string }[] = [
  { prazo: 1, rotulo: "1 dia" },
  { prazo: 21, rotulo: "1 mês" },
  { prazo: 63, rotulo: "3 meses" },
  { prazo: 126, rotulo: "6 meses" },
  { prazo: 252, rotulo: "1 ano" },
  { prazo: 504, rotulo: "2 anos" },
  { prazo: 756, rotulo: "3 anos" },
  { prazo: 1008, rotulo: "4 anos" },
  { prazo: 1260, rotulo: "5 anos" },
];

const VERTICES_REAL: { prazo: number; rotulo: string }[] = [
  { prazo: 252, rotulo: "1 ano" },
  { prazo: 504, rotulo: "2 anos" },
  { prazo: 756, rotulo: "3 anos" },
  { prazo: 1008, rotulo: "4 anos" },
  { prazo: 1260, rotulo: "5 anos" },
  { prazo: 2520, rotulo: "10 anos" },
];

/** Vértices do cupom cambial (dias corridos) e inclinação de cada curva em relação ao vértice de 30 dias */
const VERTICES_CUPOM: { prazo: number; rotulo: string; usd: number; eur: number }[] = [
  { prazo: 30, rotulo: "30 dias", usd: 0, eur: 0 },
  { prazo: 90, rotulo: "90 dias", usd: -0.0005, eur: 0 },
  { prazo: 180, rotulo: "180 dias", usd: -0.0012, eur: 0.0003 },
  { prazo: 360, rotulo: "360 dias", usd: -0.0022, eur: 0.0006 },
  { prazo: 720, rotulo: "720 dias", usd: -0.0032, eur: 0.001 },
  { prazo: 1080, rotulo: "1.080 dias", usd: -0.0038, eur: 0.0013 },
];

/** Vértices da volatilidade implícita (dias corridos) e prêmio de prazo sobre a volatilidade de 30 dias */
const VERTICES_VOL: { prazo: number; rotulo: string; premio: number }[] = [
  { prazo: 30, rotulo: "30 dias", premio: 0 },
  { prazo: 90, rotulo: "90 dias", premio: 0.004 },
  { prazo: 180, rotulo: "180 dias", premio: 0.008 },
  { prazo: 360, rotulo: "360 dias", premio: 0.012 },
];

/** Velocidade (em dias úteis) com que a curva pré converge do CDI para a taxa longa */
const CONVERGENCIA_PRE = 300;
/** Velocidade (em dias úteis) com que o juro real converge do vértice de 1 ano para a taxa real longa (TLP real) */
const CONVERGENCIA_REAL = 500;
/** Prêmio de risco de inflação descontado do juro real de 1 ano (a.a.) */
const PREMIO_INFLACAO = 0.002;

const arredondar = (v: number) => Math.round(v * 1e6) / 1e6;

function parametrosDoMes(mes: string): ParametrosMes {
  const m = mes < PRIMEIRO_MES_MERCADO ? PRIMEIRO_MES_MERCADO : mes > ULTIMO_MES_MERCADO ? ULTIMO_MES_MERCADO : mes;
  return PARAMETROS_MENSAIS[m];
}

// ---------------------------------------------------------------------------
// Câmbio à vista
// ---------------------------------------------------------------------------

/** Premissas da última importação: referência para interpolar a PTAX entre fins de mês */
const PREMISSAS_ULTIMA_IMPORTACAO = premissasNaDataBase(`${ULTIMO_MES_MERCADO}-31`);

/**
 * PTAX de venda na data (R$ por unidade de moeda). A partir do último dia útil do mês vale a PTAX de fechamento do mês
 * (a série importada do SAP é mensal); antes disso, interpolação linear entre os fechamentos, como em `ptaxNaData`.
 */
export function spotNaData(moeda: MoedaEstrangeira, data: string): number {
  const mes = data.slice(0, 7);
  if (data >= ultimoDiaUtilDoMes(mes)) return ptaxDoMes(moeda, mes);
  return ptaxNaData(moeda, data, PREMISSAS_ULTIMA_IMPORTACAO);
}

// ---------------------------------------------------------------------------
// Construção do mercado na data
// ---------------------------------------------------------------------------

const cacheMercado = new Map<string, MercadoDerivativos>();

/** Dados de mercado vigentes na data (curvas do mês da data, câmbio da data) */
export function mercadoNaData(data: string): MercadoDerivativos {
  const hit = cacheMercado.get(data);
  if (hit) return hit;

  const p = premissasNaDataBase(data);
  const par = parametrosDoMes(data.slice(0, 7));

  // Curva pré: parte do CDI (1 dia) e converge para a taxa longa – invertida quando o mercado precifica cortes
  const curvaPre: Vertice[] = VERTICES_PRE.map((v) => ({
    ...v,
    taxa: v.prazo === 1 ? p.cdi : arredondar(p.cdi + (par.preLongo - p.cdi) * (1 - Math.exp(-v.prazo / CONVERGENCIA_PRE))),
  }));
  const pre1Ano = curvaPre.find((v) => v.prazo === 252)!.taxa;

  // Juro real: 1 ano = pré de 1 ano deflacionado pelo IPCA 12 meses (menos o prêmio); longo = TLP real (NTN-B de 5 anos)
  const real1Ano = (1 + pre1Ano) / (1 + p.ipca12m) - 1 - PREMIO_INFLACAO;
  const juroReal: Vertice[] = VERTICES_REAL.map((v) => ({
    ...v,
    taxa: arredondar(p.tlpReal + (real1Ano - p.tlpReal) * Math.exp(-(v.prazo - 252) / CONVERGENCIA_REAL)),
  }));

  const m: MercadoDerivativos = {
    data,
    cdi: p.cdi,
    ipca12m: p.ipca12m,
    spot: { USD: spotNaData("USD", data), EUR: spotNaData("EUR", data) },
    curvaPre,
    cupomCambial: {
      USD: VERTICES_CUPOM.map((v) => ({ prazo: v.prazo, rotulo: v.rotulo, taxa: arredondar(par.cupomUSD + v.usd) })),
      EUR: VERTICES_CUPOM.map((v) => ({ prazo: v.prazo, rotulo: v.rotulo, taxa: arredondar(par.cupomEUR + v.eur) })),
    },
    juroReal,
    volatilidadeUSD: VERTICES_VOL.map((v) => ({ prazo: v.prazo, rotulo: v.rotulo, taxa: arredondar(par.volUSD + v.premio) })),
  };
  cacheMercado.set(data, m);
  return m;
}

// ---------------------------------------------------------------------------
// Leitura das curvas
// ---------------------------------------------------------------------------

/**
 * Interpolação "flat forward" (taxa a termo constante entre vértices): linear no logaritmo do fator de capitalização,
 * a convenção de mercado para a curva de DI. Antes do primeiro vértice e depois do último a taxa fica constante.
 */
function interpolarFlatForward(curva: Vertice[], du: number): number {
  const primeiro = curva[0];
  const ultimo = curva[curva.length - 1];
  if (du <= primeiro.prazo) return primeiro.taxa;
  if (du >= ultimo.prazo) return ultimo.taxa;
  let i = 0;
  while (curva[i + 1].prazo < du) i++;
  const a = curva[i];
  const b = curva[i + 1];
  const la = (a.prazo / 252) * Math.log(1 + a.taxa);
  const lb = (b.prazo / 252) * Math.log(1 + b.taxa);
  const l = la + ((lb - la) * (du - a.prazo)) / (b.prazo - a.prazo);
  return Math.exp((l * 252) / du) - 1;
}

/** Interpolação linear da taxa entre vértices (cupom cambial e volatilidade); constante fora da curva */
function interpolarLinear(curva: Vertice[], prazo: number): number {
  const primeiro = curva[0];
  const ultimo = curva[curva.length - 1];
  if (prazo <= primeiro.prazo) return primeiro.taxa;
  if (prazo >= ultimo.prazo) return ultimo.taxa;
  let i = 0;
  while (curva[i + 1].prazo < prazo) i++;
  const a = curva[i];
  const b = curva[i + 1];
  return a.taxa + ((b.taxa - a.taxa) * (prazo - a.prazo)) / (b.prazo - a.prazo);
}

/** Taxa pré a.a. (base 252) para `du` dias úteis */
export function taxaPre(m: MercadoDerivativos, du: number): number {
  return interpolarFlatForward(m.curvaPre, du);
}

/** Fator de capitalização da curva pré: (1 + pré)^(du/252) */
export function fatorPre(m: MercadoDerivativos, du: number): number {
  return du <= 0 ? 1 : Math.pow(1 + taxaPre(m, du), du / 252);
}

/** Cupom cambial linear a.a. (base 360) para `dc` dias corridos */
export function cupomCambial(m: MercadoDerivativos, moeda: MoedaEstrangeira, dc: number): number {
  return interpolarLinear(m.cupomCambial[moeda], dc);
}

/** Fator do cupom cambial: 1 + cupom × dc/360 */
export function fatorCupom(m: MercadoDerivativos, moeda: MoedaEstrangeira, dc: number): number {
  return dc <= 0 ? 1 : 1 + (cupomCambial(m, moeda, dc) * dc) / 360;
}

/** Juro real a.a. (base 252) para `du` dias úteis */
export function taxaJuroReal(m: MercadoDerivativos, du: number): number {
  return interpolarFlatForward(m.juroReal, du);
}

/** Fator do juro real: (1 + juro real)^(du/252) */
export function fatorJuroReal(m: MercadoDerivativos, du: number): number {
  return du <= 0 ? 1 : Math.pow(1 + taxaJuroReal(m, du), du / 252);
}

/** Inflação implícita a.a. para `du` dias úteis: (1 + pré) / (1 + juro real) − 1 */
export function inflacaoImplicita(m: MercadoDerivativos, du: number): number {
  return (1 + taxaPre(m, du)) / (1 + taxaJuroReal(m, du)) - 1;
}

/** Volatilidade implícita do dólar a.a. para `dc` dias corridos */
export function volatilidadeUSD(m: MercadoDerivativos, dc: number): number {
  return interpolarLinear(m.volatilidadeUSD, dc);
}

/** Câmbio a termo: F = S × (1 + pré)^(du/252) / (1 + cupom × dc/360) */
export function taxaTermo(m: MercadoDerivativos, moeda: MoedaEstrangeira, du: number, dc: number): number {
  return (m.spot[moeda] * fatorPre(m, du)) / fatorCupom(m, moeda, dc);
}

// ---------------------------------------------------------------------------
// Margem de garantia da B3 (futuros)
// ---------------------------------------------------------------------------

export type AtivoFuturo = "DOL" | "DI1";

/**
 * Margem de garantia exigida pela B3 por contrato (R$), revisada pela câmara de tempos em tempos. Parâmetro importado
 * com os dados de mercado; a margem exigida de cada posição = quantidade × valor vigente na data.
 */
export const MARGEM_B3_POR_CONTRATO: Record<AtivoFuturo, { desde: string; valor: number }[]> = {
  DOL: [
    { desde: "2025-01-02", valor: 21_500 },
    { desde: "2025-12-15", valor: 23_000 },
    { desde: "2026-03-16", valor: 21_500 },
    { desde: "2026-12-14", valor: 22_500 },
  ],
  DI1: [
    { desde: "2025-01-02", valor: 1_900 },
    { desde: "2026-08-17", valor: 2_100 },
  ],
};

/** Margem exigida pela B3 por contrato na data */
export function margemPorContrato(ativo: AtivoFuturo, data: string): number {
  const faixas = MARGEM_B3_POR_CONTRATO[ativo];
  let valor = faixas[0].valor;
  for (const f of faixas) if (f.desde <= data) valor = f.valor;
  return valor;
}

// ---------------------------------------------------------------------------
// Origem dos dados no SAP (views de dados de mercado do catálogo de CDS)
// ---------------------------------------------------------------------------

export const FONTES_MERCADO_DERIVATIVOS = {
  ptax: "Dados de mercado SAP – câmbio PTAX de venda BCB (CMKTFXQUERY, tipo M)",
  cdi: "Dados de mercado SAP – taxa de referência CDI (CMKTREFINTQUERY)",
  ipca: "Dados de mercado SAP – índice IPCA acumulado em 12 meses",
  curvaPre: "Dados de mercado SAP – curva DI × pré da B3 por vértice (CMKTREFINTQUERY)",
  cupomCambial: "Dados de mercado SAP – cupom cambial em dólar e em euro (CMKTREFINTQUERY / CBASSPRQUERY)",
  juroReal: "Dados de mercado SAP – curva de cupom de IPCA (CMKTREFINTQUERY)",
  volatilidade: "Dados de mercado SAP – volatilidade implícita do dólar (CIMPVOLAQRY)",
  margem: "Parâmetro de margem de garantia da B3 por contrato (câmara B3)",
};
