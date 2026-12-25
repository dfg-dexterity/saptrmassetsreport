import type { MoedaEstrangeira } from "../../shared/lib/taxas";
import type { ContratoDerivativo, FatorRisco, PontaSwap } from "../data/contratos";
import { mercadoNaData, taxaJuroReal, taxaPre, type MercadoDerivativos } from "../data/mercado";
import { fatorIPCA, posicoesDerivativos, precificar, valorEconomico, type PosicaoDerivativo } from "./precificacao";
import { FAIXAS_VENCIMENTO, faixaDoPrazo, type FaixaVencimento } from "./vencimentos";

/**
 * D04 – Exposição e análise de sensibilidade (CPC 40 (R1), item 40).
 *
 * Para cada fator de risco – dólar, euro, juros (curva pré / CDI) e IPCA (inflação implícita) – o motor remarca a
 * carteira com choques de −50%, −25%, +25% e +50% sobre o nível do fator na data-base e compara com o cenário-base:
 *  - dólar e euro: choque no câmbio à vista (PTAX); juros e cupom cambial inalterados;
 *  - juros: choque em todos os vértices da curva pré; a inflação implícita fica constante, de modo que o juro real
 *    acompanha a pré;
 *  - IPCA: choque na inflação implícita; a curva pré fica constante, de modo que o juro real se move em sentido oposto.
 * Cupom cambial e volatilidade não são chocados. Nos futuros, cujo valor justo no balanço é zero, o efeito do cenário
 * é o ajuste diário adicional que o choque geraria. O efeito é o do derivativo isolado: a variação oposta do objeto
 * protegido (dívida, aplicação, exportação) não entra aqui.
 */

export const CHOQUES = [-0.5, -0.25, 0.25, 0.5] as const;

export interface DefinicaoFator {
  id: FatorRisco;
  rotulo: string;
  /** O que é chocado */
  variavel: string;
  /** Unidade do nível de referência */
  unidade: "R$" | "% a.a.";
}

export const FATORES_RISCO: DefinicaoFator[] = [
  { id: "USD", rotulo: "Dólar", variavel: "PTAX de venda do dólar (R$/US$)", unidade: "R$" },
  { id: "EUR", rotulo: "Euro", variavel: "PTAX de venda do euro (R$/€)", unidade: "R$" },
  { id: "Juros", rotulo: "Juros (pré / CDI)", variavel: "Curva pré – vértice de 1 ano", unidade: "% a.a." },
  { id: "IPCA", rotulo: "IPCA", variavel: "Inflação implícita – vértice de 1 ano", unidade: "% a.a." },
];

function fatoresDaPonta(p: PontaSwap): FatorRisco[] {
  switch (p.indexador) {
    case "CDI":
      return p.percentual === 1 ? [] : ["Juros"];
    case "Pré":
      return ["Juros"];
    case "Cambial":
      return [p.moeda];
    case "IPCA":
      return ["IPCA", "Juros"];
  }
}

/** Fatores de risco a que o contrato é sensível, com o principal em primeiro lugar */
export function fatoresDeRisco(c: ContratoDerivativo): FatorRisco[] {
  switch (c.tipo) {
    case "NDF":
      return [c.moeda, "Juros"];
    case "Opção":
      return [c.moeda, "Juros"];
    case "Futuro":
      return c.ativo === "DOL" ? ["USD", "Juros"] : ["Juros"];
    case "Swap": {
      const todos = [...fatoresDaPonta(c.pontaAtiva), ...fatoresDaPonta(c.pontaPassiva)];
      const ordem: FatorRisco[] = ["USD", "EUR", "IPCA", "Juros"];
      return ordem.filter((f) => todos.includes(f));
    }
  }
}

/** Fator de risco principal do contrato (o que ele protege) */
export function fatorPrincipal(c: ContratoDerivativo): FatorRisco {
  return fatoresDeRisco(c)[0];
}

/** Nível do fator de risco no mercado: PTAX, pré de 1 ano ou inflação implícita de 1 ano */
export function nivelDoFator(m: MercadoDerivativos, fator: FatorRisco): number {
  switch (fator) {
    case "USD":
    case "EUR":
      return m.spot[fator];
    case "Juros":
      return taxaPre(m, 252);
    case "IPCA":
      return (1 + taxaPre(m, 252)) / (1 + taxaJuroReal(m, 252)) - 1;
  }
}

