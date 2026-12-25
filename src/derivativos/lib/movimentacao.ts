import type { ContratoDerivativo, ContratoFuturo, TipoDerivativo } from "../data/contratos";
import { finsDeMesEntre } from "./calendario";
import { TIPOS_DERIVATIVO, margemDepositada, precificar } from "./precificacao";

/**
 * D01 – Movimentação do valor justo (roll-forward) entre duas datas.
 *
 * Identidade por contrato e no total:
 *
 *   saldo inicial + prêmios pagos − prêmios recebidos + variação do valor justo
 *     − liquidações recebidas + liquidações pagas = saldo final
 *
 * O motor acumula cada componente desde a contratação e a movimentação do período é a diferença entre os acumulados
 * nas duas datas; a variação do valor justo é o termo que fecha a identidade (ganho ou perda do período). Nos futuros
 * o saldo é sempre zero: a variação é o ajuste do período e as liquidações são os ajustes diários recebidos e pagos
 * (apurados mês a mês pelo ajuste líquido do mês).
 *
 * Destino da variação (a designação é só um atributo do contrato – CPC 48):
 *  - hedge de fluxo de caixa: a parte efetiva vai para ORA (reserva de hedge) e a parte inefetiva, um percentual
 *    informado no contrato, vai para o resultado. Nos swaps, os juros apropriados (accrual das pontas) vão direto para
 *    o resultado financeiro, acompanhando os juros da dívida protegida; só a marcação a mercado excedente passa por ORA.
 *    No vencimento do NDF, a reserva acumulada é reclassificada para a linha do objeto protegido (receita de exportação
 *    ou custo do imobilizado);
 *  - hedge de valor justo e hedge econômico (sem designação): tudo no resultado financeiro.
 * Os valores de ORA estão brutos de impostos diferidos.
 */

/** Componentes acumulados desde a contratação até a data */
export interface AcumuladoDerivativo {
  valorJusto: number;
  premiosPagos: number;
  premiosRecebidos: number;
  liquidacoesRecebidas: number;
  liquidacoesPagas: number;
  /** Ganho ou perda acumulado: valor justo − prêmios pagos + prêmios recebidos + liquidações recebidas − liquidações pagas */
  variacao: number;
  /** Juros líquidos apropriados (valor na curva da ponta ativa − ponta passiva) – só swaps */
  accrual: number;
  /** Parte efetiva reconhecida em ORA (hedge de fluxo de caixa) */
  oraReconhecida: number;
  /** ORA reclassificada para o resultado no vencimento (linha do objeto protegido) */
  oraReclassificada: number;
  /** Parte inefetiva do hedge de fluxo de caixa, reconhecida no resultado */
  inefetividade: number;
  /** Futuros: ajustes diários acumulados (positivo = recebido) */
  ajusteFuturos: number;
}

const ZERO: AcumuladoDerivativo = {
  valorJusto: 0,
  premiosPagos: 0,
  premiosRecebidos: 0,
  liquidacoesRecebidas: 0,
  liquidacoesPagas: 0,
  variacao: 0,
  accrual: 0,
  oraReconhecida: 0,
  oraReclassificada: 0,
  inefetividade: 0,
  ajusteFuturos: 0,
};

/** Ajuste acumulado do futuro na data (congelado no vencimento) */
export function ajusteAcumuladoAte(c: ContratoFuturo, data: string): number {
  if (data < c.dataContratacao) return 0;
  const pos = precificar(c, data);
  return pos.liquidacao ? pos.liquidacao.valor : (pos.futuro?.ajusteAcumulado ?? 0);
}

/** Ajuste líquido de cada mês do futuro, da contratação até a data (positivo = recebido; negativo = pago) */
export function ajustesMensais(c: ContratoFuturo, ate: string): { data: string; valor: number }[] {
  if (ate < c.dataContratacao) return [];
  const pontos = finsDeMesEntre(c.dataContratacao, ate);
  if (!pontos.length) pontos.push(ate);
  const out: { data: string; valor: number }[] = [];
  let anterior = 0;
  for (const p of pontos) {
    const acumulado = ajusteAcumuladoAte(c, p);
    // Depois do vencimento não há mais ajuste: o mês do vencimento carrega o último
    if (acumulado !== anterior) out.push({ data: p > c.vencimento ? c.vencimento : p, valor: acumulado - anterior });
    anterior = acumulado;
  }
  return out;
}

