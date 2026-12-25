import { Lock } from "lucide-react";
import { useMemo, type ReactNode } from "react";
import { Link } from "react-router";
import { CartesianGrid, Legend, Line, LineChart, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import { Card } from "../../shared/components/fiori/Card";
import { DataTable, type Column } from "../../shared/components/fiori/DataTable";
import { AXIS_STYLE, HeaderKpi } from "../../shared/components/fiori/Kpi";
import { MessageStrip } from "../../shared/components/fiori/MessageStrip";
import { Tag } from "../../shared/components/fiori/ObjectStatus";
import { ReportPage } from "../../shared/components/shell/ReportPage";
import { FONTES_SAP, IMPORTACAO_SAP, ultimoDadoNaDataBase, type PremissasMercado } from "../../shared/data/mercado";
import { addDays, fmtDate, fmtMonthLong } from "../../shared/lib/dates";
import { exportarExcel } from "../../shared/lib/exportar";
import { fmtDec, fmtInt, fmtPct } from "../../shared/lib/format";
import { useDerivativos } from "../context/useDerivativos";
import { relatorioDerivativo } from "../data/catalogo";
import { COR_TIPO, ROTULO_TIPO, type TipoDerivativo } from "../data/contratos";
import {
  FONTES_MERCADO_DERIVATIVOS,
  fatorPre,
  inflacaoImplicita,
  mercadoNaData,
  taxaPre,
  taxaTermo,
  type MercadoDerivativos,
} from "../data/mercado";
import { diasUteis } from "../lib/calendario";

const rel = relatorioDerivativo("premissas");
const tooltipStyle = { borderRadius: 8, border: "1px solid #d9d9d9", fontFamily: "72, Arial", fontSize: 12 };
const COR_BASE = "#0070f2";
const COR_ABERTURA = "#8396a8";

// ---------------------------------------------------------------------------
// Helpers
// ---------------------------------------------------------------------------

/** "2026-03-31T19:05:00" → "31/03/2026 às 19:05" (sem conversão de fuso) */
function fmtDataHora(iso: string): string {
  return `${fmtDate(iso.slice(0, 10))} às ${iso.slice(11, 16)}`;
}

/** Diferença em pontos percentuais com sinal: "+0,35 p.p." */
function fmtPp(v: number): string {
  return `${v >= 0 ? "+" : "\u2212"}${fmtDec(Math.abs(v) * 100, 2)} p.p.`;
}

// ---------------------------------------------------------------------------
// Premissas gerais
// ---------------------------------------------------------------------------

interface LinhaPremissa {
  id: string;
  rotulo: string;
  uso: string;
  valor: string;
  valorSub?: string;
  /** valor exportado para o Excel (taxas em % a.a.) */
  excel: string | number;
  unidade: string;
  fonte: string;
  atualizacao: string;
}

function linhasPremissas(p: PremissasMercado, m: MercadoDerivativos, abertura: string, ultimoDado: string): LinhaPremissa[] {
  const atualizado = fmtDate(ultimoDado);
  return [
    {
      id: "dataBase",
      rotulo: "Data-base",
      uso: "Data de corte da carteira, da marcação a mercado e dos cenários (D00 a D06)",
      valor: fmtDate(p.dataBase),
      valorSub: fmtMonthLong(p.dataBase),
      excel: fmtDate(p.dataBase),
      unidade: "data",
      fonte: "Data de corte do fechamento (selecionável na barra superior)",
      atualizacao: "—",
    },
    {
      id: "abertura",
      rotulo: "Data de abertura do período",
      uso: "Saldo inicial da movimentação do valor justo e início do resultado do exercício (D01)",
      valor: fmtDate(abertura),
      valorSub: "31/12 do exercício anterior",
      excel: fmtDate(abertura),
      unidade: "data",
      fonte: "Derivada da data-base (encerramento do exercício anterior)",
      atualizacao: "—",
    },
    {
      id: "ptaxUSD",
      rotulo: "PTAX do dólar (venda)",
      uso: "Câmbio à vista dos NDF, das opções, do dólar futuro e da ponta cambial dos swaps; no vencimento, é a PTAX do fixing",
      valor: `R$\u00a0${fmtDec(m.spot.USD, 4)}`,
      valorSub: "por dólar",
      excel: m.spot.USD,
      unidade: "R$/US$",
      fonte: FONTES_MERCADO_DERIVATIVOS.ptax,
      atualizacao: atualizado,
    },
    {
      id: "ptaxEUR",
      rotulo: "PTAX do euro (venda)",
      uso: "Câmbio à vista e fixing dos NDF de euro",
      valor: `R$\u00a0${fmtDec(m.spot.EUR, 4)}`,
      valorSub: "por euro",
      excel: m.spot.EUR,
      unidade: "R$/€",
      fonte: FONTES_MERCADO_DERIVATIVOS.ptax,
      atualizacao: atualizado,
    },
    {
      id: "cdi",
      rotulo: "CDI a.a.",
      uso: "Âncora da curva pré (vértice de 1 dia) e correção das pontas em % do CDI; até a data-base vale a série histórica mensal",
      valor: fmtPct(p.cdi),
      excel: p.cdi * 100,
      unidade: "% a.a.",
      fonte: FONTES_SAP.cdi,
      atualizacao: atualizado,
    },
    {
      id: "ipca12m",
      rotulo: "IPCA 12 meses",
      uso: "Correção da ponta IPCA dos swaps, pro rata por dia corrido; até a data-base vale a série histórica mensal",
      valor: fmtPct(p.ipca12m),
      excel: p.ipca12m * 100,
      unidade: "% (12 meses)",
      fonte: FONTES_SAP.ipca12m,
      atualizacao: atualizado,
    },
    {
      id: "baseDiasUteis",
      rotulo: "Base de dias úteis",
      uso: "Curva pré, juro real, taxas prefixadas, PU do DI futuro e prazo das opções (calendário ANBIMA)",
      valor: `${fmtInt(p.baseDiasUteis)} dias úteis`,
      excel: p.baseDiasUteis,
      unidade: "dias úteis",
      fonte: FONTES_SAP.baseDiasUteis,
      atualizacao: "Parâmetro fixo",
    },
    {
      id: "baseCupom",
      rotulo: "Base do cupom cambial",
      uso: "Cupom cambial em dólar e em euro (taxa linear), usado no câmbio a termo e na ponta cambial dos swaps",
      valor: "360 dias corridos",
      excel: 360,
      unidade: "dias corridos",
      fonte: "Convenção de mercado do cupom cambial (parâmetro do SAP)",
      atualizacao: "Parâmetro fixo",
    },
  ];
}

// ---------------------------------------------------------------------------
// Curvas
// ---------------------------------------------------------------------------

interface LinhaPre {
  prazo: number;
  rotulo: string;
  taxa: number;
  taxaAbertura: number;
  fator: number;
  desconto: number;
}

interface LinhaCupom {
  prazo: number;
  rotulo: string;
  cupomUSD: number;
  termoUSD: number;
  cupomEUR: number;
  termoEUR: number;
}

interface LinhaReal {
  prazo: number;
  rotulo: string;
  real: number;
  pre: number;
  inflacao: number;
}

interface LinhaVol {
  prazo: number;
  rotulo: string;
  vol: number;
  volAbertura: number;
}

// ---------------------------------------------------------------------------
// Convenções de cálculo
// ---------------------------------------------------------------------------

const CONVENCOES: { tipo: TipoDerivativo; titulo: string; formula: string; detalhe: string }[] = [
  {
    tipo: "NDF",
    titulo: "NDF de moeda (balcão)",
    formula: "MTM = N × (F − K) ÷ (1 + pré)^(du/252) para o comprado em moeda; sinal oposto para o vendido",
    detalhe:
      "Câmbio a termo de mercado: F = PTAX × (1 + pré)^(du/252) ÷ (1 + cupom × dc/360). No vencimento, o contrato é liquidado pela PTAX do fixing: N × (PTAX − K).",
  },
  {
    tipo: "Swap",
    titulo: "Swaps (liquidação única no vencimento)",
    formula: "MTM = valor presente da ponta ativa − valor presente da ponta passiva",
    detalhe:
      "Cada ponta é atualizada pelo índice realizado até a data-base (CDI, IPCA ou PTAX), projetada até o vencimento e descontada: % do CDI e prefixada pela curva pré, cambial pelo cupom cambial e IPCA pelo juro real. A ponta em 100% do CDI vale o valor na curva.",
  },
  {
    tipo: "Opção",
    titulo: "Opções de dólar (balcão)",
    formula: "Prêmio pelo modelo de Garman-Kohlhagen; MTM = N × prêmio (positivo na comprada, negativo na vendida)",
    detalhe:
      "Taxas contínuas equivalentes à pré e ao cupom cambial, prazo em anos de 252 dias úteis e volatilidade implícita do prazo. No collar de custo zero, a put comprada e a call vendida são marcadas separadamente.",
  },
  {
    tipo: "Futuro",
    titulo: "Futuros (B3)",
    formula: "Valor justo zero no balanço após o ajuste diário",
    detalhe:
      "Dólar futuro: ajuste = quantidade × US$ 50.000 × variação da cotação. DI futuro: ajuste pela variação do PU (100.000 ÷ (1 + taxa)^(du/252)) contra o PU anterior corrigido pelo CDI. A margem de garantia depositada é um ativo separado.",
  },
];

const CLASSIFICACAO = [
  "Sinal: MTM positivo é ativo (a receber); MTM negativo é passivo (a pagar).",
  "Circulante × não circulante: vencimento em até 12 meses da data-base é circulante (CPC 26).",
  "Hierarquia de valor justo: futuros no nível 1 (preço cotado na B3); derivativos de balcão no nível 2 (dados observáveis) – CPC 46.",
  "Resultado × ORA: no hedge de fluxo de caixa, a parte efetiva da variação vai para ORA; nos demais contratos, toda a variação vai para o resultado financeiro (CPC 48).",
];

// ---------------------------------------------------------------------------
// Tela
// ---------------------------------------------------------------------------

export function PremissasDerivativos() {
  const { premissas: p, mercado: m, posicoes, abertura } = useDerivativos();
  const ultimoDado = ultimoDadoNaDataBase(p.dataBase);
  const importacao = fmtDataHora(IMPORTACAO_SAP.ultimaImportacao);
  const db = p.dataBase;

  const d = useMemo(() => {
    const mAbertura = mercadoNaData(abertura);
    const pre: LinhaPre[] = m.curvaPre.map((v) => {
      const fator = fatorPre(m, v.prazo);
      return { prazo: v.prazo, rotulo: v.rotulo, taxa: v.taxa, taxaAbertura: taxaPre(mAbertura, v.prazo), fator, desconto: 1 / fator };
    });
    const cupom: LinhaCupom[] = m.cupomCambial.USD.map((v, i) => {
      // Dias úteis do vértice pelo calendário, para compor o câmbio a termo
      const du = diasUteis(db, addDays(db, v.prazo));
      return {
        prazo: v.prazo,
        rotulo: v.rotulo,
        cupomUSD: v.taxa,
        termoUSD: taxaTermo(m, "USD", du, v.prazo),
        cupomEUR: m.cupomCambial.EUR[i].taxa,
        termoEUR: taxaTermo(m, "EUR", du, v.prazo),
      };
    });
    const real: LinhaReal[] = m.juroReal.map((v) => ({ prazo: v.prazo, rotulo: v.rotulo, real: v.taxa, pre: taxaPre(m, v.prazo), inflacao: inflacaoImplicita(m, v.prazo) }));
    const vol: LinhaVol[] = m.volatilidadeUSD.map((v, i) => ({ prazo: v.prazo, rotulo: v.rotulo, vol: v.taxa, volAbertura: mAbertura.volatilidadeUSD[i].taxa }));
    const grafico = pre.map((x) => ({ rotulo: x.rotulo, base: x.taxa * 100, abertura: x.taxaAbertura * 100 }));
    const valores = grafico.flatMap((x) => [x.base, x.abertura]);
    const pre1Ano = taxaPre(m, 252);
    const pre5Anos = taxaPre(m, 1260);
    return {
      mAbertura,
      pre,
      cupom,
      real,
      vol,
      grafico,
      yMin: Math.floor(Math.min(...valores) - 0.5),
      yMax: Math.ceil(Math.max(...valores) + 0.5),
      pre1Ano,
      pre5Anos,
      cupomUSD1Ano: m.cupomCambial.USD.find((v) => v.prazo === 360)?.taxa ?? m.cupomCambial.USD[0].taxa,
      vol90: m.volatilidadeUSD.find((v) => v.prazo === 90)?.taxa ?? m.volatilidadeUSD[0].taxa,
      termoUSD1Ano: cupom.find((x) => x.prazo === 360)?.termoUSD ?? m.spot.USD,
    };
  }, [m, abertura, db]);

  const premissas = linhasPremissas(p, m, abertura, ultimoDado);

  const exportar = () =>
    exportarExcel(
      `Premissas_Derivativos_${db}.xlsx`,
      [
        {
          nome: "Premissas",
          titulo: "Premissas – Derivativos",
          subtitulo: `Premissas gerais importadas do SAP (${IMPORTACAO_SAP.sistema}) em ${importacao}`,
          colunas: [
            { titulo: "Premissa", largura: 32 },
            { titulo: "Valor", tipo: "decimal", largura: 14 },
            { titulo: "Unidade", largura: 16 },
            { titulo: "Fonte no SAP", largura: 62 },
            { titulo: "Última atualização", largura: 18 },
            { titulo: "Uso nos relatórios de derivativos", largura: 70 },
          ],
          linhas: premissas.map((x) => [x.rotulo, x.excel, x.unidade, x.fonte, x.atualizacao, x.uso]),
          notas: [
            "Premissas somente leitura: para alterá-las, atualize os dados de mercado no SAP e reimporte.",
            "PTAX com quatro casas decimais; a liquidação dos contratos cambiais usa a PTAX de fechamento do mês do vencimento.",
          ],
        },
        {
          nome: "Curva pré",
          titulo: "Curva pré (DI × pré)",
          subtitulo: `Taxa a.a. (base 252) por vértice – data-base × abertura (${fmtDate(abertura)})`,
          colunas: [
            { titulo: "Vértice", largura: 12 },
            { titulo: "Dias úteis", tipo: "inteiro", largura: 12 },
            { titulo: "Taxa a.a.", tipo: "pct", largura: 12 },
            { titulo: "Taxa a.a. na abertura", tipo: "pct", largura: 20 },
            { titulo: "Fator de capitalização", tipo: "decimal", largura: 22 },
            { titulo: "Fator de desconto", tipo: "decimal", largura: 18 },
          ],
          linhas: d.pre.map((x) => [x.rotulo, x.prazo, x.taxa, x.taxaAbertura, Math.round(x.fator * 1e6) / 1e6, Math.round(x.desconto * 1e6) / 1e6]),
          notas: [
            "Curva ancorada no CDI (vértice de 1 dia); entre vértices, interpolação flat forward (taxa a termo constante).",
            "Fator de capitalização = (1 + taxa)^(du/252); fator de desconto = 1 ÷ fator de capitalização.",
          ],
        },
        {
          nome: "Cupom cambial",
          titulo: "Cupom cambial e câmbio a termo",
          subtitulo: "Cupom linear a.a. (base 360) por prazo em dias corridos",
          colunas: [
            { titulo: "Vértice", largura: 14 },
            { titulo: "Dias corridos", tipo: "inteiro", largura: 14 },
            { titulo: "Cupom em dólar", tipo: "pct", largura: 16 },
            { titulo: "Dólar a termo (R$)", tipo: "decimal", largura: 18 },
            { titulo: "Cupom em euro", tipo: "pct", largura: 16 },
            { titulo: "Euro a termo (R$)", tipo: "decimal", largura: 18 },
          ],
          linhas: d.cupom.map((x) => [x.rotulo, x.prazo, x.cupomUSD, Math.round(x.termoUSD * 1e4) / 1e4, x.cupomEUR, Math.round(x.termoEUR * 1e4) / 1e4]),
          notas: ["Câmbio a termo: F = PTAX × (1 + pré)^(du/252) ÷ (1 + cupom × dc/360).", "Entre vértices, interpolação linear do cupom."],
        },
        {
          nome: "Juro real",
          titulo: "Juro real (cupom de IPCA) e inflação implícita",
          subtitulo: "Taxa a.a. (base 252) por vértice em dias úteis",
          colunas: [
            { titulo: "Vértice", largura: 12 },
            { titulo: "Dias úteis", tipo: "inteiro", largura: 12 },
            { titulo: "Juro real a.a.", tipo: "pct", largura: 16 },
            { titulo: "Pré a.a.", tipo: "pct", largura: 12 },
            { titulo: "Inflação implícita a.a.", tipo: "pct", largura: 22 },
          ],
          linhas: d.real.map((x) => [x.rotulo, x.prazo, x.real, x.pre, x.inflacao]),
          notas: ["Inflação implícita = (1 + pré) ÷ (1 + juro real) − 1."],
        },
        {
          nome: "Volatilidade",
          titulo: "Volatilidade implícita do dólar",
          subtitulo: "Volatilidade a.a. no dinheiro por prazo em dias corridos",
          colunas: [
            { titulo: "Vértice", largura: 14 },
            { titulo: "Dias corridos", tipo: "inteiro", largura: 14 },
            { titulo: "Volatilidade a.a.", tipo: "pct", largura: 18 },
            { titulo: "Volatilidade a.a. na abertura", tipo: "pct", largura: 26 },
          ],
          linhas: d.vol.map((x) => [x.rotulo, x.prazo, x.vol, x.volAbertura]),
          notas: ["A mesma volatilidade vale para todos os preços de exercício (superfície sem sorriso)."],
        },
        {
          nome: "Convenções",
          titulo: "Convenções de cálculo por instrumento",
          subtitulo: "Fórmulas do valor justo usadas na marcação a mercado (D02)",
          colunas: [
            { titulo: "Instrumento", largura: 34 },
            { titulo: "Fórmula", largura: 80 },
            { titulo: "Detalhe", largura: 120 },
          ],
          linhas: [...CONVENCOES.map((c) => [c.titulo, c.formula, c.detalhe]), ...CLASSIFICACAO.map((t) => ["Classificação", t, ""])],
        },
      ],
      db,
    );

  const colPremissas: Column<LinhaPremissa>[] = [
    {
      key: "premissa",
      header: "Premissa",
      minWidth: 280,
      render: (x) => (
        <div className="min-w-0 py-0.5">
          <div className="font-semibold text-text">{x.rotulo}</div>
          <div className="text-xs text-label leading-snug mt-0.5">{x.uso}</div>
        </div>
      ),
    },
    {
      key: "valor",
      header: "Valor",
      align: "right",
      minWidth: 150,
      render: (x) => (
        <div>
          <div className="inline-flex items-center gap-1.5 font-bold text-text">
            <Lock className="w-3 h-3 text-label shrink-0" aria-label="Somente leitura" />
            {x.valor}
          </div>
          {x.valorSub && <div className="text-xs text-label font-normal">{x.valorSub}</div>}
        </div>
      ),
    },
    {
      key: "fonte",
      header: "Fonte no SAP",
      minWidth: 300,
      render: (x) => <span className="text-label">{x.fonte}</span>,
    },
    {
      key: "atualizacao",
      header: "Última atualização",
      align: "right",
      minWidth: 140,
      render: (x) => <span className={x.atualizacao.includes("/") ? "text-text" : "text-label"}>{x.atualizacao}</span>,
    },
  ];

  const colPre: Column<LinhaPre>[] = [
    { key: "vertice", header: "Vértice", minWidth: 90, render: (x) => <span className="font-semibold">{x.rotulo}</span> },
    { key: "du", header: "Dias úteis", align: "right", minWidth: 90, render: (x) => fmtInt(x.prazo) },
    { key: "taxa", header: "Taxa a.a.", align: "right", minWidth: 100, render: (x) => <span className="font-bold">{fmtPct(x.taxa)}</span> },
    {
      key: "abertura",
      header: "Na abertura",
      headerTitle: `Taxa a.a. do mesmo vértice em ${fmtDate(abertura)}`,
      align: "right",
      minWidth: 110,
      render: (x) => <span className="text-label">{fmtPct(x.taxaAbertura)}</span>,
    },
    { key: "fator", header: "Fator de capitalização", headerTitle: "(1 + taxa)^(du/252)", align: "right", minWidth: 150, render: (x) => fmtDec(x.fator, 6) },
    { key: "desconto", header: "Fator de desconto", headerTitle: "1 ÷ fator de capitalização", align: "right", minWidth: 130, render: (x) => fmtDec(x.desconto, 6) },
  ];

  const colCupom: Column<LinhaCupom>[] = [
    { key: "vertice", header: "Vértice", minWidth: 100, render: (x) => <span className="font-semibold">{x.rotulo}</span> },
    { key: "cupomUSD", header: "Cupom em dólar", align: "right", minWidth: 120, render: (x) => <span className="font-bold">{fmtPct(x.cupomUSD)}</span> },
    { key: "termoUSD", header: "Dólar a termo", headerTitle: "PTAX × (1 + pré)^(du/252) ÷ (1 + cupom × dc/360)", align: "right", minWidth: 120, render: (x) => fmtDec(x.termoUSD, 4) },
    { key: "cupomEUR", header: "Cupom em euro", align: "right", minWidth: 120, render: (x) => <span className="font-bold">{fmtPct(x.cupomEUR)}</span> },
    { key: "termoEUR", header: "Euro a termo", headerTitle: "PTAX × (1 + pré)^(du/252) ÷ (1 + cupom × dc/360)", align: "right", minWidth: 120, render: (x) => fmtDec(x.termoEUR, 4) },
  ];

  const colReal: Column<LinhaReal>[] = [
    { key: "vertice", header: "Vértice", minWidth: 90, render: (x) => <span className="font-semibold">{x.rotulo}</span> },
    { key: "du", header: "Dias úteis", align: "right", minWidth: 90, render: (x) => fmtInt(x.prazo) },
    { key: "real", header: "Juro real a.a.", align: "right", minWidth: 120, render: (x) => <span className="font-bold">{fmtPct(x.real)}</span> },
    { key: "pre", header: "Pré a.a.", align: "right", minWidth: 100, render: (x) => <span className="text-label">{fmtPct(x.pre)}</span> },
    { key: "inflacao", header: "Inflação implícita", headerTitle: "(1 + pré) ÷ (1 + juro real) − 1", align: "right", minWidth: 140, render: (x) => fmtPct(x.inflacao) },
  ];

  const colVol: Column<LinhaVol>[] = [
    { key: "vertice", header: "Vértice", minWidth: 100, render: (x) => <span className="font-semibold">{x.rotulo}</span> },
    { key: "dc", header: "Dias corridos", align: "right", minWidth: 110, render: (x) => fmtInt(x.prazo) },
    { key: "vol", header: "Volatilidade a.a.", align: "right", minWidth: 130, render: (x) => <span className="font-bold">{fmtPct(x.vol)}</span> },
    {
      key: "abertura",
      header: "Na abertura",
      headerTitle: `Volatilidade do mesmo vértice em ${fmtDate(abertura)}`,
      align: "right",
      minWidth: 110,
      render: (x) => <span className="text-label">{fmtPct(x.volAbertura)}</span>,
    },
  ];

  return (
    <ReportPage
      relatorio={rel}
      onExport={exportar}
      kpis={
        <>
          <HeaderKpi label="PTAX do dólar" value={fmtDec(m.spot.USD, 4)} sub={`Euro ${fmtDec(m.spot.EUR, 4)}`} />
          <HeaderKpi label="CDI a.a." value={fmtPct(p.cdi)} sub={`Pré de 1 ano ${fmtPct(d.pre1Ano)}`} />
          <HeaderKpi label="Cupom cambial (US$)" value={fmtPct(d.cupomUSD1Ano)} sub="360 dias · linear, base 360" />
          <HeaderKpi label="Volatilidade do dólar" value={fmtPct(d.vol90, 1)} sub="implícita de 90 dias, a.a." />
        </>
      }
    >
      <MessageStrip design="information">
        Os dados de mercado são <strong>importados do SAP</strong> ({IMPORTACAO_SAP.sistema}) e são somente leitura. Última importação em{" "}
        {importacao}; último dado disponível na data-base: <strong>{fmtDate(ultimoDado)}</strong>. A marcação a mercado de cada data-base
        usa a PTAX e as curvas daquela data; os vencimentos e os fixings caem no último dia útil do mês e são liquidados pela PTAX de
        fechamento. Para alterar uma premissa, atualize os dados de mercado no SAP.
      </MessageStrip>

      <Card
        title="Premissas gerais"
        subtitle={`Vigentes na data-base ${fmtDate(db)} · importação de ${importacao}`}
        status={
          <Tag color="#556b82">
            <Lock className="w-2.5 h-2.5 mr-1" />
            Importado do SAP
          </Tag>
        }
        bodyClassName="px-0 pb-0"
      >
        <div className="hidden lg:block">
          <DataTable columns={colPremissas} rows={premissas} rowKey={(x) => x.id} />
        </div>
        {/* Pop-in (sap.m.Table responsiva): em telas estreitas as colunas descem para baixo da premissa */}
        <ul className="lg:hidden border-t border-[#a8b2bd] divide-y divide-line-soft">
          {premissas.map((x) => (
            <li key={x.id} className="px-4 py-3">
              <div className="flex items-start justify-between gap-3">
                <div className="min-w-0">
                  <div className="text-sm font-semibold text-text">{x.rotulo}</div>
                  <div className="text-xs text-label leading-snug mt-0.5">{x.uso}</div>
                </div>
                <div className="text-right shrink-0">
                  <div className="inline-flex items-center gap-1.5 text-sm font-bold text-text tabular whitespace-nowrap">
                    <Lock className="w-3 h-3 text-label shrink-0" aria-label="Somente leitura" />
                    {x.valor}
                  </div>
                  {x.valorSub && <div className="text-xs text-label">{x.valorSub}</div>}
                </div>
              </div>
              <div className="text-xs text-label leading-snug mt-1.5">
                <span className="text-text">Fonte no SAP:</span> {x.fonte}
                {x.atualizacao !== "—" && (
                  <>
                    {" · "}
                    <span className="text-text">Última atualização:</span> {x.atualizacao}
                  </>
                )}
              </div>
            </li>
          ))}
        </ul>
      </Card>

      <div className="grid grid-cols-1 xl:grid-cols-5 gap-5">
        <Card
          className="xl:col-span-3"
          title="Curva pré (DI × pré)"
          subtitle="Taxa a.a. (base 252) por vértice em dias úteis; desconta os fluxos em reais e projeta o CDI"
          bodyClassName="px-0 pb-0"
        >
          <DataTable columns={colPre} rows={d.pre} rowKey={(x) => String(x.prazo)} />
          <p className="text-xs text-label px-4 py-3 leading-relaxed">
            Curva ancorada no CDI (vértice de 1 dia). Entre vértices, interpolação flat forward (taxa a termo constante); além do último
            vértice, a taxa fica constante. Fonte: {FONTES_MERCADO_DERIVATIVOS.curvaPre}.
          </p>
        </Card>

        <Card
          className="xl:col-span-2 flex flex-col"
          bodyClassName="flex-1 flex flex-col"
          title="Curva pré: data-base × abertura"
          subtitle={`% a.a. por vértice em ${fmtDate(db)} e em ${fmtDate(abertura)}`}
        >
          <div className="grid grid-cols-3 gap-3 mb-4">
            <Mini rotulo="Pré de 1 ano" valor={fmtPct(d.pre1Ano)} />
            <Mini rotulo="Pré de 5 anos" valor={fmtPct(d.pre5Anos)} />
            <Mini rotulo="1 ano × abertura" valor={fmtPp(d.pre1Ano - taxaPre(d.mAbertura, 252))} />
          </div>
          <div className="h-64 xl:h-auto xl:flex-1 xl:min-h-[260px] -ml-2">
            <ResponsiveContainer width="100%" height="100%">
              <LineChart data={d.grafico} margin={{ top: 8, right: 12, left: 0, bottom: 0 }}>
                <CartesianGrid vertical={false} stroke="#e5e5e5" />
                <XAxis dataKey="rotulo" tick={AXIS_STYLE} tickLine={false} axisLine={{ stroke: "#a8b2bd" }} interval="preserveStartEnd" />
                <YAxis
                  domain={[d.yMin, d.yMax]}
                  tickFormatter={(v: number) => `${fmtDec(v, 0)}%`}
                  tick={AXIS_STYLE}
                  tickLine={false}
                  axisLine={false}
                  width={40}
                  allowDecimals={false}
                />
                <Tooltip contentStyle={tooltipStyle} formatter={(v: number, n: string) => [`${fmtDec(v, 2)}% a.a.`, n]} />
                <Legend
                  wrapperStyle={{ fontSize: 12, fontFamily: "72, Arial" }}
                  iconType="plainline"
                  iconSize={16}
                  formatter={(v: string) => <span style={{ color: "#1d2d3e" }}>{v}</span>}
                />
                <Line dataKey="base" name={`Data-base (${fmtDate(db)})`} type="monotone" stroke={COR_BASE} strokeWidth={2} dot={{ r: 3 }} activeDot={{ r: 4 }} isAnimationActive={false} />
                <Line
                  dataKey="abertura"
                  name={`Abertura (${fmtDate(abertura)})`}
                  type="monotone"
                  stroke={COR_ABERTURA}
                  strokeWidth={2}
                  strokeDasharray="6 4"
                  dot={false}
                  activeDot={{ r: 4 }}
                  isAnimationActive={false}
                />
              </LineChart>
            </ResponsiveContainer>
          </div>
        </Card>
      </div>

      <div className="grid grid-cols-1 xl:grid-cols-2 gap-5">
        <Card
          title="Cupom cambial e câmbio a termo"
          subtitle="Cupom linear a.a. (base 360) por prazo em dias corridos; dólar e euro a termo implícitos"
          bodyClassName="px-0 pb-0"
        >
          <DataTable columns={colCupom} rows={d.cupom} rowKey={(x) => String(x.prazo)} />
          <p className="text-xs text-label px-4 py-3 leading-relaxed">
            Câmbio a termo: F = PTAX × (1 + pré)^(du/252) ÷ (1 + cupom × dc/360). Dólar a termo de 360 dias: R$&nbsp;{fmtDec(d.termoUSD1Ano, 4)}.
            Fonte: {FONTES_MERCADO_DERIVATIVOS.cupomCambial}.
          </p>
        </Card>

        <div className="space-y-5">
          <Card title="Juro real e inflação implícita" subtitle="Cupom de IPCA a.a. (base 252); desconta a ponta IPCA dos swaps" bodyClassName="px-0 pb-0">
            <DataTable columns={colReal} rows={d.real} rowKey={(x) => String(x.prazo)} />
            <p className="text-xs text-label px-4 py-3 leading-relaxed">Fonte: {FONTES_MERCADO_DERIVATIVOS.juroReal}.</p>
          </Card>

          <Card title="Volatilidade implícita do dólar" subtitle="Volatilidade a.a. no dinheiro por prazo; usada no prêmio das opções" bodyClassName="px-0 pb-0">
            <DataTable columns={colVol} rows={d.vol} rowKey={(x) => String(x.prazo)} />
            <p className="text-xs text-label px-4 py-3 leading-relaxed">
              A mesma volatilidade vale para todos os preços de exercício. Fonte: {FONTES_MERCADO_DERIVATIVOS.volatilidade}.
            </p>
          </Card>
        </div>
      </div>

      <Card
        title="Convenções de cálculo"
        subtitle={`Fórmulas do valor justo por instrumento · ${fmtInt(posicoes.length)} ${posicoes.length === 1 ? "contrato marcado" : "contratos marcados"} na data-base`}
      >
        <ul className="grid grid-cols-1 lg:grid-cols-2 gap-x-8 gap-y-4">
          {CONVENCOES.map((c) => (
            <li key={c.tipo} className="min-w-0">
              <div className="flex items-center gap-2">
                <Tag color={COR_TIPO[c.tipo]}>{ROTULO_TIPO[c.tipo]}</Tag>
                <span className="text-sm font-bold text-text">{c.titulo}</span>
              </div>
              <div className="text-[13px] text-text font-semibold mt-1.5 leading-relaxed">{c.formula}</div>
              <div className="text-[13px] text-label mt-0.5 leading-relaxed">{c.detalhe}</div>
            </li>
          ))}
        </ul>
        <ul className="mt-4 pt-3 border-t border-line-soft space-y-1 text-[13px] text-label leading-relaxed list-disc pl-5">
          {CLASSIFICACAO.map((t) => (
            <li key={t}>{t}</li>
          ))}
        </ul>
        <p className="text-xs text-label mt-4 leading-relaxed">
          A memória de cálculo de cada contrato (dias, taxas, fatores e valor presente das pontas) está no relatório de marcação a mercado (
          <Link to="/d02-marcacao-a-mercado" className="text-link hover:underline">
            D02
          </Link>
          ); os cenários de câmbio, juros e inflação estão no relatório de exposição e sensibilidade (
          <Link to="/d04-sensibilidade" className="text-link hover:underline">
            D04
          </Link>
          ).
        </p>
      </Card>
    </ReportPage>
  );
}

function Mini({ rotulo, valor }: { rotulo: string; valor: ReactNode }) {
  return (
    <div className="rounded-lg bg-[#f5f6f7] px-3 py-2 min-w-0 flex flex-col justify-between">
      <div className="text-xs text-label leading-tight">{rotulo}</div>
      <div className="text-base sm:text-lg font-bold tabular text-text whitespace-nowrap mt-0.5">{valor}</div>
    </div>
  );
}