/** Mercado com a curva pré deslocada por `novaTaxa`, mantendo a inflação implícita (o juro real acompanha a pré) */
function comCurvaPre(m: MercadoDerivativos, novaTaxa: (taxa: number) => number): MercadoDerivativos {
  const curvaPre = m.curvaPre.map((v) => ({ ...v, taxa: novaTaxa(v.taxa) }));
  const chocado: MercadoDerivativos = { ...m, cdi: novaTaxa(m.cdi), curvaPre };
  const juroReal = m.juroReal.map((v) => {
    const inflacao = (1 + taxaPre(m, v.prazo)) / (1 + v.taxa);
    return { ...v, taxa: (1 + taxaPre(chocado, v.prazo)) / inflacao - 1 };
  });
  return { ...chocado, juroReal };
}

/** Mercado da data com o fator de risco chocado em `choque` (fração: 0,25 = +25%); choque zero devolve o próprio mercado */
export function mercadoChocado(m: MercadoDerivativos, fator: FatorRisco, choque: number): MercadoDerivativos {
  if (choque === 0) return m;
  switch (fator) {
    case "USD":
    case "EUR":
      return { ...m, spot: { ...m.spot, [fator]: m.spot[fator] * (1 + choque) } };
    case "Juros":
      return comCurvaPre(m, (taxa) => taxa * (1 + choque));
    case "IPCA": {
      const juroReal = m.juroReal.map((v) => {
        const pre = taxaPre(m, v.prazo);
        const inflacao = (1 + pre) / (1 + v.taxa) - 1;
        return { ...v, taxa: (1 + pre) / (1 + inflacao * (1 + choque)) - 1 };
      });
      return { ...m, juroReal };
    }
  }
}

/** Valor econômico do contrato (valor justo ou ajuste acumulado) com o fator chocado; choque zero = cenário-base */
export function valorNoCenario(c: ContratoDerivativo, data: string, fator: FatorRisco, choque: number): number {
  if (choque === 0) return valorEconomico(precificar(c, data));
  return valorEconomico(precificar(c, data, mercadoChocado(mercadoNaData(data), fator, choque)));
}

export interface CenarioSensibilidade {
  /** Choque sobre o nível do fator (fração: −0,5; −0,25; 0,25; 0,5) */
  choque: number;
  /** Nível do fator no cenário (PTAX ou taxa a.a.) */
  nivel: number;
  /** Valor econômico no cenário */
  valor: number;
  /** Efeito = valor no cenário − valor no cenário-base (ganho positivo; perda negativa) */
  efeito: number;
}

export interface SensibilidadeContrato {
  pos: PosicaoDerivativo;
  fator: FatorRisco;
  /** Valor econômico no cenário-base (valor justo; nos futuros, ajuste acumulado) */
  base: number;
  cenarios: CenarioSensibilidade[];
}

export interface SensibilidadeFator {
  fator: FatorRisco;
  rotulo: string;
  variavel: string;
  unidade: "R$" | "% a.a.";
  /** Nível do fator no cenário-base */
  nivelBase: number;
  /** Contratos sensíveis ao fator */
  contratos: number;
  base: number;
  cenarios: CenarioSensibilidade[];
  linhas: SensibilidadeContrato[];
}

