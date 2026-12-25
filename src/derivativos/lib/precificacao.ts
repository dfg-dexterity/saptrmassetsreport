import { CDI_MENSAL, IPCA_12M_MENSAL, valorDoMes } from "../../shared/data/mercado";
import { addMonths, diffDays, fromDay, isBusinessDay, toDay } from "../../shared/lib/dates";
import type { MoedaEstrangeira } from "../../shared/lib/taxas";
import {
  descricaoPonta,
  type ContratoDerivativo,
  type ContratoFuturo,
  type ContratoNDF,
  type ContratoOpcao,
  type ContratoSwap,
  type PontaSwap,
  type TipoDerivativo,
} from "../data/contratos";
import {
  cupomCambial,
  fatorCupom,
  fatorJuroReal,
  fatorPre,
  margemPorContrato,
  mercadoNaData,
  taxaJuroReal,
  taxaPre,
  taxaTermo,
  volatilidadeUSD,
  type MercadoDerivativos,
} from "../data/mercado";
import { diasUteis } from "./calendario";

/**
 * Motor de marcação a mercado dos derivativos (valor justo – CPC 46).
 *
 * Dados de mercado da data (`data/mercado.ts`): câmbio à vista = PTAX; curva pré por dias úteis (a.a., base 252,
 * interpolação flat forward); cupom cambial em dólar e em euro por dias corridos (linear, base 360); curva de juro
 * real (cupom de IPCA, base 252) e volatilidade implícita do dólar. Convenções por instrumento:
 *
 * - Câmbio a termo: F = S × (1 + pré)^(du/252) / (1 + cupom × dc/360).
 * - NDF comprado em moeda estrangeira: MTM = N × (F − K) / (1 + pré)^(du/252); vendido: sinal oposto.
 *   Liquidação no vencimento: N × (PTAX do fixing − K) para o comprado.
 * - Swap (liquidação única): MTM = VP(ponta ativa) − VP(ponta passiva). Cada ponta é atualizada da contratação até a
 *   data com o índice realizado (CDI acumulado pelas médias mensais, IPCA, PTAX), projetada até o vencimento pela curva
 *   e descontada:
 *     · % do CDI: com 100% vale o valor na curva (par); com outro percentual p, projeta-se p × CDI diário da curva
 *       pré e desconta-se pela pré;
 *     · prefixada: VF = N × (1 + k)^(du total/252); VP = VF / (1 + pré)^(du/252);
 *     · cambial: VF em moeda = N em moeda × (1 + c × dc total/360); VP = VF × câmbio à vista / (1 + cupom × dc/360);
 *     · IPCA: VP = valor atualizado pelo IPCA até a data × (1 + k)^(du/252) / (1 + juro real)^(du/252).
 *   O "valor na curva" (accrual) de cada ponta fica guardado na memória de cálculo.
 * - Opções de dólar: Garman-Kohlhagen com as taxas contínuas equivalentes à pré e ao cupom cambial; prazo em anos de
 *   252 dias úteis; MTM = N × prêmio (positivo para a comprada, negativo para a vendida). O prêmio contratado é pago
 *   ou recebido na contratação.
 * - Futuros (B3): ajuste diário – o valor justo no balanço é zero após o ajuste. O motor guarda o ajuste acumulado
 *   desde a contratação (dólar futuro: N × (cotação − cotação de entrada); DI1: PU do dia − PU de entrada corrigido pelo
 *   CDI) e a margem de garantia, que é um ativo separado.
 * - Sinal: MTM positivo = ativo (a receber); negativo = passivo (a pagar). Circulante × não circulante pelo vencimento:
 *   até 12 meses da data = circulante (CPC 26).
 * - Índices realizados: CDI capitalizado por dia útil com a média mensal importada do SAP; IPCA 12 meses do mês como
 *   taxa anual, pro rata por dia corrido (base 365) – a mesma convenção do motor de Captações.
 *
 * Contratos vencidos têm valor justo zero e a liquidação registrada pelo valor apurado no vencimento (fixing).
 */

// ---------------------------------------------------------------------------
// Índices realizados
// ---------------------------------------------------------------------------

const cacheFatores = new Map<string, number>();

/** Fator acumulado de `percentual` do CDI no intervalo [de, ate): dias úteis, CDI médio do mês (a.a., base 252) */
export function fatorCDI(de: string, ate: string, percentual = 1): number {
  if (ate <= de) return 1;
  const k = `cdi|${de}|${ate}|${percentual}`;
  const hit = cacheFatores.get(k);
  if (hit !== undefined) return hit;
  const a = toDay(de);
  const b = toDay(ate);
  let fator = 1;
  let mes = "";
  let diario = 0;
  for (let d = a; d < b; d++) {
    if (!isBusinessDay(d)) continue;
    const chave = fromDay(d).slice(0, 7);
    if (chave !== mes) {
      mes = chave;
      diario = Math.pow(1 + valorDoMes(CDI_MENSAL, mes), 1 / 252) - 1;
    }
    fator *= 1 + percentual * diario;
  }
  cacheFatores.set(k, fator);
  return fator;
}

