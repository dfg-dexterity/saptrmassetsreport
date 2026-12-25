import { Activity, ArrowLeftRight, Calculator, CalendarClock, ClipboardCheck, Database, FileText, Gauge, SlidersHorizontal, Waypoints } from "lucide-react";
import type { SecaoProduto } from "../../shared/context/ProdutoContext";
import type { MapeamentoCampo, MapeamentoRelatorio, RelatorioBase } from "../../shared/data/relatorio";

/** Reporting Pack de Derivativos: relatórios D00 a D06, painel de KPIs, premissas e base técnica */

export const SECOES_DERIVATIVOS: SecaoProduto[] = [
  { id: "parametrizacao", numero: 1, titulo: "Parametrização e base de dados" },
  { id: "posicao", numero: 2, titulo: "Carteira e vencimentos" },
  { id: "movimentacao", numero: 3, titulo: "Movimentação e marcação a mercado" },
  { id: "risco", numero: 4, titulo: "Risco e indicadores (KPIs)" },
  { id: "fechamento", numero: 5, titulo: "Fechamento e nota explicativa" },
  { id: "tecnica", numero: 6, titulo: "Base técnica (CDS Views SAP)" },
];

export const RELATORIOS_DERIVATIVOS: RelatorioBase[] = [
  {
    id: "premissas",
    codigo: "PAR",
    aba: "Premissas – Premissas de derivativos",
    titulo: "Premissas – Derivativos",
    tituloCurto: "Premissas",
    descricao:
      "Dados de mercado importados do SAP para a marcação a mercado: data-base, PTAX, CDI, curva pré, cupom cambial, juro real e volatilidade do dólar, com as convenções de cálculo de cada instrumento.",
    publico: "Tesouraria / Risco de mercado / Controladoria",
    periodicidade: "Mensal",
    norma: "CPC 46",
    secao: "parametrizacao",
    rota: "/premissas",
    icone: SlidersHorizontal,
    cor: "#556b82",
  },
  {
    id: "d00",
    codigo: "D00",
    aba: "D00-Carteira-Derivativos",
    titulo: "D00 – Carteira de derivativos",
    tituloCurto: "Carteira de Derivativos",
    descricao:
      "Base única de contratos (NDF, swaps, opções e futuros): nocional, pontas, contraparte, vencimento e valor justo, com a classificação ativo × passivo e circulante × não circulante, a finalidade do hedge e o nível de valor justo.",
    publico: "Tesouraria / Contabilidade",
    periodicidade: "Mensal",
    norma: "CPC 48 / CPC 40 (R1) / CPC 46",
    secao: "posicao",
    rota: "/d00-carteira",
    icone: ArrowLeftRight,
    cor: "#0070f2",
  },
  {
    id: "d03",
    codigo: "D03",
    aba: "D03-Vencimentos",
    titulo: "D03 – Vencimentos e liquidações",
    tituloCurto: "Vencimentos e Liquidações",
    descricao:
      "Nocional e valor justo por faixa de prazo, próximos vencimentos e fixings da PTAX e liquidações do período: prêmios, liquidações no vencimento, ajustes diários e margem dos futuros.",
    publico: "Tesouraria / Contabilidade",
    periodicidade: "Mensal",
    norma: "CPC 26 / CPC 40 (R1)",
    secao: "posicao",
    rota: "/d03-vencimentos",
    icone: CalendarClock,
    cor: "#8b47d7",
  },
  {
    id: "d01",
    codigo: "D01",
    aba: "D01-Movimentacao",
    titulo: "D01 – Movimentação do valor justo",
    tituloCurto: "Movimentação do Valor Justo",
    descricao:
      "Do saldo inicial ao saldo final por tipo de instrumento: prêmios pagos e recebidos, variação do valor justo no resultado e em ORA (hedge de fluxo de caixa) e liquidações, com a movimentação da reserva de hedge.",
    publico: "Tesouraria / Contabilidade",
    periodicidade: "Mensal / Trimestral",
    norma: "CPC 40 (R1) / CPC 03",
    secao: "movimentacao",
    rota: "/d01-movimentacao",
    icone: Waypoints,
    cor: "#049f9a",
  },
  {
    id: "d02",
    codigo: "D02",
    aba: "D02-Marcacao-a-Mercado",
    titulo: "D02 – Marcação a mercado",
    tituloCurto: "Marcação a Mercado",
    descricao:
      "Memória de cálculo do valor justo de cada contrato: dias úteis e corridos, taxa a termo, fator de desconto, valor presente das pontas e MTM, para conferência e auditoria.",
    publico: "Risco de mercado / Contabilidade / Auditoria",
    periodicidade: "Mensal",
    norma: "CPC 46",
    secao: "movimentacao",
    rota: "/d02-marcacao-a-mercado",
    icone: Calculator,
    cor: "#c87b00",
  },
  {
    id: "kpis",
    codigo: "KPI",
    aba: "Painel de KPIs",
    titulo: "Painel de KPIs – Derivativos",
    tituloCurto: "Painel de KPIs",
    descricao:
      "Indicadores-chave da carteira em um só lugar: valor justo líquido, nocional por fator de risco, parcela designada para hedge accounting, concentração por contraparte, vencimentos de curto prazo, margem na B3 e efeito no resultado e em ORA, com metas, tendência e semáforo.",
    publico: "Diretoria Financeira / Conselho / Comitê de Riscos",
    periodicidade: "Mensal / Trimestral",
    norma: "CPC 40 (R1) / política de riscos",
    secao: "risco",
    rota: "/kpis",
    icone: Gauge,
    cor: "#0070f2",
  },
  {
    id: "d04",
    codigo: "D04",
    aba: "D04-Sensibilidade",
    titulo: "D04 – Exposição e sensibilidade",
    tituloCurto: "Exposição e Sensibilidade",
    descricao:
      "Exposição líquida por fator de risco (dólar, euro, juros e IPCA) e por faixa de vencimento, e efeito no valor justo em cenários de −50% a +50% sobre câmbio, juros e inflação.",
    publico: "Tesouraria / Risco de mercado / Diretoria",
    periodicidade: "Mensal / Trimestral",
    norma: "CPC 40 (R1), item 40",
    secao: "risco",
    rota: "/d04-sensibilidade",
    icone: Activity,
    cor: "#df1278",
  },
  {
    id: "d05",
    codigo: "D05",
    aba: "D05-Fechamento",
    titulo: "D05 – Fechamento e conciliação",
    tituloCurto: "Fechamento e Conciliação",
    descricao:
      "TRM × FI-GL por conta contábil, valor justo × posição das contrapartes e futuros × B3 (ajustes e margem de garantia), com pendências, checagens de integridade e checklist SAP (TBB1, TPM60, TPM1).",
    publico: "Contabilidade / Controladoria / Auditoria",
    periodicidade: "Mensal (DU-1 a DU+3)",
    norma: "—",
    secao: "fechamento",
    rota: "/d05-fechamento",
    icone: ClipboardCheck,
    cor: "#256f3a",
  },
  {
    id: "d06",
    codigo: "D06",
    aba: "D06-NE-Derivativos",
    titulo: "D06 – Nota explicativa de derivativos",
    tituloCurto: "Nota Explicativa de Derivativos",
    descricao:
      "Quadros da nota explicativa: composição por tipo de instrumento, valor justo ativo e passivo, vencimentos, hierarquia de valor justo, análise de sensibilidade e hedge de fluxo de caixa em ORA.",
    publico: "Contabilidade / Auditoria / RI",
    periodicidade: "Trimestral / Anual",
    norma: "CPC 40 (R1) / CPC 46 / CPC 48",
    secao: "fechamento",
    rota: "/d06-nota-explicativa",
    icone: FileText,
    cor: "#1d2d3e",
  },
  {
    id: "cds",
    codigo: "CDS",
    aba: "Lista de CDS · DD27VVT · Domínios · DDLDEPENDENCY",
    titulo: "Catálogo de CDS Views",
    tituloCurto: "Catálogo de CDS Views",
    descricao:
      "CDS Views do SAP TRM usadas como fonte dos relatórios de derivativos: campos (tabela e campo base, elemento de dados, domínio), domínios e dependências.",
    publico: "Time técnico",
    periodicidade: "Referência",
    norma: "SAP S/4HANA – VDM",
    secao: "tecnica",
    rota: "/cds",
    icone: Database,
    cor: "#5d36ff",
  },
];