/** Sensibilidade das posições em carteira na data, por fator de risco e por contrato (os quatro fatores sempre presentes) */
export function sensibilidade(contratos: ContratoDerivativo[], data: string): SensibilidadeFator[] {
  const mercado = mercadoNaData(data);
  const posicoes = posicoesDerivativos(contratos, data);
  return FATORES_RISCO.map((def) => {
    const nivelBase = nivelDoFator(mercado, def.id);
    const mercados = CHOQUES.map((choque) => mercadoChocado(mercado, def.id, choque));
    const linhas: SensibilidadeContrato[] = posicoes
      .filter((x) => fatoresDeRisco(x.c).includes(def.id))
      .map((pos) => {
        const base = valorEconomico(pos);
        return {
          pos,
          fator: def.id,
          base,
          cenarios: CHOQUES.map((choque, i) => {
            const valor = valorEconomico(precificar(pos.c, data, mercados[i]));
            return { choque, nivel: nivelDoFator(mercados[i], def.id), valor, efeito: valor - base };
          }),
        };
      });
    return {
      fator: def.id,
      rotulo: def.rotulo,
      variavel: def.variavel,
      unidade: def.unidade,
      nivelBase,
      contratos: linhas.length,
      base: linhas.reduce((s, l) => s + l.base, 0),
      cenarios: CHOQUES.map((choque, i) => {
        const valor = linhas.reduce((s, l) => s + l.cenarios[i].valor, 0);
        const efeito = linhas.reduce((s, l) => s + l.cenarios[i].efeito, 0);
        return { choque, nivel: nivelDoFator(mercados[i], def.id), valor, efeito };
      }),
      linhas,
    };
  });
}

/** Efeito no valor da carteira de +1 ponto-base na curva pré (DV01), com a inflação implícita constante */
export function dv01(contratos: ContratoDerivativo[], data: string): { total: number; linhas: { pos: PosicaoDerivativo; efeito: number }[] } {
  const mercado = mercadoNaData(data);
  const chocado = comCurvaPre(mercado, (taxa) => taxa + 0.0001);
  const linhas = posicoesDerivativos(contratos, data)
    .filter((x) => fatoresDeRisco(x.c).includes("Juros"))
    .map((pos) => ({ pos, efeito: valorEconomico(precificar(pos.c, data, chocado)) - valorEconomico(pos) }));
  return { total: linhas.reduce((s, l) => s + l.efeito, 0), linhas };
}

// ---------------------------------------------------------------------------
// Exposição: nocional líquido por fator de risco e por faixa de vencimento
// ---------------------------------------------------------------------------

export interface ExposicaoLinha {
  pos: PosicaoDerivativo;
  fator: FatorRisco;
  /** Moeda em que a exposição é medida: a do fator (US$ ou €) ou reais (juros e IPCA) */
  moeda: "BRL" | MoedaEstrangeira;
  /**
   * Nocional com sinal, na moeda do fator. Câmbio: comprado (+) ou vendido (−) em moeda estrangeira. Juros: ativo (+)
   * ou passivo (−) em taxa prefixada. IPCA: ativo (+) ou passivo (−) corrigido pelo IPCA.
   */
  nocional: number;
  /** Nocional com sinal convertido para reais pela PTAX da data */
  nocionalBRL: number;
  /** Opções: nocional ponderado pelo delta (exposição efetiva); demais instrumentos: igual ao nocional */
  nocionalDelta: number;
  nocionalDeltaBRL: number;
  faixa: FaixaVencimento;
}

export interface ExposicaoFator {
  fator: FatorRisco;
  rotulo: string;
  moeda: "BRL" | MoedaEstrangeira;
  contratos: number;
  /** Soma das posições compradas / ativas (positiva) e das vendidas / passivas (negativa), na moeda do fator */
  comprada: number;
  vendida: number;
  liquida: number;
  compradaBRL: number;
  vendidaBRL: number;
  liquidaBRL: number;
  /** Exposição líquida ponderada pelo delta das opções */
  liquidaDelta: number;
  liquidaDeltaBRL: number;
  porFaixa: { faixa: FaixaVencimento; rotulo: string; liquida: number; liquidaBRL: number; liquidaDeltaBRL: number }[];
  linhas: ExposicaoLinha[];
}