/** Fator de correção pelo IPCA no intervalo [de, ate): IPCA 12 meses do mês como taxa anual, pro rata por dia corrido (base 365) */
export function fatorIPCA(de: string, ate: string): number {
  if (ate <= de) return 1;
  const k = `ipca|${de}|${ate}`;
  const hit = cacheFatores.get(k);
  if (hit !== undefined) return hit;
  const a = toDay(de);
  const b = toDay(ate);
  let log = 0;
  let mes = "";
  let diario = 0;
  for (let d = a; d < b; d++) {
    const chave = fromDay(d).slice(0, 7);
    if (chave !== mes) {
      mes = chave;
      diario = Math.log(1 + valorDoMes(IPCA_12M_MENSAL, mes)) / 365;
    }
    log += diario;
  }
  const fator = Math.exp(log);
  cacheFatores.set(k, fator);
  return fator;
}

// ---------------------------------------------------------------------------
// Tipos: memória de cálculo e posição
// ---------------------------------------------------------------------------

export type StatusContrato = "a-contratar" | "ativo" | "liquidado";

export interface MemoriaNDF {
  tipo: "NDF";
  moeda: MoedaEstrangeira;
  posicao: "comprado" | "vendido";
  /** Nocional em moeda estrangeira */
  nocional: number;
  diasUteis: number;
  diasCorridos: number;
  /** Câmbio à vista (PTAX) */
  spot: number;
  /** Taxa pré a.a. (base 252) no prazo */
  taxaPre: number;
  /** (1 + pré)^(du/252) */
  fatorPre: number;
  /** Cupom cambial linear a.a. (base 360) no prazo */
  cupomCambial: number;
  /** 1 + cupom × dc/360 */
  fatorCupom: number;
  /** Taxa a termo de mercado: F = S × fatorPre / fatorCupom */
  taxaTermoMercado: number;
  /** Taxa a termo contratada (K) */
  taxaTermoContratada: number;
  /** 1 / fatorPre */
  fatorDesconto: number;
  /** VP da ponta em moeda estrangeira: N × F × fator de desconto (= N × S / fatorCupom) */
  vpPontaMoeda: number;
  /** VP da ponta em reais: N × K × fator de desconto */
  vpPontaReais: number;
  /** Valor futuro no vencimento: N × (F − K) para o comprado; sinal oposto para o vendido */
  valorFuturo: number;
  /** MTM = valor futuro × fator de desconto */
  valorPresente: number;
}

export interface MemoriaPonta {
  indexador: PontaSwap["indexador"];
  /** Ex.: "90,00% do CDI", "Pré 13,20% a.a.", "US$ + 5,00% a.a.", "IPCA + 6,20% a.a." */
  descricao: string;
  /** Nocional em reais */
  nocional: number;
  /** Nocional em moeda estrangeira (só na ponta cambial) */
  nocionalMoeda: number | null;
  diasUteisTotais: number;
  diasUteisDecorridos: number;
  /** Dias úteis da data ao vencimento */
  diasUteis: number;
  diasCorridosTotais: number;
  diasCorridosDecorridos: number;
  /** Dias corridos da data ao vencimento */
  diasCorridos: number;
  /** Índice realizado da contratação até a data: CDI acumulado, IPCA acumulado ou variação da PTAX (1 na prefixada) */
  fatorIndice: number;
  /** Juros apropriados até a data: taxa pré, cupom ou taxa sobre o IPCA (1 na ponta CDI) */
  fatorJuros: number;
  /** Valor na curva (accrual) em reais = nocional × fatorIndice × fatorJuros */
  valorCurva: number;
  /** Taxa de mercado usada na projeção do indexador (pré da curva na ponta % do CDI); null quando a ponta não projeta índice */
  taxaProjecao: number | null;
  /** Fator de projeção da data ao vencimento */
  fatorProjecao: number;
  /** Valor futuro no vencimento em reais (ponta cambial ao câmbio à vista; ponta IPCA a preços da data) */
  valorFuturo: number;
  /** Taxa de desconto: pré (pontas CDI e prefixada), cupom cambial ou juro real */
  taxaDesconto: number;
  fatorDesconto: number;
  valorPresente: number;
  /** Câmbio à vista usado (só na ponta cambial) */
  spot: number | null;
}

export interface MemoriaSwap {
  tipo: "Swap";
  diasUteis: number;
  diasCorridos: number;
  ativa: MemoriaPonta;
  passiva: MemoriaPonta;
  /** Valor na curva líquido (accrual): ponta ativa − ponta passiva */
  valorCurva: number;
  /** MTM = VP(ponta ativa) − VP(ponta passiva) */
  valorPresente: number;
}

