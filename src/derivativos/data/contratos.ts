import type { MoedaEstrangeira } from "../../shared/lib/taxas";
import { ultimoDiaUtilDoMes } from "../lib/calendario";
import type { AtivoFuturo } from "./mercado";

/**
 * D00 – Carteira de derivativos (dados fictícios do ambiente de teste).
 *
 * NDF de moeda, swaps de liquidação única (bullet), opções de dólar e futuros da B3 contratados pela Empresa ABC S.A. e
 * controladas para proteger itens das outras carteiras do Reporting Pack: as debêntures e os CRA de Captações, os time
 * deposits de Aplicações, as exportações previstas e as importações de equipamentos.
 *
 * Como as séries importadas do SAP são mensais, todos os vencimentos (e fixings) caem no último dia útil do mês e são
 * liquidados pela PTAX de fechamento daquele mês. A designação para hedge accounting é só um atributo do contrato:
 * define se a variação do valor justo vai para ORA ou para o resultado (o teste de efetividade e a documentação da
 * designação pertencem ao produto de Hedge Accounting).
 */

export type TipoDerivativo = "NDF" | "Swap" | "Opção" | "Futuro";

/** Fatores de risco de mercado (CPC 40 (R1), item 40) */
export type FatorRisco = "USD" | "EUR" | "Juros" | "IPCA";

/** Designação para contabilidade de hedge (CPC 48); null = hedge econômico sem designação */
export type HedgeAccounting = "fluxo-de-caixa" | "valor-justo" | null;

export type TipoObjeto = "divida" | "aplicacao" | "exportacao" | "importacao" | "arrendamento";

export interface ObjetoProtegido {
  tipo: TipoObjeto;
  descricao: string;
  /** Id do contrato de dívida (Captações) ou da aplicação (Aplicações), quando houver */
  id?: string;
}

interface ContratoBase {
  id: string;
  /** Número da operação no SAP – IFINTRAN.FINANCIALTRANSACTION */
  transacao: string;
  /** IFINTRAN.COMPANYCODE */
  empresa: string;
  instrumento: string;
  /** Banco (balcão) ou B3 (futuros) – IFINTRAN.COUNTERPARTY */
  contraparte: string;
  /** IFINTRANSACTY.FINTRANSACTYCONCLUSIONDATE */
  dataContratacao: string;
  /** Vencimento e fixing: último dia útil do mês – IFINTRAN.TERMENDDATE */
  vencimento: string;
  /** Nocional na moeda de referência do contrato */
  nocional: number;
  moedaNocional: "BRL" | MoedaEstrangeira;
  /** IFINTRAN.HEDGINGCLASSIFICATION */
  hedgeAccounting: HedgeAccounting;
  /**
   * Parcela inefetiva do hedge de fluxo de caixa (fração da variação do valor justo), reconhecida no resultado;
   * o restante vai para ORA. Vem pronta do produto de Hedge Accounting – aqui é só parâmetro do contrato.
   */
  parcelaInefetiva?: number;
  /** Para onde vai a reserva de ORA quando o objeto protegido afeta o resultado (hedge de fluxo de caixa) */
  destinoORA?: string;
  objetoProtegido: ObjetoProtegido;
  /** Hierarquia de valor justo (CPC 46): 1 = preço cotado (futuros); 2 = dados observáveis (balcão) */
  nivelValorJusto: 1 | 2 | 3;
  /** IFINTRAN.PORTFOLIO */
  portfolio: string;
}

/** Termo de moeda sem entrega física (balcão), liquidado pela PTAX: N × (PTAX − taxa a termo) para o comprado */
export interface ContratoNDF extends ContratoBase {
  tipo: "NDF";
  moeda: MoedaEstrangeira;
  /** Posição na moeda estrangeira */
  posicao: "comprado" | "vendido";
  /** Taxa a termo contratada (R$ por unidade de moeda) – IFINTRANSACTY.EXCHANGERATE */
  taxaTermo: number;
}

