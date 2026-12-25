import { RELATORIOS as RELATORIOS_APLICACOES } from "../aplicacoes/data/catalogo";
import { RELATORIOS_CAPTACOES } from "../captacoes/data/catalogo";
import { RELATORIOS_DERIVATIVOS } from "../derivativos/data/catalogo";
import type { ProdutoId } from "../shared/acesso/acesso";
import { DATAS_BASE } from "../shared/context/MercadoContext";
import type { RelatorioBase } from "../shared/data/relatorio";

/** Um produto do Reporting Pack como aparece no portal e na página do site (vendidos separadamente). */
export interface ProdutoPortal {
  id: ProdutoId;
  ordem: string;
  nome: string;
  /** linha de escopo no topo do cartão */
  escopo: string[];
  subtitulo: string;
  resumo: string;
  destaques: string[];
  /** instrumentos cobertos */
  cobre: string;
  pagina: string;
  /** relatórios do fechamento (códigos R, C ou D) */
  relatorios: RelatorioBase[];
  /** apps de apoio: premissas, bases, painel de KPIs e catálogo de CDS */
  apoio: RelatorioBase[];
}

const ehRelatorio = (r: RelatorioBase) => /^[A-Z]\d{2}$/.test(r.codigo);
const porCodigo = (a: RelatorioBase, b: RelatorioBase) => a.codigo.localeCompare(b.codigo);

function produto(base: Omit<ProdutoPortal, "relatorios" | "apoio">, catalogo: RelatorioBase[]): ProdutoPortal {
  return {
    ...base,
    relatorios: catalogo.filter(ehRelatorio).sort(porCodigo),
    apoio: catalogo.filter((r) => !ehRelatorio(r)),
  };
}

export const PRODUTOS: ProdutoPortal[] = [
  produto(
    {
      id: "aplicacoes",
      ordem: "01",
      nome: "Aplicações Financeiras",
      escopo: ["Posição", "Rentabilidade", "Conciliação"],
      subtitulo: "A carteira de aplicações no fechamento",
      resumo:
        "Posição, movimentação, rentabilidade, tributos e conciliação das aplicações da tesouraria, por data-base, até o quadro de movimentação da nota explicativa.",
      destaques: [
        "Carteira-Mestre: todos os contratos em reais, com curva, mercado, tributos e valor contábil",
        "Rentabilidade em % do CDI contra o benchmark da política de investimentos",
        "IRRF regressivo, IOF e come-cotas calculados contrato a contrato",
        "Conciliação TRM × FI-GL × extrato e movimentação da nota explicativa",
      ],
      cobre: "Renda fixa bancária, títulos públicos, fundos de investimento e time deposits",
      pagina: "aplicacoes.html",
    },
    RELATORIOS_APLICACOES,
  ),
  produto(
    {
      id: "captacoes",
      ordem: "02",
      nome: "Captações Financeiras",
      escopo: ["Dívida", "Covenants", "Nota explicativa"],
      subtitulo: "A dívida no fechamento",
      resumo:
        "Carteira, cronograma, custo da dívida, covenants e conciliação das captações, por data-base, com a nota explicativa de empréstimos e financiamentos pronta.",
      destaques: [
        "Saldo pelo custo amortizado e custo efetivo de cada contrato",
        "Circulante × não circulante e cronograma de amortização por ano",
        "Covenants com folga, waiver e reclassificação para o circulante",
        "Conciliação TRM × FI-GL × extrato e nota explicativa de captações",
      ],
      cobre: "BNDES FINEM e FINAME, debêntures, CRA, CRI e CCB",
      pagina: "captacoes.html",
    },
    RELATORIOS_CAPTACOES,
  ),
  produto(
    {
      id: "derivativos",
      ordem: "03",
      nome: "Derivativos",
      escopo: ["Valor justo", "Risco", "Conciliação"],
      subtitulo: "A carteira de derivativos no fechamento",
      resumo:
        "Carteira, marcação a mercado, movimentação do valor justo, vencimentos, sensibilidade e conciliação dos derivativos, por data-base, com a nota explicativa pronta.",
      destaques: [
        "Valor justo de cada contrato, com a memória de cálculo da marcação a mercado",
        "Movimentação do valor justo aberta em resultado financeiro e ORA",
        "Exposição por fator de risco e análise de sensibilidade por cenário",
        "Conciliação TRM × FI-GL × contraparte e B3 e nota explicativa de derivativos",
      ],
      cobre: "NDF, swaps, opções de moeda e futuros na B3",
      pagina: "derivativos.html",
    },
    RELATORIOS_DERIVATIVOS,
  ),
];

export const TOTAL_RELATORIOS = PRODUTOS.reduce((n, p) => n + p.relatorios.length, 0);
export const TOTAL_FECHAMENTOS = DATAS_BASE.length;

/** Informações do aplicativo: valem para os três produtos. */
export const APLICATIVO: { codigo: string; titulo: string; texto: string }[] = [
  {
    codigo: "01 · Fiori",
    titulo: "Padrão SAP Fiori",
    texto:
      "Apps no padrão SAP Fiori, tema Horizon. O launchpad organiza os relatórios na ordem do fechamento e a central de alertas mostra o que pede atenção na data-base.",
  },
  {
    codigo: "02 · Data-base",
    titulo: "Fechamento por data-base",
    texto: `Troque a data-base no topo e todos os relatórios recalculam, no consolidado ou por empresa. A demo traz ${TOTAL_FECHAMENTOS} fechamentos mensais, de outubro de 2025 a dezembro de 2026.`,
  },
  {
    codigo: "03 · Origem",
    titulo: "Cada número com origem",
    texto:
      "O catálogo de CDS views mostra de onde vem cada coluna. O saldo final da movimentação é igual ao da carteira e ao da nota explicativa, e a diferença aparece na tela.",
  },
  {
    codigo: "04 · Exportação",
    titulo: "Excel e PDF",
    texto: "Cada relatório exporta para Excel e imprime em PDF, pronto para a pasta do fechamento e para a auditoria.",
  },
  {
    codigo: "05 · Clean Core",
    titulo: "Dentro do S/4HANA",
    texto:
      "Extensão em ABAP Cloud no próprio SAP S/4HANA. Lê contratos, fluxos e posições do Treasury and Risk Management por CDS views e APIs liberadas, sem modificar o padrão da SAP.",
  },
  {
    codigo: "06 · Brasil",
    titulo: "Regras brasileiras",
    texto:
      "CDI, IPCA, TJLP e PTAX, IRRF regressivo e IOF, e os pronunciamentos do CPC que regem o fechamento de instrumentos financeiros: CPC 48, CPC 40, CPC 46, CPC 26, CPC 20 e CPC 03.",
  },
];

export const SITE = "https://www.dexterityit.com.br";