export interface MemoriaOpcao {
  tipo: "Opção";
  classe: "call" | "put";
  posicao: "comprada" | "vendida";
  /** Nocional em dólar */
  nocional: number;
  diasUteis: number;
  diasCorridos: number;
  /** Prazo em anos (du/252) */
  prazoAnos: number;
  spot: number;
  strike: number;
  volatilidade: number;
  taxaPre: number;
  fatorPre: number;
  cupomCambial: number;
  fatorCupom: number;
  /** Taxas contínuas equivalentes (a.a.) usadas no Garman-Kohlhagen */
  taxaPreContinua: number;
  cupomContinuo: number;
  /** Câmbio a termo de mercado */
  taxaTermoMercado: number;
  d1: number;
  d2: number;
  /** N(d1) e N(d2) */
  nd1: number;
  nd2: number;
  /** Prêmio de mercado por dólar (R$) */
  premioUnitario: number;
  /** Delta da opção por dólar (call positivo, put negativo), do ponto de vista do titular */
  delta: number;
  /** Valor intrínseco a termo descontado, com o sinal da posição (R$) */
  valorIntrinseco: number;
  /** Valor no tempo, com o sinal da posição (R$) */
  valorTempo: number;
  /** Prêmio contratado (R$), pago (comprada) ou recebido (vendida) na contratação */
  premioContratado: number;
  /** MTM = ±N × prêmio de mercado */
  valorPresente: number;
}

export interface MemoriaFuturo {
  tipo: "Futuro";
  ativo: ContratoFuturo["ativo"];
  posicao: "comprado" | "vendido";
  quantidade: number;
  tamanhoContrato: number;
  diasUteis: number;
  diasCorridos: number;
  /** DOL: cotação de entrada (R$/US$); DI1: taxa de entrada a.a. */
  precoEntrada: number;
  /** DOL: cotação de ajuste (câmbio a termo); DI1: taxa de ajuste a.a. */
  precoAjuste: number;
  /** DI1: PU de entrada e PU de ajuste (R$ por contrato) */
  puEntrada: number | null;
  puAjuste: number | null;
  /** DI1: CDI acumulado da contratação até a data (corrige o PU de entrada) */
  fatorCDI: number | null;
  /** DOL: câmbio à vista */
  spot: number | null;
  taxaPre: number;
  fatorPre: number;
  /** DOL: cupom cambial e fator do cupom */
  cupomCambial: number | null;
  fatorCupom: number | null;
  /** Ajustes diários acumulados desde a contratação (positivo = recebido) */
  ajusteAcumulado: number;
  /** Valor justo no balanço após o ajuste diário: sempre zero */
  valorPresente: number;
}

export type MemoriaCalculo = MemoriaNDF | MemoriaSwap | MemoriaOpcao | MemoriaFuturo;

/** Dados próprios dos futuros (B3) */
export interface PosicaoFuturo {
  /** Ajustes diários acumulados desde a contratação (positivo = recebido; negativo = pago) */
  ajusteAcumulado: number;
  /** DOL: cotação de ajuste; DI1: taxa de ajuste */
  precoAjuste: number;
  /** Margem de garantia depositada na B3 (ativo separado) */
  margemDepositada: number;
  /** Margem exigida pela B3 na data: quantidade × margem por contrato */
  margemRequerida: number;
  /** Chamada de margem pendente: exigida − depositada, quando positiva */
  chamadaMargem: number;
  /** Excedente de margem: depositada − exigida, quando positivo */
  excessoMargem: number;
}

/** Liquidação financeira no vencimento (futuros: total dos ajustes diários) */
export interface Liquidacao {
  data: string;
  /** Positivo = recebido; negativo = pago */
  valor: number;
  /** PTAX de fechamento do mês do vencimento, usada no fixing dos instrumentos cambiais */
  ptaxFixing: number | null;
  descricao: string;
}

export interface PosicaoDerivativo {
  c: ContratoDerivativo;
  /** Data da posição */
  data: string;
  status: StatusContrato;
  /** Data em que a memória foi calculada: a da posição, limitada à contratação e ao vencimento */
  dataCalculo: string;
  /** Nocional em reais (moeda estrangeira convertida pela PTAX da data) */
  nocionalBRL: number;
  /** Valor justo (MTM) em reais: positivo = ativo; negativo = passivo. Futuros e contratos vencidos = 0 */
  valorJusto: number;
  /** Valor justo ativo (a receber) e passivo (a pagar), ambos em valores positivos */
  ativo: number;
  passivo: number;
  /** Vencimento em até 12 meses da data (CPC 26) */
  circulante: boolean;
  ativoCirculante: number;
  ativoNaoCirculante: number;
  passivoCirculante: number;
  passivoNaoCirculante: number;
  /** Dias úteis e corridos da data ao vencimento */
  diasUteis: number;
  diasCorridos: number;
  /** Valor presente da ponta ativa e da ponta passiva (valorJusto = vpAtiva − vpPassiva; futuros = 0) */
  vpAtiva: number;
  vpPassiva: number;
  /** Valor na curva líquido (accrual) – só swaps */
  valorCurva: number | null;
  memoria: MemoriaCalculo;
  /** Ajuste acumulado e margem – só futuros */
  futuro: PosicaoFuturo | null;
  /** Liquidação no vencimento – só contratos vencidos */
  liquidacao: Liquidacao | null;
}

