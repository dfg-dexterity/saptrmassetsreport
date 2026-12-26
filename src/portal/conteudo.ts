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
      "Build feito no próprio SAP S/4HANA, em ABAP Cloud e aderente ao Clean Core. Lê contratos, fluxos e posições do Treasury and Risk Management por CDS views e APIs liberadas, sem modificar o padrão da SAP.",
  },
  {
    codigo: "06 · Brasil",
    titulo: "Regras brasileiras",
    texto:
      "CDI, IPCA, TJLP e PTAX, IRRF regressivo e IOF, e os pronunciamentos do CPC que regem o fechamento de instrumentos financeiros: CPC 48, CPC 40, CPC 46, CPC 26, CPC 20 e CPC 03.",
  },
];

/** Ficha técnica: o que o cliente precisa ter e o que a assinatura inclui. */
export const FICHA: { rotulo: string; valor: string }[] = [
  { rotulo: "Build", valor: "Feito no SAP S/4HANA, em ABAP Cloud" },
  { rotulo: "Edição", valor: "Hoje, apenas SAP S/4HANA Private Edition" },
  { rotulo: "Versão mínima", valor: "SAP S/4HANA 2022" },
  { rotulo: "Pré-requisito", valor: "SAP Treasury and Risk Management (TRM) instalado" },
  { rotulo: "Inteligência artificial", valor: "Uso incluído na assinatura" },
  { rotulo: "Atualizações", valor: "Incluídas na assinatura" },
];

/** Perguntas frequentes, por assunto. Valem para os três produtos. */
export const FAQ: { grupo: string; itens: { pergunta: string; resposta: string }[] }[] = [
  {
    grupo: "Requisitos",
    itens: [
      {
        pergunta: "Onde o aplicativo é construído e onde ele roda?",
        resposta:
          "O build é feito no SAP S/4HANA, em ABAP Cloud, com apps no padrão SAP Fiori. O aplicativo roda dentro do seu S/4HANA, sem servidor à parte e sem copiar os contratos para outro sistema.",
      },
      {
        pergunta: "Quais edições e versões do SAP são atendidas?",
        resposta:
          "Hoje o aplicativo está disponível apenas para o SAP S/4HANA Private Edition, a partir da versão 2022. Public Edition, instalações on-premise e SAP ECC ainda não são atendidos.",
      },
      {
        pergunta: "Preciso ter o TRM?",
        resposta:
          "Sim. O SAP Treasury and Risk Management (TRM) precisa estar instalado, com os contratos lançados nele. É do TRM que saem os contratos, os fluxos e as posições. Se a sua empresa ainda não usa o TRM, a Dexterity também faz essa implantação.",
      },
      {
        pergunta: "Preciso contratar os três produtos?",
        resposta:
          "Não. Aplicações Financeiras, Captações Financeiras e Derivativos são vendidos separadamente. Você contrata um, dois ou os três.",
      },
      {
        pergunta: "Como é a implantação?",
        resposta:
          "Começa por um levantamento dos seus contratos, contas e regras. Depois vêm a instalação no S/4HANA, o mapeamento dos tipos de produto e das contas, os acessos e a conciliação inicial com o razão. O prazo é definido no levantamento.",
      },
    ],
  },
  {
    grupo: "Dados",
    itens: [
      {
        pergunta: "De onde vêm os dados?",
        resposta:
          "Do próprio SAP: contratos, fluxos, posições e avaliações do TRM, lançamentos do FI-GL, câmbio e taxas. A exceção são alguns dados que não existem no SAP e fazem parte de outros aceleradores da Dexterity, como o Market Data Feed, que traz índices, câmbio e curvas do BCB, da B3 e da ANBIMA, e o Rates & MTM, que calcula curvas e marcação a mercado.",
      },
      {
        pergunta: "Onde ficam as regras da minha empresa?",
        resposta:
          "Benchmark, limites da política de investimentos, covenants e mapeamento de contas são cadastrados no próprio aplicativo, com data de vigência e histórico de alterações.",
      },
      {
        pergunta: "O aplicativo altera alguma coisa no SAP?",
        resposta:
          "Não altera contratos nem lançamentos. Ele lê o TRM e o FI-GL e grava, em tabelas próprias, só os parâmetros e os resultados do fechamento. Captura, contabilização e liquidação das operações continuam no SAP padrão.",
      },
    ],
  },
  {
    grupo: "IA, atualização e Clean Core",
    itens: [
      {
        pergunta: "O aplicativo usa inteligência artificial?",
        resposta:
          "Sim, e o uso da IA está incluído na assinatura, sem cobrança à parte. Os números dos relatórios saem de regras de cálculo no SAP, com a origem de cada valor à vista.",
      },
      {
        pergunta: "O aplicativo fica atualizado?",
        resposta:
          "Sim, a ferramenta está sempre atualizada. As atualizações e o suporte fazem parte da assinatura e acompanham as novas versões do S/4HANA, as normas contábeis e as tabelas fiscais, como IRRF e IOF. Cada tabela fiscal tem vigência, e uma alíquota nova não muda um fechamento já aprovado.",
      },
      {
        pergunta: "É aderente ao Clean Core?",
        resposta:
          "Sim. O aplicativo é uma extensão em ABAP Cloud, lê o SAP por CDS views e APIs liberadas e não modifica o código padrão. Quando a SAP ainda não liberou uma interface, o acesso fica isolado em um componente separado. Assim, o upgrade do S/4HANA não esbarra em código padrão modificado.",
      },
    ],
  },
  {
    grupo: "Segurança e auditoria",
    itens: [
      {
        pergunta: "Quem pode ver cada informação?",
        resposta:
          "O acesso usa as autorizações do SAP, por empresa e por tipo de contrato, com papéis para tesouraria, contabilidade, controladoria, risco e auditoria. Quem prepara o fechamento não é quem aprova.",
      },
      {
        pergunta: "Atende um grupo com várias empresas?",
        resposta: "Sim. Os relatórios abrem por empresa ou no consolidado, e cada usuário vê só as empresas a que tem acesso.",
      },
      {
        pergunta: "Como a auditoria confere os números?",
        resposta:
          "O catálogo de CDS views mostra a origem de cada coluna, e as alterações de cadastro ficam registradas com usuário, data e valor anterior. Cada relatório exporta para Excel e PDF.",
      },
    ],
  },
];

export const SITE = "https://www.dexterityit.com.br";