const cacheAcumulado = new Map<string, AcumuladoDerivativo>();

/** Componentes da movimentação acumulados desde a contratação até a data */
export function acumuladoAte(c: ContratoDerivativo, data: string): AcumuladoDerivativo {
  if (data < c.dataContratacao) return ZERO;
  const chave = `${c.id}|${data}`;
  const hit = cacheAcumulado.get(chave);
  if (hit) return hit;

  const pos = precificar(c, data);
  let premiosPagos = 0;
  let premiosRecebidos = 0;
  let liquidacoesRecebidas = 0;
  let liquidacoesPagas = 0;
  let ajusteFuturos = 0;

  if (c.tipo === "Opção") {
    if (c.posicao === "comprada") premiosPagos = c.premio;
    else premiosRecebidos = c.premio;
  }
  if (c.tipo === "Futuro") {
    for (const a of ajustesMensais(c, data)) {
      if (a.valor >= 0) liquidacoesRecebidas += a.valor;
      else liquidacoesPagas -= a.valor;
      ajusteFuturos += a.valor;
    }
  } else if (pos.liquidacao) {
    if (pos.liquidacao.valor >= 0) liquidacoesRecebidas = pos.liquidacao.valor;
    else liquidacoesPagas = -pos.liquidacao.valor;
  }

  const variacao = pos.valorJusto - premiosPagos + premiosRecebidos + liquidacoesRecebidas - liquidacoesPagas;
  // Accrual do swap: valor na curva líquido; no vencimento é a própria liquidação
  const accrual = pos.memoria.tipo === "Swap" ? pos.memoria.valorCurva : 0;

  let oraReconhecida = 0;
  let oraReclassificada = 0;
  let inefetividade = 0;
  if (c.hedgeAccounting === "fluxo-de-caixa") {
    const inefetiva = c.parcelaInefetiva ?? 0;
    const marcacao = variacao - accrual;
    oraReconhecida = (1 - inefetiva) * marcacao;
    inefetividade = inefetiva * marcacao;
    if (pos.status === "liquidado") oraReclassificada = oraReconhecida;
  }

  const ac: AcumuladoDerivativo = {
    valorJusto: pos.valorJusto,
    premiosPagos,
    premiosRecebidos,
    liquidacoesRecebidas,
    liquidacoesPagas,
    variacao,
    accrual,
    oraReconhecida,
    oraReclassificada,
    inefetividade,
    ajusteFuturos,
  };
  cacheAcumulado.set(chave, ac);
  return ac;
}

/** Saldo da reserva de hedge de fluxo de caixa em ORA (bruto de impostos) na data */
export function reservaORA(c: ContratoDerivativo, data: string): number {
  const ac = acumuladoAte(c, data);
  return ac.oraReconhecida - ac.oraReclassificada;
}

// ---------------------------------------------------------------------------
// Movimentação do período
// ---------------------------------------------------------------------------

export interface ValoresMovimentacao {
  /** Valor justo na data inicial */
  saldoInicial: number;
  premiosPagos: number;
  premiosRecebidos: number;
  /** Variação do valor justo reconhecida no resultado financeiro (inclui accrual dos swaps e inefetividade) */
  variacaoResultado: number;
  /** Variação do valor justo reconhecida em ORA (parte efetiva do hedge de fluxo de caixa) */
  variacaoORA: number;
  /** variacaoResultado + variacaoORA */
  variacaoValorJusto: number;
  /** Liquidações recebidas no vencimento e ajustes diários recebidos (futuros) */
  liquidacoesRecebidas: number;
  /** Liquidações pagas no vencimento e ajustes diários pagos (futuros) */
  liquidacoesPagas: number;
  /** Valor justo na data final */
  saldoFinal: number;
  /** Do resultado: juros líquidos apropriados dos swaps (accrual) */
  accrualSwaps: number;
  /** Do resultado: parte inefetiva do hedge de fluxo de caixa */
  inefetividade: number;
  /** Do resultado e das liquidações: ajustes diários líquidos dos futuros */
  ajusteFuturos: number;
  /** Reserva de hedge em ORA: saldo inicial + variacaoORA − oraReclassificada = saldo final */
  oraInicial: number;
  oraReclassificada: number;
  oraFinal: number;
}