// ---------------------------------------------------------------------------
// Distribuição normal
// ---------------------------------------------------------------------------

/** Função de distribuição acumulada da normal padrão (Abramowitz & Stegun 26.2.17, erro < 7,5 × 10⁻⁸) */
export function normalAcumulada(x: number): number {
  const t = 1 / (1 + 0.2316419 * Math.abs(x));
  const d = 0.3989422804014327 * Math.exp((-x * x) / 2);
  const p = d * t * (0.31938153 + t * (-0.356563782 + t * (1.781477937 + t * (-1.821255978 + t * 1.330274429))));
  return x >= 0 ? 1 - p : p;
}

// ---------------------------------------------------------------------------
// Memória de cálculo por tipo
// ---------------------------------------------------------------------------

function memoriaNDF(c: ContratoNDF, data: string, m: MercadoDerivativos): MemoriaNDF {
  const du = diasUteis(data, c.vencimento);
  const dc = Math.max(0, diffDays(data, c.vencimento));
  const fPre = fatorPre(m, du);
  const fCupom = fatorCupom(m, c.moeda, dc);
  const termo = taxaTermo(m, c.moeda, du, dc);
  const sinal = c.posicao === "comprado" ? 1 : -1;
  const fatorDesconto = 1 / fPre;
  const valorFuturo = sinal * c.nocional * (termo - c.taxaTermo);
  return {
    tipo: "NDF",
    moeda: c.moeda,
    posicao: c.posicao,
    nocional: c.nocional,
    diasUteis: du,
    diasCorridos: dc,
    spot: m.spot[c.moeda],
    taxaPre: taxaPre(m, du),
    fatorPre: fPre,
    cupomCambial: cupomCambial(m, c.moeda, dc),
    fatorCupom: fCupom,
    taxaTermoMercado: termo,
    taxaTermoContratada: c.taxaTermo,
    fatorDesconto,
    vpPontaMoeda: c.nocional * termo * fatorDesconto,
    vpPontaReais: c.nocional * c.taxaTermo * fatorDesconto,
    valorFuturo,
    valorPresente: valorFuturo * fatorDesconto,
  };
}

function memoriaPonta(p: PontaSwap, c: ContratoSwap, data: string, m: MercadoDerivativos): MemoriaPonta {
  const duTotais = diasUteis(c.dataContratacao, c.vencimento);
  const duDecorridos = diasUteis(c.dataContratacao, data);
  const du = diasUteis(data, c.vencimento);
  const dcTotais = diffDays(c.dataContratacao, c.vencimento);
  const dcDecorridos = Math.max(0, diffDays(c.dataContratacao, data));
  const dc = Math.max(0, diffDays(data, c.vencimento));
  const pre = taxaPre(m, du);
  const fPre = fatorPre(m, du);
  const base = {
    indexador: p.indexador,
    descricao: descricaoPonta(p),
    nocional: c.nocional,
    diasUteisTotais: duTotais,
    diasUteisDecorridos: duDecorridos,
    diasUteis: du,
    diasCorridosTotais: dcTotais,
    diasCorridosDecorridos: dcDecorridos,
    diasCorridos: dc,
  };
  switch (p.indexador) {
    case "CDI": {
      const fatorIndice = fatorCDI(c.dataContratacao, data, p.percentual);
      const valorCurva = c.nocional * fatorIndice;
      // p × CDI diário implícito na pré do prazo; com p = 100% a projeção e o desconto se anulam (valor na curva)
      const diario = Math.pow(1 + pre, 1 / 252) - 1;
      const fatorProjecao = p.percentual === 1 ? fPre : Math.pow(1 + p.percentual * diario, du);
      const valorFuturo = valorCurva * fatorProjecao;
      return {
        ...base,
        nocionalMoeda: null,
        fatorIndice,
        fatorJuros: 1,
        valorCurva,
        taxaProjecao: pre,
        fatorProjecao,
        valorFuturo,
        taxaDesconto: pre,
        fatorDesconto: 1 / fPre,
        valorPresente: p.percentual === 1 ? valorCurva : valorFuturo / fPre,
        spot: null,
      };
    }
    case "Pré": {
      const fatorJuros = Math.pow(1 + p.taxa, duDecorridos / 252);
      const valorCurva = c.nocional * fatorJuros;
      const fatorProjecao = Math.pow(1 + p.taxa, du / 252);
      const valorFuturo = valorCurva * fatorProjecao;
      return {
        ...base,
        nocionalMoeda: null,
        fatorIndice: 1,
        fatorJuros,
        valorCurva,
        taxaProjecao: null,
        fatorProjecao,
        valorFuturo,
        taxaDesconto: pre,
        fatorDesconto: 1 / fPre,
        valorPresente: valorFuturo / fPre,
        spot: null,
      };
    }
    case "Cambial": {
      const spot = m.spot[p.moeda];
      const nocionalMoeda = c.nocional / p.ptaxInicial;
      const fatorJuros = 1 + (p.cupom * dcDecorridos) / 360;
      const fatorIndice = spot / p.ptaxInicial;
      const valorCurva = c.nocional * fatorIndice * fatorJuros;
      const fatorProjecao = (1 + (p.cupom * dcTotais) / 360) / fatorJuros;
      const valorFuturo = valorCurva * fatorProjecao;
      const fCupom = fatorCupom(m, p.moeda, dc);
      return {
        ...base,
        nocionalMoeda,
        fatorIndice,
        fatorJuros,
        valorCurva,
        taxaProjecao: null,
        fatorProjecao,
        valorFuturo,
        taxaDesconto: cupomCambial(m, p.moeda, dc),
        fatorDesconto: 1 / fCupom,
        valorPresente: valorFuturo / fCupom,
        spot,
      };
    }
    case "IPCA": {
      const fatorIndice = fatorIPCA(c.dataContratacao, data);
      const fatorJuros = Math.pow(1 + p.taxa, duDecorridos / 252);
      const valorCurva = c.nocional * fatorIndice * fatorJuros;
      const fatorProjecao = Math.pow(1 + p.taxa, du / 252);
      const valorFuturo = valorCurva * fatorProjecao;
      const fReal = fatorJuroReal(m, du);
      return {
        ...base,
        nocionalMoeda: null,
        fatorIndice,
        fatorJuros,
        valorCurva,
        taxaProjecao: null,
        fatorProjecao,
        valorFuturo,
        taxaDesconto: taxaJuroReal(m, du),
        fatorDesconto: 1 / fReal,
        valorPresente: valorFuturo / fReal,
        spot: null,
      };
    }
  }
}

