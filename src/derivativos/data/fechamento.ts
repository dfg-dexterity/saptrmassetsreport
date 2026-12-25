/**
 * D05 – Parametrização do fechamento (ambiente de teste): contas contábeis do FI-GL, fontes da posição externa,
 * etapas do checklist SAP e diferenças simuladas para a demonstração das exceções de conciliação.
 */

export type RubricaDerivativos =
  | "ativoCirculante"
  | "ativoNaoCirculante"
  | "passivoCirculante"
  | "passivoNaoCirculante"
  | "margem"
  | "ora"
  | "resultado";

export interface ContaContabilDerivativos {
  conta: string;
  descricao: string;
  rubrica: RubricaDerivativos;
  grupo: "Ativo" | "Passivo" | "Patrimônio líquido" | "Resultado";
  /** Como ler o saldo: nas contas patrimoniais é o saldo da data; no resultado é o acumulado do exercício */
  leitura: string;
}

/** Plano de contas dos derivativos no FI-GL (ambiente de teste) */
export const CONTAS_DERIVATIVOS: ContaContabilDerivativos[] = [
  { conta: "1.1.5.01.1", descricao: "Instrumentos financeiros derivativos – ativo circulante", rubrica: "ativoCirculante", grupo: "Ativo", leitura: "Saldo devedor na data-base" },
  { conta: "1.1.5.02.1", descricao: "Depósitos em garantia – margem de futuros na B3", rubrica: "margem", grupo: "Ativo", leitura: "Saldo devedor na data-base" },
  { conta: "1.2.5.01.1", descricao: "Instrumentos financeiros derivativos – ativo não circulante", rubrica: "ativoNaoCirculante", grupo: "Ativo", leitura: "Saldo devedor na data-base" },
  { conta: "2.1.5.01.1", descricao: "Instrumentos financeiros derivativos – passivo circulante", rubrica: "passivoCirculante", grupo: "Passivo", leitura: "Saldo credor na data-base" },
  { conta: "2.2.5.01.1", descricao: "Instrumentos financeiros derivativos – passivo não circulante", rubrica: "passivoNaoCirculante", grupo: "Passivo", leitura: "Saldo credor na data-base" },
  { conta: "2.3.5.01.1", descricao: "Outros resultados abrangentes – hedge de fluxo de caixa", rubrica: "ora", grupo: "Patrimônio líquido", leitura: "Reserva na data-base, bruta de impostos (ganho = credor)" },
  { conta: "3.4.5.01.1", descricao: "Resultado financeiro – ganhos e perdas com derivativos", rubrica: "resultado", grupo: "Resultado", leitura: "Acumulado do exercício (ganho positivo)" },
];

/** Diferenças simuladas entre o TRM e o FI-GL (por empresa, para que a soma das empresas feche com o consolidado) */
export const DIFERENCAS_GL_DERIVATIVOS: { dataBase: string; empresa: string; conta: string; valor: number; motivo: string }[] = [
  {
    dataBase: "2026-03-31",
    empresa: "2000",
    conta: "2.2.5.01.1",
    valor: -38_214.6,
    motivo: "Marcação a mercado do SWP-03 (TPM1) executada após o corte do FI-GL – reprocessar e contabilizar",
  },
  {
    dataBase: "2026-06-30",
    empresa: "1000",
    conta: "3.4.5.01.1",
    valor: -18_400,
    motivo: "Ajuste diário do último pregão do FUT-01 (30/06) contabilizado no FI-GL em 01/07 – lançar por competência",
  },
  {
    dataBase: "2026-12-31",
    empresa: "3000",
    conta: "2.1.5.01.1",
    valor: -6_480.25,
    motivo: "NDF-06 avaliado no FI-GL com a curva de 30/12; o TRM foi reavaliado com a curva de fechamento – reprocessar o TPM1 e contabilizar",
  },
];