export interface MovDerivativo extends ValoresMovimentacao {
  c: ContratoDerivativo;
}

const CAMPOS: (keyof ValoresMovimentacao)[] = [
  "saldoInicial",
  "premiosPagos",
  "premiosRecebidos",
  "variacaoResultado",
  "variacaoORA",
  "variacaoValorJusto",
  "liquidacoesRecebidas",
  "liquidacoesPagas",
  "saldoFinal",
  "accrualSwaps",
  "inefetividade",
  "ajusteFuturos",
  "oraInicial",
  "oraReclassificada",
  "oraFinal",
];

function valoresZerados(): ValoresMovimentacao {
  return Object.fromEntries(CAMPOS.map((k) => [k, 0])) as unknown as ValoresMovimentacao;
}

function somar(linhas: ValoresMovimentacao[]): ValoresMovimentacao {
  const t = valoresZerados();
  for (const l of linhas) for (const k of CAMPOS) t[k] += l[k];
  return t;
}

/** Movimentação do contrato no intervalo (inicio, fim] */
export function movimentacaoContrato(c: ContratoDerivativo, inicio: string, fim: string): MovDerivativo {
  const a = acumuladoAte(c, inicio);
  const b = acumuladoAte(c, fim);
  const premiosPagos = b.premiosPagos - a.premiosPagos;
  const premiosRecebidos = b.premiosRecebidos - a.premiosRecebidos;
  const liquidacoesRecebidas = b.liquidacoesRecebidas - a.liquidacoesRecebidas;
  const liquidacoesPagas = b.liquidacoesPagas - a.liquidacoesPagas;
  // A variação é o termo que fecha a identidade do roll-forward
  const variacaoValorJusto = b.valorJusto - a.valorJusto - premiosPagos + premiosRecebidos + liquidacoesRecebidas - liquidacoesPagas;
  const variacaoORA = b.oraReconhecida - a.oraReconhecida;
  const oraReclassificada = b.oraReclassificada - a.oraReclassificada;
  const oraInicial = a.oraReconhecida - a.oraReclassificada;
  return {
    c,
    saldoInicial: a.valorJusto,
    premiosPagos,
    premiosRecebidos,
    variacaoResultado: variacaoValorJusto - variacaoORA,
    variacaoORA,
    variacaoValorJusto,
    liquidacoesRecebidas,
    liquidacoesPagas,
    saldoFinal: b.valorJusto,
    accrualSwaps: b.accrual - a.accrual,
    inefetividade: b.inefetividade - a.inefetividade,
    ajusteFuturos: b.ajusteFuturos - a.ajusteFuturos,
    oraInicial,
    oraReclassificada,
    oraFinal: oraInicial + variacaoORA - oraReclassificada,
  };
}

/** Contrato com saldo ou movimento no intervalo (inicio, fim]: contratado até o fim e não vencido até o início */
export function movimentaNoPeriodo(c: ContratoDerivativo, inicio: string, fim: string): boolean {
  return c.dataContratacao <= fim && c.vencimento > inicio;
}

export interface MovimentacaoPorTipo extends ValoresMovimentacao {
  tipo: TipoDerivativo;
  contratos: number;
}

export interface MovimentacaoDerivativos {
  inicio: string;
  fim: string;
  /** Uma linha por contrato com saldo ou movimento no período */
  linhas: MovDerivativo[];
  total: ValoresMovimentacao;
  /** Totais por tipo de instrumento (NDF, swap, opção e futuro) */
  porTipo: MovimentacaoPorTipo[];
}