export function relatorioDerivativo(id: string): RelatorioBase {
  const r = RELATORIOS_DERIVATIVOS.find((x) => x.id === id);
  if (!r) throw new Error(`Relatório ${id} não encontrado`);
  return r;
}

/** D00 × campos das CDS Views (transação financeira e atividade) */
export const MAPEAMENTO_D00: MapeamentoCampo[] = [
  { id: "D01", coluna: "Empresa", visao: "IFINTRAN", campo: "COMPANYCODE" },
  { id: "D02", coluna: "Operação (transação)", visao: "IFINTRAN", campo: "FINANCIALTRANSACTION" },
  { id: "D03", coluna: "Tipo de instrumento (categoria de produto)", visao: "IFINTRAN", campo: "FINANCIALINSTRPRODUCTCATEGORY" },
  { id: "D04", coluna: "Tipo de produto", visao: "IFINTRAN", campo: "FINANCIALINSTRUMENTPRODUCTTYPE" },
  { id: "D05", coluna: "Tipo de transação (compra × venda)", visao: "IFINTRAN", campo: "FINANCIALINSTRTRANSACTIONTYPE" },
  { id: "D06", coluna: "Contraparte", visao: "IFINTRAN", campo: "COUNTERPARTY" },
  { id: "D07", coluna: "Data de contratação", visao: "IFINTRANSACTY", campo: "FINTRANSACTYCONCLUSIONDATE" },
  { id: "D08", coluna: "Início do prazo", visao: "IFINTRAN", campo: "TERMSTARTDATE" },
  { id: "D09", coluna: "Vencimento", visao: "IFINTRAN", campo: "TERMENDDATE" },
  { id: "D10", coluna: "Moeda do nocional", visao: "IFINTRAN", campo: "TRADEDCURRENCY" },
  { id: "D11", coluna: "Moeda da ponta ativa", visao: "IFINTRAN", campo: "FININSTRUMENTINCOMINGCURRENCY" },
  { id: "D12", coluna: "Moeda da ponta passiva", visao: "IFINTRAN", campo: "FININSTRUMENTOUTGOINGCURRENCY" },
  { id: "D13", coluna: "Par de moedas", visao: "IFINTRANSACTY", campo: "CURRENCYPAIR" },
  { id: "D14", coluna: "Taxa a termo contratada", visao: "IFINTRANSACTY", campo: "EXCHANGERATE" },
  { id: "D15", coluna: "Câmbio à vista na contratação", visao: "IFINTRANSACTY", campo: "SPOTEXCHANGERATE" },
  { id: "D16", coluna: "Data do fixing", visao: "IFINTRANSACTY", campo: "FINTRANSFIXINGDATE" },
  { id: "D17", coluna: "Referência do fixing (PTAX)", visao: "IFINTRANSACTY", campo: "FOREIGNEXCHANGEFIXINGREFERENCE" },
  { id: "D18", coluna: "Data de exercício da opção", visao: "IFINTRANSACTY", campo: "FINTRANSEXERCISEDATE" },
  { id: "D19", coluna: "Conta de futuros (B3)", visao: "IFINTRAN", campo: "FUTURESACCOUNT" },
  { id: "D20", coluna: "Classe do contrato futuro", visao: "IFINTRAN", campo: "SECURITYCLASS" },
  { id: "D21", coluna: "Designação do hedge", visao: "IFINTRAN", campo: "HEDGINGCLASSIFICATION" },
  { id: "D22", coluna: "Solicitação de hedge (objeto protegido)", visao: "IFINTRAN", campo: "HEDGEREQUESTIDENTIFIER" },
  { id: "D23", coluna: "Portfolio", visao: "IFINTRAN", campo: "PORTFOLIO" },
  { id: "D24", coluna: "Classe de avaliação", visao: "IFINTRAN", campo: "TREASURYVALUATIONCLASS" },
  { id: "D25", coluna: "Status da operação", visao: "IFINTRAN", campo: "FINANCIALINSTRUMENTSTATUS" },
  { id: "D26", coluna: "Valor justo (MTM)", visao: "CTRSYMRKFVALQ", campo: "NETPRESENTVALUEINDISPLAYCRCY" },
  { id: "D27", coluna: "Ativo × passivo", visao: "CFINPOSQ", campo: "FINPOSITIONASSETLIABILITYCODE" },
  { id: "D28", coluna: "Circulante × não circulante", visao: null, campo: null, regra: "Vencimento em até 12 meses da data-base = circulante (CPC 26)" },
  { id: "D29", coluna: "Nível de valor justo", visao: null, campo: null, regra: "Nível 1 = futuros (preço cotado na B3); nível 2 = balcão (dados observáveis) – CPC 46" },
];