/** Ponta de swap: % do CDI, prefixada, variação cambial + cupom ou IPCA + taxa */
export type PontaSwap =
  | { indexador: "CDI"; /** fração do CDI: 1 = 100% */ percentual: number }
  | { indexador: "Pré"; /** taxa a.a. (base 252) */ taxa: number }
  | { indexador: "Cambial"; moeda: MoedaEstrangeira; /** cupom linear a.a. (base 360) */ cupom: number; /** PTAX de conversão do nocional */ ptaxInicial: number }
  | { indexador: "IPCA"; /** taxa a.a. (base 252) sobre o principal corrigido */ taxa: number };

/** Swap de balcão com liquidação única no vencimento (bullet), pela diferença entre as pontas */
export interface ContratoSwap extends ContratoBase {
  tipo: "Swap";
  moedaNocional: "BRL";
  /** Ponta que a empresa recebe */
  pontaAtiva: PontaSwap;
  /** Ponta que a empresa paga */
  pontaPassiva: PontaSwap;
}

/** Opção de dólar de balcão (europeia), liquidada pela PTAX, com prêmio pago ou recebido na contratação */
export interface ContratoOpcao extends ContratoBase {
  tipo: "Opção";
  moeda: "USD";
  moedaNocional: "USD";
  classe: "call" | "put";
  /** comprada = titular (paga o prêmio); vendida = lançadora (recebe o prêmio) */
  posicao: "comprada" | "vendida";
  /** Preço de exercício (R$ por dólar) */
  strike: number;
  /** Prêmio total em reais (valor positivo), pago ou recebido na contratação */
  premio: number;
  /** Estrutura a que a perna pertence (ex.: collar de custo zero) */
  estrutura?: { id: string; descricao: string };
}

export interface DepositoMargem {
  data: string;
  /** Positivo = depósito; negativo = devolução */
  valor: number;
  motivo: string;
}

/** Futuro da B3 (dólar futuro ou DI1): ajuste diário, valor justo zero após o ajuste e margem de garantia depositada */
export interface ContratoFuturo extends ContratoBase {
  tipo: "Futuro";
  ativo: AtivoFuturo;
  /** Código de negociação na B3 (ex.: DOLN26, DI1F28) */
  codigoB3: string;
  /** DOL: posição em dólar. DI1: posição em taxa (comprado em taxa = vendido em PU: ganha com a alta dos juros) */
  posicao: "comprado" | "vendido";
  quantidade: number;
  /** DOL: US$ 50.000 por contrato; DI1: PU de R$ 100.000 no vencimento */
  tamanhoContrato: number;
  /** DOL: cotação de entrada em R$ por dólar; DI1: taxa a.a. (base 252) de entrada */
  precoEntrada: number;
  /** Depósitos e devoluções de margem de garantia na B3 (a devolução final ocorre no vencimento) */
  margem: DepositoMargem[];
}

export type ContratoDerivativo = ContratoNDF | ContratoSwap | ContratoOpcao | ContratoFuturo;

/** Nomes das empresas (atalho) */
export const EMPRESAS_DERIVATIVOS: Record<string, string> = {
  "1000": "Empresa ABC S.A.",
  "2000": "ABC Logística Ltda.",
  "3000": "ABC Energia S.A.",
};

/** Tamanho dos contratos futuros da B3 */
export const TAMANHO_CONTRATO_B3: Record<AtivoFuturo, number> = { DOL: 50_000, DI1: 100_000 };

/** Último dia útil do mês (AAAA-MM): convenção de vencimento e fixing da carteira */
const venc = ultimoDiaUtilDoMes;

