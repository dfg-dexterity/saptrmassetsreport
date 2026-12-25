import type { ContratoDerivativo } from "../data/contratos";
import { ajustesMensais } from "./movimentacao";
import { precificar, valorEconomico, type PosicaoDerivativo } from "./precificacao";

/**
 * D03 – Vencimentos e liquidações: nocional e valor justo por faixa de prazo (dias corridos até o vencimento),
 * próximos vencimentos e fixings, e liquidações financeiras do período (prêmios, liquidações no vencimento, ajustes
 * diários dos futuros e movimentos de margem).
 */

export type FaixaVencimento = "ate30" | "31a90" | "91a180" | "181a360" | "acima360";

export const FAIXAS_VENCIMENTO: { id: FaixaVencimento; rotulo: string; de: number; ate: number }[] = [
  { id: "ate30", rotulo: "Até 30 dias", de: 0, ate: 30 },
  { id: "31a90", rotulo: "31 a 90 dias", de: 31, ate: 90 },
  { id: "91a180", rotulo: "91 a 180 dias", de: 91, ate: 180 },
  { id: "181a360", rotulo: "181 a 360 dias", de: 181, ate: 360 },
  { id: "acima360", rotulo: "Acima de 360 dias", de: 361, ate: Infinity },
];

/** Faixa de vencimento para um prazo em dias corridos */
export function faixaDoPrazo(diasCorridos: number): FaixaVencimento {
  return (FAIXAS_VENCIMENTO.find((f) => diasCorridos <= f.ate) ?? FAIXAS_VENCIMENTO[FAIXAS_VENCIMENTO.length - 1]).id;
}

export interface VencimentoFaixa {
  faixa: FaixaVencimento;
  rotulo: string;
  contratos: number;
  nocionalBRL: number;
  valorJusto: number;
  ativo: number;
  passivo: number;
  posicoes: PosicaoDerivativo[];
}

/** Nocional e valor justo das posições por faixa de vencimento (as cinco faixas sempre presentes) */
export function vencimentosPorFaixa(posicoes: PosicaoDerivativo[]): VencimentoFaixa[] {
  return FAIXAS_VENCIMENTO.map((f) => {
    const pos = posicoes.filter((x) => faixaDoPrazo(x.diasCorridos) === f.id);
    const soma = (fn: (x: PosicaoDerivativo) => number) => pos.reduce((s, x) => s + fn(x), 0);
    return {
      faixa: f.id,
      rotulo: f.rotulo,
      contratos: pos.length,
      nocionalBRL: soma((x) => x.nocionalBRL),
      valorJusto: soma((x) => x.valorJusto),
      ativo: soma((x) => x.ativo),
      passivo: soma((x) => x.passivo),
      posicoes: pos,
    };
  });
}

export interface EventoVencimento {
  pos: PosicaoDerivativo;
  /** Data do vencimento (e do fixing da PTAX, nos instrumentos cambiais) */
  data: string;
  /** Dias corridos e úteis a partir da data-base */
  diasCorridos: number;
  diasUteis: number;
  evento: "Vencimento e fixing da PTAX" | "Vencimento";
  /** Estimativa da liquidação pelo mercado da data-base: valor justo ou, nos futuros, o ajuste acumulado */
  valorEstimado: number;
  faixa: FaixaVencimento;
}

function temFixingCambial(c: ContratoDerivativo): boolean {
  if (c.tipo === "NDF" || c.tipo === "Opção") return true;
  if (c.tipo === "Futuro") return c.ativo === "DOL";
  return c.pontaAtiva.indexador === "Cambial" || c.pontaPassiva.indexador === "Cambial";
}

/** Próximos vencimentos e fixings das posições, em ordem de data; `dias` limita o horizonte em dias corridos */
export function proximosVencimentos(posicoes: PosicaoDerivativo[], dias = Infinity): EventoVencimento[] {
  return posicoes
    .filter((x) => x.diasCorridos <= dias)
    .map((x): EventoVencimento => ({
      pos: x,
      data: x.c.vencimento,
      diasCorridos: x.diasCorridos,
      diasUteis: x.diasUteis,
      evento: temFixingCambial(x.c) ? "Vencimento e fixing da PTAX" : "Vencimento",
      valorEstimado: valorEconomico(x),
      faixa: faixaDoPrazo(x.diasCorridos),
    }))
    .sort((a, b) => a.data.localeCompare(b.data) || a.pos.c.id.localeCompare(b.pos.c.id));
}

export type EventoCaixa =
  | "Prêmio pago"
  | "Prêmio recebido"
  | "Liquidação no vencimento"
  | "Ajustes diários (B3)"
  | "Depósito de margem"
  | "Devolução de margem";

export interface LiquidacaoPeriodo {
  c: ContratoDerivativo;
  data: string;
  evento: EventoCaixa;
  /** Positivo = entrada de caixa; negativo = saída de caixa */
  valor: number;
  /** PTAX do fixing, nas liquidações de instrumentos cambiais */
  ptaxFixing: number | null;
  descricao: string;
}

/** Liquidações financeiras no intervalo (inicio, fim], em ordem de data */
export function liquidacoesDoPeriodo(contratos: ContratoDerivativo[], inicio: string, fim: string): LiquidacaoPeriodo[] {
  const out: LiquidacaoPeriodo[] = [];
  const noPeriodo = (data: string) => data > inicio && data <= fim;
  for (const c of contratos) {
    if (c.tipo === "Opção" && noPeriodo(c.dataContratacao)) {
      const pago = c.posicao === "comprada";
      out.push({
        c,
        data: c.dataContratacao,
        evento: pago ? "Prêmio pago" : "Prêmio recebido",
        valor: pago ? -c.premio : c.premio,
        ptaxFixing: null,
        descricao: pago ? "Prêmio pago na contratação da opção" : "Prêmio recebido na contratação da opção",
      });
    }
    if (c.tipo === "Futuro") {
      for (const a of ajustesMensais(c, fim)) {
        if (!noPeriodo(a.data)) continue;
        out.push({
          c,
          data: a.data,
          evento: "Ajustes diários (B3)",
          valor: a.valor,
          ptaxFixing: null,
          descricao: `Ajustes diários líquidos de ${a.data.slice(5, 7)}/${a.data.slice(0, 4)}`,
        });
      }
      for (const d of c.margem) {
        if (!noPeriodo(d.data)) continue;
        out.push({ c, data: d.data, evento: d.valor > 0 ? "Depósito de margem" : "Devolução de margem", valor: -d.valor, ptaxFixing: null, descricao: d.motivo });
      }
      if (noPeriodo(c.vencimento)) {
        const saldo = c.margem.filter((d) => d.data < c.vencimento).reduce((s, d) => s + d.valor, 0);
        const pos = precificar(c, c.vencimento);
        out.push({
          c,
          data: c.vencimento,
          evento: "Devolução de margem",
          valor: saldo,
          ptaxFixing: pos.liquidacao?.ptaxFixing ?? null,
          descricao: "Devolução da margem de garantia no vencimento do contrato",
        });
      }
    } else if (noPeriodo(c.vencimento)) {
      const liq = precificar(c, c.vencimento).liquidacao;
      if (liq) out.push({ c, data: liq.data, evento: "Liquidação no vencimento", valor: liq.valor, ptaxFixing: liq.ptaxFixing, descricao: liq.descricao });
    }
  }
  return out.sort((a, b) => a.data.localeCompare(b.data) || a.c.id.localeCompare(b.c.id));
}