/** D01 – roll-forward do valor justo no intervalo (inicio, fim] */
export function movimentacaoDerivativos(contratos: ContratoDerivativo[], inicio: string, fim: string): MovimentacaoDerivativos {
  const linhas = contratos.filter((c) => movimentaNoPeriodo(c, inicio, fim)).map((c) => movimentacaoContrato(c, inicio, fim));
  return {
    inicio,
    fim,
    linhas,
    total: somar(linhas),
    porTipo: TIPOS_DERIVATIVO.map((tipo) => {
      const doTipo = linhas.filter((l) => l.c.tipo === tipo);
      return { tipo, contratos: doTipo.length, ...somar(doTipo) };
    }),
  };
}

/** Diferença da identidade do roll-forward (deve ser zero) */
export function diferencaRollforward(m: ValoresMovimentacao): number {
  return m.saldoInicial + m.premiosPagos - m.premiosRecebidos + m.variacaoValorJusto - m.liquidacoesRecebidas + m.liquidacoesPagas - m.saldoFinal;
}

/** Diferença da identidade da reserva de ORA (deve ser zero) */
export function diferencaReservaORA(m: ValoresMovimentacao): number {
  return m.oraInicial + m.variacaoORA - m.oraReclassificada - m.oraFinal;
}

export interface MovimentoMensal extends ValoresMovimentacao {
  /** Mês (AAAA-MM) e data final do intervalo */
  mes: string;
  data: string;
}

/** Movimentação mês a mês no intervalo (inicio, fim] – para gráficos; a soma dos meses é a movimentação do período */
export function movimentacaoMensal(contratos: ContratoDerivativo[], inicio: string, fim: string): MovimentoMensal[] {
  const out: MovimentoMensal[] = [];
  let de = inicio;
  for (const ate of finsDeMesEntre(inicio, fim)) {
    out.push({ mes: ate.slice(0, 7), data: ate, ...movimentacaoDerivativos(contratos, de, ate).total });
    de = ate;
  }
  return out;
}

// ---------------------------------------------------------------------------
// Margem de garantia (B3)
// ---------------------------------------------------------------------------

export interface MovimentoMargem {
  c: ContratoFuturo;
  saldoInicial: number;
  depositos: number;
  /** Devoluções (valor positivo), incluindo a devolução integral no vencimento */
  devolucoes: number;
  saldoFinal: number;
}

/** Movimentação da margem de garantia depositada na B3 no intervalo (inicio, fim] */
export function movimentacaoMargem(contratos: ContratoDerivativo[], inicio: string, fim: string): { linhas: MovimentoMargem[]; total: Omit<MovimentoMargem, "c"> } {
  const linhas: MovimentoMargem[] = [];
  for (const c of contratos) {
    if (c.tipo !== "Futuro" || !movimentaNoPeriodo(c, inicio, fim)) continue;
    const saldoInicial = margemDepositada(c, inicio);
    const saldoFinal = margemDepositada(c, fim);
    const noPeriodo = c.margem.filter((d) => d.data > inicio && d.data <= fim && d.data < c.vencimento);
    const depositos = noPeriodo.filter((d) => d.valor > 0).reduce((s, d) => s + d.valor, 0);
    // A devolução fecha o saldo: devoluções parciais do período + devolução integral no vencimento
    const devolucoes = saldoInicial + depositos - saldoFinal;
    linhas.push({ c, saldoInicial, depositos, devolucoes, saldoFinal });
  }
  const soma = (fn: (l: MovimentoMargem) => number) => linhas.reduce((s, l) => s + fn(l), 0);
  return {
    linhas,
    total: {
      saldoInicial: soma((l) => l.saldoInicial),
      depositos: soma((l) => l.depositos),
      devolucoes: soma((l) => l.devolucoes),
      saldoFinal: soma((l) => l.saldoFinal),
    },
  };
}