export const CONTRATOS_DERIVATIVOS: ContratoDerivativo[] = [
  // -------------------------------------------------------------------------
  // NDF – termo de moeda
  // -------------------------------------------------------------------------
  {
    id: "NDF-01",
    transacao: "70000014",
    empresa: "1000",
    tipo: "NDF",
    instrumento: "NDF de venda de dólar – exportações do 3º trimestre de 2025",
    contraparte: "Banco Itaú",
    moeda: "USD",
    posicao: "vendido",
    taxaTermo: 6.122,
    dataContratacao: "2025-02-14",
    vencimento: venc("2025-09"),
    nocional: 2_000_000,
    moedaNocional: "USD",
    hedgeAccounting: "fluxo-de-caixa",
    parcelaInefetiva: 0.02,
    destinoORA: "Receita de exportação",
    objetoProtegido: { tipo: "exportacao", descricao: "Exportações previstas de farelo e óleo de soja – embarques de set/2025" },
    nivelValorJusto: 2,
    portfolio: "TES-DERIVATIVOS",
  },
  {
    id: "NDF-02",
    transacao: "70000029",
    empresa: "1000",
    tipo: "NDF",
    instrumento: "NDF de venda de dólar – exportações do 1º trimestre de 2026",
    contraparte: "Banco Bradesco",
    moeda: "USD",
    posicao: "vendido",
    taxaTermo: 5.882,
    dataContratacao: "2025-06-20",
    vencimento: venc("2026-03"),
    nocional: 2_500_000,
    moedaNocional: "USD",
    hedgeAccounting: "fluxo-de-caixa",
    parcelaInefetiva: 0.015,
    destinoORA: "Receita de exportação",
    objetoProtegido: { tipo: "exportacao", descricao: "Exportações previstas de farelo e óleo de soja – embarques de mar/2026" },
    nivelValorJusto: 2,
    portfolio: "TES-DERIVATIVOS",
  },
  {
    id: "NDF-03",
    transacao: "70000041",
    empresa: "2000",
    tipo: "NDF",
    instrumento: "NDF de compra de euro – importação de empilhadeiras e guindaste",
    contraparte: "Banco Santander",
    moeda: "EUR",
    posicao: "comprado",
    taxaTermo: 6.79,
    dataContratacao: "2025-09-10",
    vencimento: venc("2026-05"),
    nocional: 1_200_000,
    moedaNocional: "EUR",
    hedgeAccounting: "fluxo-de-caixa",
    parcelaInefetiva: 0.025,
    destinoORA: "Custo do imobilizado (ajuste de base)",
    objetoProtegido: { tipo: "importacao", descricao: "Compromisso firme de importação de empilhadeiras e guindaste (fornecedor alemão) – pagamento em mai/2026" },
    nivelValorJusto: 2,
    portfolio: "TES-DERIVATIVOS",
  },
  {
    id: "NDF-04",
    transacao: "70000056",
    empresa: "1000",
    tipo: "NDF",
    instrumento: "NDF de venda de dólar – exportações do 3º trimestre de 2026",
    contraparte: "Banco BTG Pactual",
    moeda: "USD",
    posicao: "vendido",
    taxaTermo: 5.7835,
    dataContratacao: "2025-11-14",
    vencimento: venc("2026-09"),
    nocional: 3_000_000,
    moedaNocional: "USD",
    hedgeAccounting: "fluxo-de-caixa",
    parcelaInefetiva: 0.02,
    destinoORA: "Receita de exportação",
    objetoProtegido: { tipo: "exportacao", descricao: "Exportações previstas de farelo e óleo de soja – embarques de set/2026" },
    nivelValorJusto: 2,
    portfolio: "TES-DERIVATIVOS",
  },
  {
    id: "NDF-05",
    transacao: "70000083",
    empresa: "1000",
    tipo: "NDF",
    instrumento: "NDF de venda de dólar – exportações do 1º trimestre de 2027",
    contraparte: "Banco Itaú",
    moeda: "USD",
    posicao: "vendido",
    taxaTermo: 5.867,
    dataContratacao: "2026-04-17",
    vencimento: venc("2027-03"),
    nocional: 3_000_000,
    moedaNocional: "USD",
    hedgeAccounting: "fluxo-de-caixa",
    parcelaInefetiva: 0.015,
    destinoORA: "Receita de exportação",
    objetoProtegido: { tipo: "exportacao", descricao: "Exportações previstas de farelo e óleo de soja – embarques de mar/2027" },
    nivelValorJusto: 2,
    portfolio: "TES-DERIVATIVOS",
  },
  {
    id: "NDF-06",
    transacao: "70000097",
    empresa: "3000",
    tipo: "NDF",
    instrumento: "NDF de compra de euro – importação de inversores solares",
    contraparte: "Banco Santander",
    moeda: "EUR",
    posicao: "comprado",
    taxaTermo: 6.325,
    dataContratacao: "2026-07-15",
    vencimento: venc("2027-02"),
    nocional: 800_000,
    moedaNocional: "EUR",
    hedgeAccounting: "fluxo-de-caixa",
    parcelaInefetiva: 0.03,
    destinoORA: "Custo do imobilizado (ajuste de base)",
    objetoProtegido: { tipo: "importacao", descricao: "Compromisso firme de importação de inversores para a 2ª fase do parque solar – pagamento em fev/2027" },
    nivelValorJusto: 2,
    portfolio: "TES-DERIVATIVOS",
  },
  {
    id: "NDF-07",
    transacao: "70000112",
    empresa: "1000",
    tipo: "NDF",
    instrumento: "NDF de venda de dólar – time deposit TDP09",
    contraparte: "Banco Itaú",
    moeda: "USD",
    posicao: "vendido",
    taxaTermo: 5.555,
    dataContratacao: "2026-10-15",
    vencimento: venc("2027-04"),
    nocional: 530_000,
    moedaNocional: "USD",
    hedgeAccounting: null,
    objetoProtegido: { tipo: "aplicacao", descricao: "Time deposit em dólar no Itaú BBA Nassau (principal e juros até abr/2027)", id: "TDP09" },
    nivelValorJusto: 2,
    portfolio: "TES-DERIVATIVOS",
  },

  // -------------------------------------------------------------------------
  // Swaps – liquidação única no vencimento
  // -------------------------------------------------------------------------
  {
    id: "SWP-01",
    transacao: "70000023",
    empresa: "3000",
    tipo: "Swap",
    instrumento: "Swap IPCA + 6,20% × 89,80% do CDI – debênture incentivada DEB-02",
    contraparte: "Banco Santander",
    pontaAtiva: { indexador: "IPCA", taxa: 0.062 },
    pontaPassiva: { indexador: "CDI", percentual: 0.898 },
    dataContratacao: "2025-06-16",
    vencimento: venc("2028-06"),
    nocional: 20_000_000,
    moedaNocional: "BRL",
    hedgeAccounting: "valor-justo",
    objetoProtegido: { tipo: "divida", descricao: "1ª emissão de debêntures incentivadas (IPCA + 6,20% a.a.) – risco de IPCA e juro real", id: "DEB-02" },
    nivelValorJusto: 2,
    portfolio: "TES-DERIVATIVOS",
  },
  {
    id: "SWP-02",
    transacao: "70000018",
    empresa: "1000",
    tipo: "Swap",
    instrumento: "Swap 100% do CDI × pré – debêntures DEB-01 (50% da emissão)",
    contraparte: "Banco Bradesco",
    pontaAtiva: { indexador: "CDI", percentual: 1 },
    pontaPassiva: { indexador: "Pré", taxa: 0.1438 },
    dataContratacao: "2025-03-17",
    vencimento: venc("2026-09"),
    nocional: 20_000_000,
    moedaNocional: "BRL",
    hedgeAccounting: "fluxo-de-caixa",
    parcelaInefetiva: 0.01,
    destinoORA: "Resultado financeiro (juros da dívida)",
    objetoProtegido: { tipo: "divida", descricao: "Juros em CDI da 1ª emissão de debêntures (CDI + 1,50% a.a.) – 50% do principal", id: "DEB-01" },
    nivelValorJusto: 2,
    portfolio: "TES-DERIVATIVOS",
  },
  {
    id: "SWP-03",
    transacao: "70000036",
    empresa: "2000",
    tipo: "Swap",
    instrumento: "Swap dólar + cupom × 100% do CDI – arrendamento de contêineres",
    contraparte: "Banco do Brasil",
    pontaAtiva: { indexador: "Cambial", moeda: "USD", cupom: 0.049, ptaxInicial: 5.5021 },
    pontaPassiva: { indexador: "CDI", percentual: 1 },
    dataContratacao: "2025-08-18",
    vencimento: venc("2027-08"),
    nocional: 8_000_000,
    moedaNocional: "BRL",
    hedgeAccounting: null,
    objetoProtegido: { tipo: "arrendamento", descricao: "Passivo de arrendamento de contêineres refrigerados indexado ao dólar (CPC 06)" },
    nivelValorJusto: 2,
    portfolio: "TES-DERIVATIVOS",
  },
  {
    id: "SWP-04",
    transacao: "70000074",
    empresa: "1000",
    tipo: "Swap",
    instrumento: "Swap 100% do CDI × pré – debêntures DEB-03 (40% da emissão)",
    contraparte: "Banco BTG Pactual",
    pontaAtiva: { indexador: "CDI", percentual: 1 },
    pontaPassiva: { indexador: "Pré", taxa: 0.132 },
    dataContratacao: "2026-03-16",
    vencimento: venc("2028-03"),
    nocional: 10_000_000,
    moedaNocional: "BRL",
    hedgeAccounting: "fluxo-de-caixa",
    parcelaInefetiva: 0.01,
    destinoORA: "Resultado financeiro (juros da dívida)",
    objetoProtegido: { tipo: "divida", descricao: "Juros em CDI da 2ª emissão de debêntures (CDI + 1,25% a.a.) – 40% do principal", id: "DEB-03" },
    nivelValorJusto: 2,
    portfolio: "TES-DERIVATIVOS",
  },

  // -------------------------------------------------------------------------
  // Opções de dólar (balcão)
  // -------------------------------------------------------------------------
  {
    id: "OPC-01",
    transacao: "70000033",
    empresa: "1000",
    tipo: "Opção",
    instrumento: "Compra de put de dólar – piso para as exportações de fev/2026",
    contraparte: "Banco BTG Pactual",
    moeda: "USD",
    classe: "put",
    posicao: "comprada",
    strike: 5.45,
    premio: 160_000,
    dataContratacao: "2025-08-20",
    vencimento: venc("2026-02"),
    nocional: 1_500_000,
    moedaNocional: "USD",
    hedgeAccounting: null,
    objetoProtegido: { tipo: "exportacao", descricao: "Exportações previstas – embarques de fev/2026 (piso de R$ 5,45 por dólar)" },
    nivelValorJusto: 2,
    portfolio: "TES-DERIVATIVOS",
  },
  {
    id: "OPC-02",
    transacao: "70000069",
    empresa: "1000",
    tipo: "Opção",
    instrumento: "Compra de put de dólar – piso para as exportações de set/2026",
    contraparte: "Banco Bradesco",
    moeda: "USD",
    classe: "put",
    posicao: "comprada",
    strike: 5.4,
    premio: 158_000,
    dataContratacao: "2026-03-12",
    vencimento: venc("2026-09"),
    nocional: 2_000_000,
    moedaNocional: "USD",
    hedgeAccounting: null,
    objetoProtegido: { tipo: "exportacao", descricao: "Exportações previstas – embarques de set/2026 (piso de R$ 5,40 por dólar)" },
    nivelValorJusto: 2,
    portfolio: "TES-DERIVATIVOS",
  },
  {
    id: "COL-01P",
    transacao: "70000101",
    empresa: "1000",
    tipo: "Opção",
    instrumento: "Collar de custo zero – put comprada (piso)",
    contraparte: "Banco Itaú",
    moeda: "USD",
    classe: "put",
    posicao: "comprada",
    strike: 5.3,
    premio: 235_000,
    estrutura: { id: "COL-01", descricao: "Collar de custo zero: put comprada + call vendida" },
    dataContratacao: "2026-08-14",
    vencimento: venc("2027-06"),
    nocional: 3_000_000,
    moedaNocional: "USD",
    hedgeAccounting: null,
    objetoProtegido: { tipo: "exportacao", descricao: "Exportações previstas – embarques do 2º trimestre de 2027 (piso do collar)" },
    nivelValorJusto: 2,
    portfolio: "TES-DERIVATIVOS",
  },
  {
    id: "COL-01C",
    transacao: "70000102",
    empresa: "1000",
    tipo: "Opção",
    instrumento: "Collar de custo zero – call vendida (teto)",
    contraparte: "Banco Itaú",
    moeda: "USD",
    classe: "call",
    posicao: "vendida",
    strike: 6.37,
    premio: 235_000,
    estrutura: { id: "COL-01", descricao: "Collar de custo zero: put comprada + call vendida" },
    dataContratacao: "2026-08-14",
    vencimento: venc("2027-06"),
    nocional: 3_000_000,
    moedaNocional: "USD",
    hedgeAccounting: null,
    objetoProtegido: { tipo: "exportacao", descricao: "Exportações previstas – embarques do 2º trimestre de 2027 (teto do collar)" },
    nivelValorJusto: 2,
    portfolio: "TES-DERIVATIVOS",
  },

  // -------------------------------------------------------------------------
  // Futuros – B3
  // -------------------------------------------------------------------------
  {
    id: "FUT-01",
    transacao: "70000047",
    empresa: "1000",
    tipo: "Futuro",
    instrumento: "Dólar futuro (DOLN26) – venda de 40 contratos",
    contraparte: "B3",
    ativo: "DOL",
    codigoB3: "DOLN26",
    posicao: "vendido",
    quantidade: 40,
    tamanhoContrato: TAMANHO_CONTRATO_B3.DOL,
    precoEntrada: 5.748,
    margem: [
      { data: "2025-09-12", valor: 860_000, motivo: "Margem inicial: 40 contratos × R$ 21.500" },
      { data: "2026-01-05", valor: 60_000, motivo: "Reforço após a revisão da margem pela B3 em 15/12/2025 (R$ 23.000 por contrato)" },
      { data: "2026-04-06", valor: -60_000, motivo: "Devolução do excedente após a revisão de 16/03/2026 (R$ 21.500 por contrato)" },
    ],
    dataContratacao: "2025-09-12",
    vencimento: venc("2026-06"),
    nocional: 40 * TAMANHO_CONTRATO_B3.DOL,
    moedaNocional: "USD",
    hedgeAccounting: null,
    objetoProtegido: { tipo: "exportacao", descricao: "Contas a receber de exportação em dólar (saldo médio do período)" },
    nivelValorJusto: 1,
    portfolio: "TES-DERIVATIVOS",
  },
  {
    id: "FUT-02",
    transacao: "70000088",
    empresa: "1000",
    tipo: "Futuro",
    instrumento: "DI futuro (DI1F28) – compra de taxa, 120 contratos",
    contraparte: "B3",
    ativo: "DI1",
    codigoB3: "DI1F28",
    posicao: "comprado",
    quantidade: 120,
    tamanhoContrato: TAMANHO_CONTRATO_B3.DI1,
    precoEntrada: 0.1304,
    margem: [
      { data: "2026-05-15", valor: 228_000, motivo: "Margem inicial: 120 contratos × R$ 1.900" },
      { data: "2026-08-19", valor: 24_000, motivo: "Reforço após a revisão da margem pela B3 em 17/08/2026 (R$ 2.100 por contrato)" },
    ],
    dataContratacao: "2026-05-15",
    vencimento: venc("2027-12"),
    nocional: 120 * TAMANHO_CONTRATO_B3.DI1,
    moedaNocional: "BRL",
    hedgeAccounting: null,
    objetoProtegido: { tipo: "divida", descricao: "Juros em CDI do CRA – 19ª emissão, série DI (CDI + 0,95% a.a.)", id: "CRA-02" },
    nivelValorJusto: 1,
    portfolio: "TES-DERIVATIVOS",
  },
  {
    id: "FUT-03",
    transacao: "70000108",
    empresa: "1000",
    tipo: "Futuro",
    instrumento: "Dólar futuro (DOLJ27) – venda de 30 contratos",
    contraparte: "B3",
    ativo: "DOL",
    codigoB3: "DOLJ27",
    posicao: "vendido",
    quantidade: 30,
    tamanhoContrato: TAMANHO_CONTRATO_B3.DOL,
    precoEntrada: 5.567,
    margem: [{ data: "2026-09-16", valor: 645_000, motivo: "Margem inicial: 30 contratos × R$ 21.500" }],
    dataContratacao: "2026-09-16",
    vencimento: venc("2027-03"),
    nocional: 30 * TAMANHO_CONTRATO_B3.DOL,
    moedaNocional: "USD",
    hedgeAccounting: null,
    objetoProtegido: { tipo: "exportacao", descricao: "Contas a receber de exportação em dólar (saldo médio do período)" },
    nivelValorJusto: 1,
    portfolio: "TES-DERIVATIVOS",
  },
];