/** Diferenças simuladas entre o valor justo do TRM e a posição informada pela contraparte */
export const DIFERENCAS_CONTRAPARTE: { dataBase: string; contrato: string; valor: number; motivo: string }[] = [
  {
    dataBase: "2026-03-31",
    contrato: "SWP-01",
    valor: 41_870,
    motivo: "O banco corrige a ponta IPCA com o IPCA projetado; o TRM usa o último IPCA importado – validar a metodologia com a contraparte",
  },
  {
    dataBase: "2026-12-31",
    contrato: "NDF-05",
    valor: -12_630.4,
    motivo: "Posição do banco calculada com a PTAX de 30/12; o TRM usa a PTAX de fechamento – solicitar a posição atualizada",
  },
];

/** Tolerância da conciliação TRM × FI-GL (R$) */
export const TOLERANCIA_GL = 10;

/** Tolerância da conciliação com a contraparte: fração do nocional em reais (metodologias de curva diferentes) */
export const TOLERANCIA_CONTRAPARTE = 0.0005;

/** Dispersão máxima das diferenças de metodologia simuladas (fração do nocional), sempre dentro da tolerância */
export const DISPERSAO_CONTRAPARTE = 0.0002;

/** Fonte da posição externa usada na conciliação */
export function fontePosicaoExterna(tipo: "NDF" | "Swap" | "Opção" | "Futuro", contraparte: string): string {
  if (tipo === "Futuro") return "B3 – extrato de posições, ajustes e garantias do participante";
  return `${contraparte} – posição mensal de derivativos (valor a mercado informado pelo banco)`;
}

export type StatusEtapa = "Concluído" | "Com pendência" | "Pendente";

export interface EtapaChecklist {
  id: string;
  /** Dia útil em relação ao fechamento: DU-1 … DU+3 */
  dia: string;
  etapa: string;
  transacao: string | null;
  responsavel: string;
}

export const CHECKLIST_FECHAMENTO_DERIVATIVOS: EtapaChecklist[] = [
  { id: "mercado", dia: "DU-1", etapa: "Importar os dados de mercado do fechamento (PTAX, CDI, curva pré, cupom cambial e volatilidade)", transacao: "TBDM", responsavel: "Tesouraria" },
  { id: "carteira", dia: "DU-1", etapa: "Revisar novas operações, confirmações das contrapartes e vencimentos do mês (D00 e D03)", transacao: null, responsavel: "Tesouraria" },
  { id: "tbb1", dia: "DU-1", etapa: "Contabilizar os fluxos do período (prêmios, liquidações e ajustes diários)", transacao: "TBB1", responsavel: "Tesouraria" },
  { id: "tpm60", dia: "DU+1", etapa: "Calcular e gravar o valor justo dos derivativos de balcão", transacao: "TPM60", responsavel: "Risco de mercado" },
  { id: "tpm1", dia: "DU+1", etapa: "Avaliação na data-base: marcação a mercado no resultado e em ORA", transacao: "TPM1", responsavel: "Contabilidade" },
  { id: "cplp", dia: "DU+1", etapa: "Classificação ativo × passivo e circulante × não circulante (CPC 26)", transacao: null, responsavel: "Contabilidade" },
  { id: "gl", dia: "DU+2", etapa: "Conciliar TRM × FI-GL por conta contábil", transacao: null, responsavel: "Contabilidade" },
  { id: "contrapartes", dia: "DU+2", etapa: "Conciliar o valor justo com as posições informadas pelas contrapartes", transacao: null, responsavel: "Tesouraria" },
  { id: "b3", dia: "DU+2", etapa: "Conciliar futuros, ajustes e margem de garantia com os extratos da B3", transacao: null, responsavel: "Tesouraria" },
  { id: "nota", dia: "DU+3", etapa: "Revisar a análise de sensibilidade e os quadros da nota explicativa (D04 e D06)", transacao: null, responsavel: "Controladoria" },
  { id: "aprovacao", dia: "DU+3", etapa: "Aprovação da Controladoria e fechamento do período", transacao: null, responsavel: "Controladoria" },
];
