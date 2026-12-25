import { useMemo } from "react";
import { usePremissas } from "../../shared/context/MercadoContext";
import type { Alerta } from "../../shared/context/ProdutoContext";
import type { Escopo } from "../../shared/data/empresas";
import type { PremissasMercado } from "../../shared/data/mercado";
import { fmtDate, previousYearEnd } from "../../shared/lib/dates";
import { fmtCompact, plural } from "../../shared/lib/format";
import { CONTRATOS_DERIVATIVOS, type ContratoDerivativo } from "../data/contratos";
import { mercadoNaData } from "../data/mercado";
import { fechamentoDerivativos } from "../lib/fechamento";
import { movimentacaoDerivativos, movimentacaoMargem, movimentacaoMensal } from "../lib/movimentacao";
import { posicoesDerivativos, totaisCarteira, totaisPorTipo } from "../lib/precificacao";
import { dv01, exposicaoPorFator, sensibilidade } from "../lib/sensibilidade";
import { liquidacoesDoPeriodo, proximosVencimentos, vencimentosPorFaixa } from "../lib/vencimentos";

export { ESCOPOS, type Escopo } from "../../shared/data/empresas";

export function contratosDoEscopo(escopo: Escopo): ContratoDerivativo[] {
  return escopo === "todas" ? CONTRATOS_DERIVATIVOS : CONTRATOS_DERIVATIVOS.filter((c) => c.empresa === escopo);
}

/**
 * Carteira de derivativos na data-base: contratos do escopo, posições em carteira marcadas a mercado (valor justo,
 * memória de cálculo e classificação ativo × passivo, circulante × não circulante) e totais.
 * `abertura` = 31/12 do exercício anterior (início da movimentação).
 */
export function useDerivativos(escopo: Escopo = "todas") {
  const { premissas } = usePremissas();
  const dataBase = premissas.dataBase;
  const contratos = useMemo(() => contratosDoEscopo(escopo), [escopo]);
  const mercado = useMemo(() => mercadoNaData(dataBase), [dataBase]);
  const posicoes = useMemo(() => posicoesDerivativos(contratos, dataBase), [contratos, dataBase]);
  const totais = useMemo(() => totaisCarteira(posicoes), [posicoes]);
  const porTipo = useMemo(() => totaisPorTipo(posicoes), [posicoes]);
  return { premissas, mercado, contratos, posicoes, totais, porTipo, abertura: previousYearEnd(dataBase) };
}

/** D01 – movimentação do valor justo entre `inicio` (padrão: abertura do exercício) e a data-base, com a abertura mensal */
export function useMovimentacao(escopo: Escopo = "todas", inicio?: string) {
  const { premissas } = usePremissas();
  const dataBase = premissas.dataBase;
  const de = inicio ?? previousYearEnd(dataBase);
  return useMemo(() => {
    const contratos = contratosDoEscopo(escopo);
    return {
      ...movimentacaoDerivativos(contratos, de, dataBase),
      mensal: movimentacaoMensal(contratos, de, dataBase),
      margem: movimentacaoMargem(contratos, de, dataBase),
    };
  }, [escopo, de, dataBase]);
}

/** D04 – sensibilidade por fator de risco (choques de −50% a +50%), exposição por fator e faixa de vencimento e DV01 */
export function useSensibilidade(escopo: Escopo = "todas") {
  const { premissas } = usePremissas();
  const dataBase = premissas.dataBase;
  return useMemo(() => {
    const contratos = contratosDoEscopo(escopo);
    return {
      fatores: sensibilidade(contratos, dataBase),
      exposicao: exposicaoPorFator(posicoesDerivativos(contratos, dataBase), dataBase),
      dv01: dv01(contratos, dataBase),
    };
  }, [escopo, dataBase]);
}

/** D03 – vencimentos por faixa de prazo, próximos vencimentos e fixings e liquidações desde `inicio` (padrão: abertura) */
export function useVencimentos(escopo: Escopo = "todas", inicio?: string) {
  const { premissas } = usePremissas();
  const dataBase = premissas.dataBase;
  const de = inicio ?? previousYearEnd(dataBase);
  return useMemo(() => {
    const contratos = contratosDoEscopo(escopo);
    const posicoes = posicoesDerivativos(contratos, dataBase);
    return {
      faixas: vencimentosPorFaixa(posicoes),
      proximos: proximosVencimentos(posicoes),
      liquidacoes: liquidacoesDoPeriodo(contratos, de, dataBase),
    };
  }, [escopo, de, dataBase]);
}