// ---------------------------------------------------------------------------
// Rótulos e descrições
// ---------------------------------------------------------------------------

/** Rótulo do tipo no plural, para quadros e gráficos */
export const ROTULO_TIPO: Record<TipoDerivativo, string> = { NDF: "NDF", Swap: "Swaps", Opção: "Opções", Futuro: "Futuros" };

export const COR_TIPO: Record<TipoDerivativo, string> = { NDF: "#0070f2", Swap: "#8b47d7", Opção: "#c87b00", Futuro: "#049f9a" };

export const SIMBOLO_MOEDA: Record<"BRL" | MoedaEstrangeira, string> = { BRL: "R$", USD: "US$", EUR: "€" };

/** Finalidade do contrato: designação para hedge accounting ou hedge econômico */
export function rotuloHedge(h: HedgeAccounting): string {
  if (h === "fluxo-de-caixa") return "Hedge de fluxo de caixa";
  if (h === "valor-justo") return "Hedge de valor justo";
  return "Hedge econômico (sem designação)";
}

const pct = (v: number) => (v * 100).toLocaleString("pt-BR", { minimumFractionDigits: 2, maximumFractionDigits: 2 });

/** Ex.: "89,80% do CDI", "Pré 13,20% a.a.", "US$ + 4,90% a.a.", "IPCA + 6,20% a.a." */
export function descricaoPonta(p: PontaSwap): string {
  switch (p.indexador) {
    case "CDI":
      return `${pct(p.percentual)}% do CDI`;
    case "Pré":
      return `Pré ${pct(p.taxa)}% a.a.`;
    case "Cambial":
      return `${SIMBOLO_MOEDA[p.moeda]} + ${pct(p.cupom)}% a.a.`;
    case "IPCA":
      return `IPCA + ${pct(p.taxa)}% a.a.`;
  }
}