/** D02 × valor justo e dados de mercado */
export const MAPEAMENTO_D02: MapeamentoCampo[] = [
  { id: "M01", coluna: "Valor justo (NPV)", visao: "CTRSYMRKFVALQ", campo: "NETPRESENTVALUEINDISPLAYCRCY" },
  { id: "M02", coluna: "Sinal do valor justo", visao: "CTRSYMRKFVALQ", campo: "NETPRESENTVALUESIGN" },
  { id: "M03", coluna: "Valor limpo (sem juros apropriados)", visao: "CTRSYMRKFVALQ", campo: "CLEANPRICEAMOUNTINDISPLAYCRCY" },
  { id: "M04", coluna: "Moeda do fator de risco", visao: "CTRSYMRKFVALQ", campo: "MKTRISKCHARACTERISTICCURRENCY" },
  { id: "M05", coluna: "PTAX (câmbio à vista)", visao: "CMKTFXQUERY", campo: "EXCHANGERATE" },
  { id: "M06", coluna: "Tipo de câmbio", visao: "CMKTFXQUERY", campo: "EXCHANGERATETYPE" },
  { id: "M07", coluna: "Data da cotação", visao: "CMKTFXQUERY", campo: "CALENDARDATE" },
  { id: "M08", coluna: "Curva pré, cupom cambial e juro real (taxa de referência)", visao: "CMKTREFINTQUERY", campo: "REFERENCEINTERESTRATE" },
  { id: "M09", coluna: "Taxa do vértice", visao: "CMKTREFINTQUERY", campo: "EFFECTIVEINTERESTRATE" },
  { id: "M10", coluna: "Volatilidade implícita do dólar", visao: "CIMPVOLAQRY", campo: "IMPLIEDVOLATILITYVALUE" },
  { id: "M11", coluna: "Superfície de volatilidade", visao: "CIMPVOLAQRY", campo: "IMPLIEDVOLATILITYNAME" },
  { id: "M12", coluna: "Spread do cupom cambial", visao: "CBASSPRQUERY", campo: "MKTDATABASISSPREADVALUE" },
  { id: "M13", coluna: "Dias úteis e corridos até o vencimento", visao: null, campo: null, regra: "Calendário de dias úteis (ANBIMA) entre a data-base e IFINTRAN.TERMENDDATE" },
  { id: "M14", coluna: "Taxa a termo de mercado", visao: null, campo: null, regra: "F = PTAX × (1 + pré)^(du/252) ÷ (1 + cupom × dc/360)" },
  { id: "M15", coluna: "Valor presente das pontas", visao: null, campo: null, regra: "Ponta projetada pela curva do indexador e descontada pela pré, pelo cupom cambial ou pelo juro real" },
];