function memoriaSwap(c: ContratoSwap, data: string, m: MercadoDerivativos): MemoriaSwap {
  const ativa = memoriaPonta(c.pontaAtiva, c, data, m);
  const passiva = memoriaPonta(c.pontaPassiva, c, data, m);
  return {
    tipo: "Swap",
    diasUteis: ativa.diasUteis,
    diasCorridos: ativa.diasCorridos,
    ativa,
    passiva,
    valorCurva: ativa.valorCurva - passiva.valorCurva,
    valorPresente: ativa.valorPresente - passiva.valorPresente,
  };
}

function memoriaOpcao(c: ContratoOpcao, data: string, m: MercadoDerivativos): MemoriaOpcao {
  const du = diasUteis(data, c.vencimento);
  const dc = Math.max(0, diffDays(data, c.vencimento));
  const prazoAnos = du / 252;
  const spot = m.spot[c.moeda];
  const fPre = fatorPre(m, du);
  const fCupom = fatorCupom(m, c.moeda, dc);
  const termo = taxaTermo(m, c.moeda, du, dc);
  const vol = volatilidadeUSD(m, dc);
  const descontoPre = 1 / fPre;
  const descontoCupom = 1 / fCupom;
  const call = c.classe === "call";
  let d1 = 0;
  let d2 = 0;
  let nd1: number;
  let nd2: number;
  let premioUnitario: number;
  let delta: number;
  if (du > 0) {
    const desvio = vol * Math.sqrt(prazoAnos);
    d1 = (Math.log(termo / c.strike) + 0.5 * desvio * desvio) / desvio;
    d2 = d1 - desvio;
    nd1 = normalAcumulada(d1);
    nd2 = normalAcumulada(d2);
    premioUnitario = call ? descontoPre * (termo * nd1 - c.strike * nd2) : descontoPre * (c.strike * (1 - nd2) - termo * (1 - nd1));
    delta = call ? descontoCupom * nd1 : -descontoCupom * (1 - nd1);
  } else {
    // No vencimento a opção vale o valor intrínseco pela PTAX do fixing
    const exercida = call ? spot > c.strike : spot < c.strike;
    nd1 = call === exercida ? 1 : 0;
    nd2 = nd1;
    premioUnitario = exercida ? Math.abs(spot - c.strike) : 0;
    delta = exercida ? (call ? 1 : -1) : 0;
  }
  const sinal = c.posicao === "comprada" ? 1 : -1;
  const intrinsecoUnitario = descontoPre * Math.max(0, call ? termo - c.strike : c.strike - termo);
  const valorPresente = sinal * c.nocional * premioUnitario;
  const valorIntrinseco = sinal * c.nocional * intrinsecoUnitario;
  return {
    tipo: "Opção",
    classe: c.classe,
    posicao: c.posicao,
    nocional: c.nocional,
    diasUteis: du,
    diasCorridos: dc,
    prazoAnos,
    spot,
    strike: c.strike,
    volatilidade: vol,
    taxaPre: taxaPre(m, du),
    fatorPre: fPre,
    cupomCambial: cupomCambial(m, c.moeda, dc),
    fatorCupom: fCupom,
    taxaPreContinua: prazoAnos > 0 ? Math.log(fPre) / prazoAnos : Math.log(1 + taxaPre(m, du)),
    cupomContinuo: prazoAnos > 0 ? Math.log(fCupom) / prazoAnos : 0,
    taxaTermoMercado: termo,
    d1,
    d2,
    nd1,
    nd2,
    premioUnitario,
    delta,
    valorIntrinseco,
    valorTempo: valorPresente - valorIntrinseco,
    premioContratado: c.premio,
    valorPresente,
  };
}