/** O que a empresa recebe (ponta ativa) e paga (ponta passiva) em cada contrato, em texto curto */
export function pontasDoContrato(c: ContratoDerivativo): { ativa: string; passiva: string } {
  switch (c.tipo) {
    case "NDF": {
      const moeda = `${SIMBOLO_MOEDA[c.moeda]} (PTAX)`;
      const reais = "R$ à taxa a termo";
      return c.posicao === "comprado" ? { ativa: moeda, passiva: reais } : { ativa: reais, passiva: moeda };
    }
    case "Swap":
      return { ativa: descricaoPonta(c.pontaAtiva), passiva: descricaoPonta(c.pontaPassiva) };
    case "Opção": {
      const direito = c.classe === "put" ? "Direito de vender US$ ao strike" : "Direito de comprar US$ ao strike";
      return c.posicao === "comprada" ? { ativa: direito, passiva: "Prêmio pago" } : { ativa: "Prêmio recebido", passiva: direito.replace("Direito", "Obrigação") };
    }
    case "Futuro":
      if (c.ativo === "DOL") return c.posicao === "comprado" ? { ativa: "US$ (dólar futuro)", passiva: "R$ à cotação de entrada" } : { ativa: "R$ à cotação de entrada", passiva: "US$ (dólar futuro)" };
      return c.posicao === "comprado" ? { ativa: "CDI acumulado", passiva: "Pré (taxa de entrada)" } : { ativa: "Pré (taxa de entrada)", passiva: "CDI acumulado" };
  }
}

/** Posição resumida: "Vendido em US$", "Put comprada", "IPCA + 6,20% a.a. × 89,80% do CDI", "Comprado em taxa" */
export function descricaoPosicao(c: ContratoDerivativo): string {
  switch (c.tipo) {
    case "NDF":
      return `${c.posicao === "comprado" ? "Comprado" : "Vendido"} em ${SIMBOLO_MOEDA[c.moeda]}`;
    case "Swap":
      return `${descricaoPonta(c.pontaAtiva)} × ${descricaoPonta(c.pontaPassiva)}`;
    case "Opção":
      return `${c.classe === "put" ? "Put" : "Call"} ${c.posicao}`;
    case "Futuro":
      return c.ativo === "DOL" ? `${c.posicao === "comprado" ? "Comprado" : "Vendido"} em US$` : `${c.posicao === "comprado" ? "Comprado" : "Vendido"} em taxa`;
  }
}

export function contratoDerivativoPorId(id: string): ContratoDerivativo {
  const c = CONTRATOS_DERIVATIVOS.find((x) => x.id === id);
  if (!c) throw new Error(`Contrato ${id} não encontrado`);
  return c;
}