/** D03 × vencimentos, fixings e liquidações */
export const MAPEAMENTO_D03: MapeamentoCampo[] = [
  { id: "V01", coluna: "Vencimento", visao: "CFINTRANSSITN", campo: "TERMENDDATE" },
  { id: "V02", coluna: "Data do fixing", visao: "CFINTRANSSITN", campo: "FINTRANSFIXINGDATE" },
  { id: "V03", coluna: "Vencimento da opção", visao: "CFINTRANSSITN", campo: "OPTIONEXPIRATIONDATE" },
  { id: "V04", coluna: "Data de pagamento do prêmio", visao: "CFINTRANSSITN", campo: "FINTRANSPREMIUMPAYMENTDATE" },
  { id: "V05", coluna: "Data de liquidação do fluxo", visao: "CFINTRANSSITN", campo: "FINTRANSFLOWPAYMENTDATE" },
  { id: "V06", coluna: "Data-valor do câmbio", visao: "CFINTRANSSITN", campo: "FOREIGNEXCHANGEVALUEDATE" },
  { id: "V07", coluna: "Fluxos futuros por data de pagamento", visao: "CMATPROFILEQ", campo: "PAYMENTDATE" },
  { id: "V08", coluna: "Montantes por data", visao: "CTRANAMTSGLQRY", campo: null, regra: "Fin. Trans. Amount on Single Date – Query" },
  { id: "V09", coluna: "Faixa de vencimento", visao: null, campo: null, regra: "Dias corridos da data-base ao vencimento: até 30, 31–90, 91–180, 181–360 e acima de 360" },
];