/** D05 – conciliações (FI-GL, contrapartes e B3), checagens de integridade, pendências e checklist do fechamento */
export function useFechamento(escopo: Escopo = "todas") {
  const { premissas } = usePremissas();
  const dataBase = premissas.dataBase;
  return useMemo(() => fechamentoDerivativos(contratosDoEscopo(escopo), dataBase, escopo), [escopo, dataBase]);
}

/** Valor justo líquido negativo por contraparte a partir do qual o alerta é emitido (R$) */
export const LIMITE_ALERTA_PASSIVO_CONTRAPARTE = 500_000;

/** Horizonte dos alertas de vencimento e fixing (dias corridos) */
export const DIAS_ALERTA_VENCIMENTO = 30;

export function calcularAlertasDerivativos(p: PremissasMercado): Alerta[] {
  const out: Alerta[] = [];
  const db = p.dataBase;
  const pos = posicoesDerivativos(CONTRATOS_DERIVATIVOS, db);

  // Vencimentos e fixings nos próximos 30 dias
  for (const ev of proximosVencimentos(pos, DIAS_ALERTA_VENCIMENTO)) {
    const c = ev.pos.c;
    const aPagar = ev.valorEstimado < 0;
    out.push({
      id: `venc-${c.id}`,
      severidade: aPagar && -ev.valorEstimado >= LIMITE_ALERTA_PASSIVO_CONTRAPARTE ? "critical" : "information",
      titulo: `${ev.evento === "Vencimento" ? "Vencimento" : "Vencimento e fixing"} de ${c.id} em ${plural(ev.diasCorridos, "dia", "dias")}`,
      descricao: `${c.instrumento} (${c.contraparte}) vence em ${fmtDate(ev.data)}. Liquidação estimada pelo mercado da data-base: ${fmtCompact(Math.abs(ev.valorEstimado))} ${aPagar ? "a pagar" : "a receber"}.`,
      rota: "/d03-vencimentos",
    });
  }

  // Valor justo passivo relevante por contraparte (balcão)
  const porContraparte = new Map<string, { valor: number; ids: string[] }>();
  for (const x of pos) {
    if (x.c.tipo === "Futuro") continue;
    const g = porContraparte.get(x.c.contraparte) ?? { valor: 0, ids: [] };
    g.valor += x.valorJusto;
    g.ids.push(x.c.id);
    porContraparte.set(x.c.contraparte, g);
  }
  for (const [contraparte, g] of porContraparte) {
    if (g.valor > -LIMITE_ALERTA_PASSIVO_CONTRAPARTE) continue;
    out.push({
      id: `passivo-${contraparte}`,
      severidade: "critical",
      titulo: `Valor justo passivo de ${fmtCompact(-g.valor)} com ${contraparte}`,
      descricao: `Posição líquida a pagar em ${g.ids.join(", ")}. Acompanhar o limite da contraparte e a liquidação no vencimento.`,
      rota: "/d00-carteira",
    });
  }

  // Chamadas de margem e pendências de conciliação
  const fech = fechamentoDerivativos(CONTRATOS_DERIVATIVOS, db);
  for (const l of fech.b3) {
    if (l.chamadaMargem <= 0.005) continue;
    out.push({
      id: `margem-${l.pos.c.id}`,
      severidade: "negative",
      titulo: `Chamada de margem de ${fmtCompact(l.chamadaMargem)} na B3 – ${l.pos.c.id}`,
      descricao: `${l.pos.c.instrumento}: margem exigida de ${fmtCompact(l.margemRequerida)} e depositada de ${fmtCompact(l.margemTRM)}. Depositar a diferença em garantia.`,
      rota: "/d05-fechamento",
    });
  }
  for (const c of fech.checagens.filter((x) => !x.ok && x.id !== "margem")) {
    out.push({ id: `chk-${c.id}`, severidade: "critical", titulo: `Checagem de fechamento não atendida: ${c.descricao}`, descricao: c.detalhe, rota: "/d05-fechamento" });
  }

  const ordem = { negative: 0, critical: 1, information: 2 };
  return out.sort((a, b) => ordem[a.severidade] - ordem[b.severidade]);
}

export function useAlertasDerivativos(): Alerta[] {
  const { premissas } = usePremissas();
  return useMemo(() => calcularAlertasDerivativos(premissas), [premissas]);
}