/** PU do DI1: 100.000 descontado pela taxa a.a. (base 252) no prazo em dias úteis */
function puDI1(c: ContratoFuturo, taxa: number, du: number): number {
  return c.tamanhoContrato / Math.pow(1 + taxa, du / 252);
}

function memoriaFuturo(c: ContratoFuturo, data: string, m: MercadoDerivativos): MemoriaFuturo {
  const du = diasUteis(data, c.vencimento);
  const dc = Math.max(0, diffDays(data, c.vencimento));
  const pre = taxaPre(m, du);
  const fPre = fatorPre(m, du);
  const base = {
    tipo: "Futuro" as const,
    ativo: c.ativo,
    posicao: c.posicao,
    quantidade: c.quantidade,
    tamanhoContrato: c.tamanhoContrato,
    diasUteis: du,
    diasCorridos: dc,
    precoEntrada: c.precoEntrada,
    taxaPre: pre,
    fatorPre: fPre,
    valorPresente: 0,
  };
  if (c.ativo === "DOL") {
    const sinal = c.posicao === "comprado" ? 1 : -1;
    const cotacao = taxaTermo(m, "USD", du, dc);
    return {
      ...base,
      precoAjuste: cotacao,
      puEntrada: null,
      puAjuste: null,
      fatorCDI: null,
      spot: m.spot.USD,
      cupomCambial: cupomCambial(m, "USD", dc),
      fatorCupom: fatorCupom(m, "USD", dc),
      ajusteAcumulado: sinal * c.quantidade * c.tamanhoContrato * (cotacao - c.precoEntrada),
    };
  }
  // DI1: comprado em taxa = vendido em PU. Ajuste acumulado da posição em PU = PU do dia − PU de entrada corrigido pelo CDI
  const sinalPU = c.posicao === "comprado" ? -1 : 1;
  const puEntrada = puDI1(c, c.precoEntrada, diasUteis(c.dataContratacao, c.vencimento));
  const puAjuste = puDI1(c, pre, du);
  const cdiAcumulado = fatorCDI(c.dataContratacao, data);
  return {
    ...base,
    precoAjuste: pre,
    puEntrada,
    puAjuste,
    fatorCDI: cdiAcumulado,
    spot: null,
    cupomCambial: null,
    fatorCupom: null,
    ajusteAcumulado: sinalPU * c.quantidade * (puAjuste - puEntrada * cdiAcumulado),
  };
}

function calcularMemoria(c: ContratoDerivativo, data: string, m: MercadoDerivativos): MemoriaCalculo {
  switch (c.tipo) {
    case "NDF":
      return memoriaNDF(c, data, m);
    case "Swap":
      return memoriaSwap(c, data, m);
    case "Opção":
      return memoriaOpcao(c, data, m);
    case "Futuro":
      return memoriaFuturo(c, data, m);
  }
}

// ---------------------------------------------------------------------------
// Margem de garantia (futuros)
// ---------------------------------------------------------------------------

/** Margem de garantia depositada na B3 na data (zero antes da contratação e depois do vencimento, quando é devolvida) */
export function margemDepositada(c: ContratoFuturo, data: string): number {
  if (data < c.dataContratacao || data >= c.vencimento) return 0;
  return c.margem.filter((d) => d.data <= data).reduce((s, d) => s + d.valor, 0);
}

/** Margem exigida pela B3 na data: quantidade × margem por contrato vigente */
export function margemRequerida(c: ContratoFuturo, data: string): number {
  if (data < c.dataContratacao || data >= c.vencimento) return 0;
  return c.quantidade * margemPorContrato(c.ativo, data);
}

// ---------------------------------------------------------------------------
// Posição
// ---------------------------------------------------------------------------

export function statusNaData(c: ContratoDerivativo, data: string): StatusContrato {
  if (data < c.dataContratacao) return "a-contratar";
  if (data >= c.vencimento) return "liquidado";
  return "ativo";
}