/** Exposições do contrato: uma por fator a que ele tem nocional exposto */
function exposicoesDoContrato(pos: PosicaoDerivativo): { fator: FatorRisco; nocional: number; delta: number }[] {
  const c = pos.c;
  switch (c.tipo) {
    case "NDF":
      return [{ fator: c.moeda, nocional: c.posicao === "comprado" ? c.nocional : -c.nocional, delta: 1 }];
    case "Opção": {
      // Call comprada e put vendida = comprado em moeda; put comprada e call vendida = vendido em moeda
      const comprado = (c.classe === "call") === (c.posicao === "comprada");
      const delta = pos.memoria.tipo === "Opção" ? Math.abs(pos.memoria.delta) : 1;
      return [{ fator: c.moeda, nocional: comprado ? c.nocional : -c.nocional, delta }];
    }
    case "Futuro":
      if (c.ativo === "DOL") return [{ fator: "USD", nocional: (c.posicao === "comprado" ? 1 : -1) * c.quantidade * c.tamanhoContrato, delta: 1 }];
      // DI1 comprado em taxa = vendido em PU: equivale a um passivo prefixado
      return [{ fator: "Juros", nocional: (c.posicao === "comprado" ? -1 : 1) * c.quantidade * c.tamanhoContrato, delta: 1 }];
    case "Swap": {
      const out: { fator: FatorRisco; nocional: number; delta: number }[] = [];
      const ponta = (p: PontaSwap, sinal: 1 | -1) => {
        if (p.indexador === "Cambial") out.push({ fator: p.moeda, nocional: (sinal * c.nocional) / p.ptaxInicial, delta: 1 });
        if (p.indexador === "Pré") out.push({ fator: "Juros", nocional: sinal * c.nocional, delta: 1 });
        if (p.indexador === "IPCA") out.push({ fator: "IPCA", nocional: sinal * c.nocional * fatorIPCA(c.dataContratacao, pos.data), delta: 1 });
      };
      ponta(c.pontaAtiva, 1);
      ponta(c.pontaPassiva, -1);
      return out;
    }
  }
}

/** Exposição das posições por fator de risco e por faixa de vencimento (os quatro fatores sempre presentes) */
export function exposicaoPorFator(posicoes: PosicaoDerivativo[], data: string): ExposicaoFator[] {
  const mercado = mercadoNaData(data);
  return FATORES_RISCO.map((def) => {
    const moeda: "BRL" | MoedaEstrangeira = def.id === "USD" || def.id === "EUR" ? def.id : "BRL";
    const cambio = moeda === "BRL" ? 1 : mercado.spot[moeda];
    const linhas: ExposicaoLinha[] = posicoes.flatMap((pos) =>
      exposicoesDoContrato(pos)
        .filter((e) => e.fator === def.id)
        .map((e) => ({
          pos,
          fator: def.id,
          moeda,
          nocional: e.nocional,
          nocionalBRL: e.nocional * cambio,
          nocionalDelta: e.nocional * e.delta,
          nocionalDeltaBRL: e.nocional * e.delta * cambio,
          faixa: faixaDoPrazo(pos.diasCorridos),
        })),
    );
    const soma = (ls: ExposicaoLinha[], fn: (l: ExposicaoLinha) => number) => ls.reduce((s, l) => s + fn(l), 0);
    const compradas = linhas.filter((l) => l.nocional > 0);
    const vendidas = linhas.filter((l) => l.nocional < 0);
    return {
      fator: def.id,
      rotulo: def.rotulo,
      moeda,
      contratos: new Set(linhas.map((l) => l.pos.c.id)).size,
      comprada: soma(compradas, (l) => l.nocional),
      vendida: soma(vendidas, (l) => l.nocional),
      liquida: soma(linhas, (l) => l.nocional),
      compradaBRL: soma(compradas, (l) => l.nocionalBRL),
      vendidaBRL: soma(vendidas, (l) => l.nocionalBRL),
      liquidaBRL: soma(linhas, (l) => l.nocionalBRL),
      liquidaDelta: soma(linhas, (l) => l.nocionalDelta),
      liquidaDeltaBRL: soma(linhas, (l) => l.nocionalDeltaBRL),
      porFaixa: FAIXAS_VENCIMENTO.map((f) => {
        const daFaixa = linhas.filter((l) => l.faixa === f.id);
        return {
          faixa: f.id,
          rotulo: f.rotulo,
          liquida: soma(daFaixa, (l) => l.nocional),
          liquidaBRL: soma(daFaixa, (l) => l.nocionalBRL),
          liquidaDeltaBRL: soma(daFaixa, (l) => l.nocionalDeltaBRL),
        };
      }),
      linhas,
    };
  });
}