/** D04 × indicadores de risco de mercado */
export const MAPEAMENTO_D04: MapeamentoCampo[] = [
  { id: "S01", coluna: "Valor justo no cenário-base", visao: "CTRSYMRKFVALQ", campo: "NETPRESENTVALUEINDISPLAYCRCY" },
  { id: "S02", coluna: "Sensibilidade a 1 ponto-base (DV01)", visao: "CTRSYMRKFVALQ", campo: "BASEPOINTVALUEAMOUNTINDSPCRCY" },
  { id: "S03", coluna: "Valor em risco (VaR)", visao: "CTRVARQ", campo: "VALUEATRISKINDISPLAYCURRENCY" },
  { id: "S04", coluna: "Volatilidade histórica do câmbio", visao: "CHISEXRATEVOLQRY", campo: "EXCHANGERATEVOLATILITYVALUE" },
  { id: "S05", coluna: "Nocional por fator de risco", visao: "CFINPOSQ", campo: "NOMINALAMOUNTINDISPLAYCURRENCY" },
  { id: "S06", coluna: "Utilização do limite da contraparte", visao: "CTRSYCTPTYLMTOVQ", campo: "LIMITUTILZNAMOUNTINDISPLAYCRCY" },
  { id: "S07", coluna: "Cenários de −50% a +50%", visao: null, campo: null, regra: "Remarcação da carteira com choque no câmbio à vista, na curva pré ou na inflação implícita (CPC 40 (R1), item 40)" },
];

/** D05 × posição contábil */
export const MAPEAMENTO_D05: MapeamentoCampo[] = [
  { id: "F01", coluna: "Conta contábil", visao: "CFINPOSQ", campo: "GLACCOUNT" },
  { id: "F02", coluna: "Saldo contábil (valor justo no FI-GL)", visao: "CFINPOSQ", campo: "BOOKVALUEAMOUNTINDC" },
  { id: "F03", coluna: "Ativo × passivo", visao: "CFINPOSQ", campo: "FINPOSITIONASSETLIABILITYCODE" },
  { id: "F04", coluna: "Conta de posição do TRM", visao: "CFINPOSQ", campo: "TREASURYPOSITIONACCOUNT" },
  { id: "F05", coluna: "Montante na moeda de exibição", visao: "CFINPOSQ", campo: "AMOUNTINDISPLAYCURRENCY" },
  { id: "F06", coluna: "Valor justo no TRM", visao: "CTRSYMRKFVALQ", campo: "NETPRESENTVALUEINDISPLAYCRCY" },
  { id: "F07", coluna: "Posição da contraparte e extrato da B3", visao: null, campo: null, regra: "Fonte externa: posição mensal do banco e extrato de posições, ajustes e garantias da B3" },
];

export const MAPEAMENTOS_DERIVATIVOS: MapeamentoRelatorio[] = [
  { id: "d00", titulo: "Mapeamento D00 – Carteira de derivativos", subtitulo: "Colunas da carteira × campos das CDS Views", linhas: MAPEAMENTO_D00 },
  { id: "d02", titulo: "Mapeamento D02 – Marcação a mercado", subtitulo: "Valor justo e dados de mercado", linhas: MAPEAMENTO_D02 },
  { id: "d03", titulo: "Mapeamento D03 – Vencimentos e liquidações", subtitulo: "Datas de vencimento, fixing e liquidação", linhas: MAPEAMENTO_D03 },
  { id: "d04", titulo: "Mapeamento D04 – Exposição e sensibilidade", subtitulo: "Indicadores de risco de mercado", linhas: MAPEAMENTO_D04 },
  { id: "d05", titulo: "Mapeamento D05 – Fechamento e conciliação", subtitulo: "Posição contábil × valor justo", linhas: MAPEAMENTO_D05 },
];