/** Contrato em carteira na data: contratado e ainda não vencido */
export function ativoEm(c: ContratoDerivativo, data: string): boolean {
  return statusNaData(c, data) === "ativo";
}

function nocionalEmReais(c: ContratoDerivativo, m: MercadoDerivativos): number {
  return c.moedaNocional === "BRL" ? c.nocional : c.nocional * m.spot[c.moedaNocional];
}

function descricaoLiquidacao(c: ContratoDerivativo): string {
  switch (c.tipo) {
    case "NDF":
      return c.posicao === "comprado" ? "N × (PTAX do fixing − taxa a termo)" : "N × (taxa a termo − PTAX do fixing)";
    case "Swap":
      return "Ponta ativa − ponta passiva, pelo valor na curva no vencimento";
    case "Opção":
      return c.classe === "call" ? "N × máx(PTAX do fixing − strike; 0)" : "N × máx(strike − PTAX do fixing; 0)";
    case "Futuro":
      return "Total dos ajustes diários da contratação ao vencimento";
  }
}

function moedaDoFixing(c: ContratoDerivativo): MoedaEstrangeira | null {
  switch (c.tipo) {
    case "NDF":
      return c.moeda;
    case "Opção":
      return c.moeda;
    case "Futuro":
      return c.ativo === "DOL" ? "USD" : null;
    case "Swap":
      return c.pontaAtiva.indexador === "Cambial" ? c.pontaAtiva.moeda : c.pontaPassiva.indexador === "Cambial" ? c.pontaPassiva.moeda : null;
  }
}

const cachePosicoes = new Map<string, PosicaoDerivativo>();

/**
 * Marca o contrato a mercado na data. Sem `mercado`, usa os dados de mercado da própria data (com cache); com `mercado`
 * (cenários de sensibilidade), recalcula com as curvas informadas. Contrato ainda não contratado ou já vencido tem
 * valor justo zero; o vencido traz a liquidação apurada no fixing.
 */
export function precificar(c: ContratoDerivativo, data: string, mercado?: MercadoDerivativos): PosicaoDerivativo {
  const chave = `${c.id}|${data}`;
  if (!mercado) {
    const hit = cachePosicoes.get(chave);
    if (hit) return hit;
  }
  const status = statusNaData(c, data);
  const dataCalculo = status === "a-contratar" ? c.dataContratacao : status === "liquidado" ? c.vencimento : data;
  // Fora da vida do contrato a memória é a da contratação ou a do fixing, sempre com o mercado daquela data
  const m = status === "ativo" && mercado ? mercado : mercadoNaData(dataCalculo);
  const memoria = calcularMemoria(c, dataCalculo, m);
  const ativo = status === "ativo";

  const valorJusto = ativo && memoria.tipo !== "Futuro" ? memoria.valorPresente : 0;
  const circulante = c.vencimento <= addMonths(data, 12);
  const vjAtivo = Math.max(valorJusto, 0);
  const vjPassivo = Math.max(-valorJusto, 0);

  let vpAtiva = 0;
  let vpPassiva = 0;
  if (ativo) {
    if (memoria.tipo === "NDF") {
      vpAtiva = memoria.posicao === "comprado" ? memoria.vpPontaMoeda : memoria.vpPontaReais;
      vpPassiva = memoria.posicao === "comprado" ? memoria.vpPontaReais : memoria.vpPontaMoeda;
    } else if (memoria.tipo === "Swap") {
      vpAtiva = memoria.ativa.valorPresente;
      vpPassiva = memoria.passiva.valorPresente;
    } else if (memoria.tipo === "Opção") {
      vpAtiva = Math.max(memoria.valorPresente, 0);
      vpPassiva = Math.max(-memoria.valorPresente, 0);
    }
  }

  let futuro: PosicaoFuturo | null = null;
  if (c.tipo === "Futuro" && memoria.tipo === "Futuro") {
    const depositada = margemDepositada(c, data);
    const requerida = margemRequerida(c, data);
    futuro = {
      ajusteAcumulado: status === "a-contratar" ? 0 : memoria.ajusteAcumulado,
      precoAjuste: memoria.precoAjuste,
      margemDepositada: depositada,
      margemRequerida: requerida,
      chamadaMargem: Math.max(0, requerida - depositada),
      excessoMargem: Math.max(0, depositada - requerida),
    };
  }

  let liquidacao: Liquidacao | null = null;
  if (status === "liquidado") {
    const moeda = moedaDoFixing(c);
    liquidacao = {
      data: c.vencimento,
      valor: memoria.tipo === "Futuro" ? memoria.ajusteAcumulado : memoria.valorPresente,
      ptaxFixing: moeda ? m.spot[moeda] : null,
      descricao: descricaoLiquidacao(c),
    };
  }

  const pos: PosicaoDerivativo = {
    c,
    data,
    status,
    dataCalculo,
    nocionalBRL: nocionalEmReais(c, ativo ? m : mercadoNaData(data)),
    valorJusto,
    ativo: vjAtivo,
    passivo: vjPassivo,
    circulante,
    ativoCirculante: circulante ? vjAtivo : 0,
    ativoNaoCirculante: circulante ? 0 : vjAtivo,
    passivoCirculante: circulante ? vjPassivo : 0,
    passivoNaoCirculante: circulante ? 0 : vjPassivo,
    diasUteis: diasUteis(data, c.vencimento),
    diasCorridos: Math.max(0, diffDays(data, c.vencimento)),
    vpAtiva,
    vpPassiva,
    valorCurva: ativo && memoria.tipo === "Swap" ? memoria.valorCurva : null,
    memoria,
    futuro,
    liquidacao,
  };
  if (!mercado) cachePosicoes.set(chave, pos);
  return pos;
}

/** Posições dos contratos em carteira na data (contratados e não vencidos) */
export function posicoesDerivativos(contratos: ContratoDerivativo[], data: string, mercado?: MercadoDerivativos): PosicaoDerivativo[] {
  return contratos.filter((c) => ativoEm(c, data)).map((c) => precificar(c, data, mercado));
}

/**
 * Valor econômico da posição: o valor justo dos derivativos de balcão ou, nos futuros, o ajuste acumulado (o valor
 * justo no balanço é zero). É a base dos cenários de sensibilidade: o efeito de um choque num futuro é o ajuste
 * diário adicional que ele geraria.
 */
export function valorEconomico(pos: PosicaoDerivativo): number {
  return pos.futuro && pos.status === "ativo" ? pos.futuro.ajusteAcumulado : pos.valorJusto;
}

// ---------------------------------------------------------------------------
// Totais
// ---------------------------------------------------------------------------

export interface TotaisCarteira {
  contratos: number;
  nocionalBRL: number;
  valorJusto: number;
  ativo: number;
  passivo: number;
  ativoCirculante: number;
  ativoNaoCirculante: number;
  passivoCirculante: number;
  passivoNaoCirculante: number;
  /** Futuros: ajustes acumulados e margem de garantia */
  ajusteAcumulado: number;
  margemDepositada: number;
  margemRequerida: number;
  chamadaMargem: number;
}

export function totaisCarteira(posicoes: PosicaoDerivativo[]): TotaisCarteira {
  const soma = (fn: (x: PosicaoDerivativo) => number) => posicoes.reduce((s, x) => s + fn(x), 0);
  return {
    contratos: posicoes.length,
    nocionalBRL: soma((x) => x.nocionalBRL),
    valorJusto: soma((x) => x.valorJusto),
    ativo: soma((x) => x.ativo),
    passivo: soma((x) => x.passivo),
    ativoCirculante: soma((x) => x.ativoCirculante),
    ativoNaoCirculante: soma((x) => x.ativoNaoCirculante),
    passivoCirculante: soma((x) => x.passivoCirculante),
    passivoNaoCirculante: soma((x) => x.passivoNaoCirculante),
    ajusteAcumulado: soma((x) => x.futuro?.ajusteAcumulado ?? 0),
    margemDepositada: soma((x) => x.futuro?.margemDepositada ?? 0),
    margemRequerida: soma((x) => x.futuro?.margemRequerida ?? 0),
    chamadaMargem: soma((x) => x.futuro?.chamadaMargem ?? 0),
  };
}

export const TIPOS_DERIVATIVO: TipoDerivativo[] = ["NDF", "Swap", "Opção", "Futuro"];

export interface TotaisPorTipo extends TotaisCarteira {
  tipo: TipoDerivativo;
}

/** Totais por tipo de instrumento, na ordem NDF, swap, opção e futuro (tipos sem posição ficam zerados) */
export function totaisPorTipo(posicoes: PosicaoDerivativo[]): TotaisPorTipo[] {
  return TIPOS_DERIVATIVO.map((tipo) => ({ tipo, ...totaisCarteira(posicoes.filter((x) => x.c.tipo === tipo)) }));
}

export interface TotaisPorNivel {
  nivel: 1 | 2 | 3;
  contratos: number;
  nocionalBRL: number;
  ativo: number;
  passivo: number;
  valorJusto: number;
}

/** Hierarquia de valor justo (CPC 46): nível 1 = futuros (preço cotado); nível 2 = balcão (dados observáveis) */
export function totaisPorNivel(posicoes: PosicaoDerivativo[]): TotaisPorNivel[] {
  return ([1, 2, 3] as const).map((nivel) => {
    const pos = posicoes.filter((x) => x.c.nivelValorJusto === nivel);
    const t = totaisCarteira(pos);
    return { nivel, contratos: t.contratos, nocionalBRL: t.nocionalBRL, ativo: t.ativo, passivo: t.passivo, valorJusto: t.valorJusto };
  });
}
