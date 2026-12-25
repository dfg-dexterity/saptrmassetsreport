import { useMemo, useState } from "react";
import { Link } from "react-router";
import { Card } from "../../shared/components/fiori/Card";
import { DataTable } from "../../shared/components/fiori/DataTable";
import { HeaderKpi } from "../../shared/components/fiori/Kpi";
import { KpiCard, KpiPlacar, KpiSecao, contarPlacar, type KpiModo } from "../../shared/components/fiori/KpiCard";
import { ObjectStatus, type ValueState } from "../../shared/components/fiori/ObjectStatus";
import { ReportPage } from "../../shared/components/shell/ReportPage";
import { fmtDate, lastMonthEnds, previousYearEnd } from "../../shared/lib/dates";
import { exportarExcel } from "../../shared/lib/exportar";
import { fmtCompact, fmtPct } from "../../shared/lib/format";
import { useDerivativos } from "../context/useDerivativos";
import { relatorioDerivativo } from "../data/catalogo";
import { CONTRATOS_DERIVATIVOS } from "../data/contratos";
import { fechamentoDerivativos } from "../lib/fechamento";
import { movimentacaoDerivativos } from "../lib/movimentacao";
import { posicoesDerivativos, totaisCarteira } from "../lib/precificacao";
import { dv01, exposicaoPorFator } from "../lib/sensibilidade";
import { somar } from "./comum";

const rel = relatorioDerivativo("kpis");

type SecaoId = "valor" | "risco" | "controle";
const SECOES: { id: SecaoId; titulo: string }[] = [
  { id: "valor", titulo: "1. Valor justo e resultado" },
  { id: "risco", titulo: "2. Risco e concentração" },
  { id: "controle", titulo: "3. Liquidez e controle" },
];

interface DefKpi {
  id: string;
  secao: SecaoId;
  curto: string;
  nome: string;
  formula: string;
  unidade: "brl" | "pct";
  rota: string;
  origem: string;
  /** Meta interna fictícia; `aviso` = nível a partir do qual entra em atenção */
  meta?: { tipo: "max" | "min"; limite: number; aviso: number };
  /** O aumento do indicador é favorável? null = informativo */
  altaBoa: boolean | null;
}

const KPIS: DefKpi[] = [
  { id: "valorJusto", secao: "valor", curto: "Valor justo", nome: "Valor justo líquido", formula: "Ativo − passivo da carteira", unidade: "brl", rota: "/d00-carteira", origem: "D00 · Carteira", altaBoa: true },
  { id: "nocional", secao: "valor", curto: "Nocional", nome: "Nocional em carteira", formula: "Soma dos nocionais, convertidos pela PTAX", unidade: "brl", rota: "/d00-carteira", origem: "D00 · Carteira", altaBoa: null },
  { id: "resultado", secao: "valor", curto: "Resultado", nome: "Efeito no resultado", formula: "Ganhos e perdas no exercício", unidade: "brl", rota: "/d01-movimentacao", origem: "D01 · Movimentação", altaBoa: true },
  { id: "ora", secao: "valor", curto: "ORA", nome: "Reserva de hedge em ORA", formula: "Hedge de fluxo de caixa, bruta de impostos", unidade: "brl", rota: "/d01-movimentacao", origem: "D01 · Movimentação", altaBoa: true },
  { id: "hedge", secao: "risco", curto: "Hedge acc.", nome: "Designado para hedge accounting", formula: "Nocional designado ÷ nocional total", unidade: "pct", rota: "/d00-carteira", origem: "D00 · Carteira", meta: { tipo: "min", limite: 0.4, aviso: 0.45 }, altaBoa: true },
  { id: "concentracao", secao: "risco", curto: "Concentração", nome: "Maior contraparte de balcão", formula: "Nocional da maior contraparte ÷ nocional de balcão (collar contado uma vez)", unidade: "pct", rota: "/d00-carteira", origem: "D00 · Carteira", meta: { tipo: "max", limite: 0.5, aviso: 0.42 }, altaBoa: false },
  { id: "passivo", secao: "risco", curto: "Passivo", nome: "Maior passivo por contraparte", formula: "Maior valor justo líquido a pagar a um banco", unidade: "brl", rota: "/d02-marcacao-a-mercado", origem: "D02 · Marcação", meta: { tipo: "max", limite: 2_000_000, aviso: 1_500_000 }, altaBoa: false },
  { id: "dv01", secao: "risco", curto: "DV01", nome: "DV01 da carteira", formula: "Efeito absoluto de 1 ponto-base na curva pré", unidade: "brl", rota: "/d04-sensibilidade", origem: "D04 · Sensibilidade", meta: { tipo: "max", limite: 5_000, aviso: 4_000 }, altaBoa: false },
  { id: "dolar", secao: "controle", curto: "Dólar", nome: "Exposição líquida em dólar", formula: "Nocional líquido, opções pelo delta", unidade: "brl", rota: "/d04-sensibilidade", origem: "D04 · Sensibilidade", altaBoa: null },
  { id: "curtoPrazo", secao: "controle", curto: "Até 90 dias", nome: "Vencimentos em até 90 dias", formula: "Nocional que vence em até 90 dias ÷ nocional total", unidade: "pct", rota: "/d03-vencimentos", origem: "D03 · Vencimentos", meta: { tipo: "max", limite: 0.4, aviso: 0.3 }, altaBoa: false },
  { id: "margem", secao: "controle", curto: "Margem B3", nome: "Cobertura da margem na B3", formula: "Margem depositada ÷ margem exigida", unidade: "pct", rota: "/d05-fechamento", origem: "D05 · Fechamento", meta: { tipo: "min", limite: 1, aviso: 1 }, altaBoa: true },
  { id: "conciliacao", secao: "controle", curto: "Conciliação", nome: "Itens conciliados", formula: "Contas, contratos e futuros sem pendência ÷ total", unidade: "pct", rota: "/d05-fechamento", origem: "D05 · Fechamento", meta: { tipo: "min", limite: 0.9, aviso: 1 }, altaBoa: true },
];

const cache = new Map<string, Record<string, number>>();

/** Todos os indicadores do consolidado na data */
export function indicadoresNaData(data: string): Record<string, number> {
  const hit = cache.get(data);
  if (hit) return hit;
  const pos = posicoesDerivativos(CONTRATOS_DERIVATIVOS, data);
  const t = totaisCarteira(pos);
  const mov = movimentacaoDerivativos(CONTRATOS_DERIVATIVOS, previousYearEnd(data), data).total;
  const f = fechamentoDerivativos(CONTRATOS_DERIVATIVOS, data);
  const balcao = pos.filter((x) => x.c.tipo !== "Futuro");
  const porBanco = new Map<string, { nocional: number; vj: number }>();
  for (const x of balcao) {
    const g = porBanco.get(x.c.contraparte) ?? { nocional: 0, vj: 0 };
    // As duas pernas de um collar protegem o mesmo nocional: conta-se só a comprada
    if (!(x.c.tipo === "Opção" && x.c.estrutura && x.c.posicao === "vendida")) g.nocional += x.nocionalBRL;
    g.vj += x.valorJusto;
    porBanco.set(x.c.contraparte, g);
  }
  const bancos = [...porBanco.values()];
  const nocBalcao = somar(bancos, (g) => g.nocional);
  const itens = f.gl.length + f.contrapartes.length + f.b3.length;
  const out = {
    valorJusto: t.valorJusto,
    nocional: t.nocionalBRL,
    resultado: mov.variacaoResultado,
    ora: mov.oraFinal,
    hedge: t.nocionalBRL ? somar(pos.filter((x) => x.c.hedgeAccounting), (x) => x.nocionalBRL) / t.nocionalBRL : 0,
    concentracao: nocBalcao ? Math.max(...bancos.map((g) => g.nocional)) / nocBalcao : 0,
    passivo: Math.max(0, ...bancos.map((g) => -g.vj)),
    dv01: Math.abs(dv01(CONTRATOS_DERIVATIVOS, data).total),
    dolar: exposicaoPorFator(pos, data).find((e) => e.fator === "USD")?.liquidaDeltaBRL ?? 0,
    curtoPrazo: t.nocionalBRL ? somar(pos.filter((x) => x.diasCorridos <= 90), (x) => x.nocionalBRL) / t.nocionalBRL : 0,
    margem: t.margemRequerida ? t.margemDepositada / t.margemRequerida : 1,
    conciliacao: itens ? 1 - f.pendencias.length / itens : 1,
  };
  cache.set(data, out);
  return out;
}

const fmt = (k: DefKpi, v: number) => (k.unidade === "pct" ? fmtPct(v, 1) : fmtCompact(v));

function avaliar(k: DefKpi, v: number): { state: ValueState; texto: string; faixa: "ok" | "atencao" | "fora" | null } {
  if (!k.meta) return { state: "neutral", texto: "Informativo", faixa: null };
  const { tipo, limite, aviso } = k.meta;
  const e = 1e-9;
  if (tipo === "max" ? v > limite + e : v < limite - e) return { state: "negative", texto: "Fora da meta", faixa: "fora" };
  if (tipo === "max" ? v > aviso + e : v < aviso - e) return { state: "critical", texto: "Em atenção", faixa: "atencao" };
  return { state: "positive", texto: "Na meta", faixa: "ok" };
}

export function KpisDerivativos() {
  const { premissas: p } = useDerivativos();
  const db = p.dataBase;
  const [modo, setModo] = useState<KpiModo>("cartoes");

  const kpis = useMemo(() => {
    const datas = lastMonthEnds(db, 12);
    const serie = datas.map((d) => ({ d, v: indicadoresNaData(d) }));
    const atual = serie[serie.length - 1].v;
    const anterior = serie[serie.length - 2].v;
    return KPIS.map((k) => {
      const valor = atual[k.id];
      const delta = valor - anterior[k.id];
      const nulo = Math.abs(delta) < (k.unidade === "pct" ? 0.0005 : 50);
      const texto = nulo ? "estável vs mês anterior" : `${delta > 0 ? "+" : "−"}${k.unidade === "pct" ? `${fmtPct(Math.abs(delta), 1).replace("%", "")} p.p.` : fmtCompact(Math.abs(delta))} vs mês anterior`;
      return {
        def: k,
        valor,
        ...avaliar(k, valor),
        meta: k.meta ? `${k.meta.tipo === "max" ? "≤" : "≥"} ${fmt(k, k.meta.limite)}` : null,
        tendencia: { texto, direcao: nulo ? ("flat" as const) : delta > 0 ? ("up" as const) : ("down" as const), favoravel: nulo || k.altaBoa === null ? null : delta > 0 === k.altaBoa },
        serie: serie.map((s) => ({ x: s.d, y: s.v[k.id] })),
      };
    });
  }, [db]);

  const itens = kpis.map((k, i) => ({
    id: k.def.id,
    secao: k.def.secao,
    curto: k.def.curto,
    nome: k.def.nome,
    state: k.state,
    statusTexto: k.texto,
    faixa: k.faixa,
    resumo: `${fmt(k.def, k.valor)}${k.meta ? ` · meta ${k.meta}` : ""}`,
    prioridade: (k.faixa === "fora" ? 0 : 100) + i,
  }));
  const c = contarPlacar(itens);
  const irPara = (id: string) => {
    setModo("cartoes");
    requestAnimationFrame(() => document.getElementById(`kpi-${id}`)?.scrollIntoView({ behavior: "smooth", block: "center" }));
  };
  const de = (id: string) => kpis.find((k) => k.def.id === id)!;

  const exportar = () =>
    exportarExcel(
      `KPIs_Derivativos_${db}.xlsx`,
      [
        {
          nome: "KPIs",
          titulo: "Painel de KPIs – Derivativos",
          subtitulo: "Consolidado",
          colunas: [{ titulo: "Indicador", largura: 34 }, { titulo: "Fórmula", largura: 60 }, { titulo: "Valor", largura: 18 }, { titulo: "Meta", largura: 16 }, { titulo: "Status", largura: 14 }, { titulo: "Tendência", largura: 34 }, { titulo: "Origem", largura: 24 }],
          linhas: kpis.map((k) => [k.def.nome, k.def.formula, fmt(k.def, k.valor), k.meta ?? "–", k.texto, k.tendencia.texto, k.def.origem]),
          notas: ["Metas internas fictícias, do ambiente de demonstração."],
        },
        {
          nome: "Série 12 meses",
          titulo: "Painel de KPIs – série de 12 meses",
          subtitulo: "Valores em R$ e frações (1 = 100%)",
          colunas: [{ titulo: "Data", tipo: "data", largura: 13 }, ...KPIS.map((k) => ({ titulo: k.nome, tipo: k.unidade === "pct" ? ("pct" as const) : ("moeda" as const), largura: 22 }))],
          linhas: kpis[0].serie.map((s, i) => [s.x, ...kpis.map((k) => k.serie[i].y)]),
        },
      ],
      db,
    );

  return (
    <ReportPage
      relatorio={rel}
      onExport={exportar}
      kpis={
        <>
          <HeaderKpi label="Valor justo líquido" value={fmtCompact(de("valorJusto").valor)} state={de("valorJusto").valor < 0 ? "negative" : "positive"} sub="Consolidado" />
          <HeaderKpi label="Nocional" value={fmtCompact(de("nocional").valor)} sub="Convertido pela PTAX" />
          <HeaderKpi label="Reserva em ORA" value={fmtCompact(de("ora").valor)} sub="Hedge de fluxo de caixa" />
          <HeaderKpi label="KPIs na meta" value={`${c.ok}/${c.comMeta}`} state={c.fora ? "negative" : c.atencao ? "critical" : "positive"} sub={`${c.atencao} em atenção · ${c.fora} fora da meta`} />
        </>
      }
    >
      <KpiPlacar
        subtitulo={`${c.comMeta} KPIs com meta · consolidado · data-base ${fmtDate(db)}`}
        secoes={SECOES}
        itens={itens}
        modo={modo}
        onModo={setModo}
        onIr={irPara}
        rodape="Metas internas fictícias, do ambiente de demonstração. Séries com os 12 últimos fins de mês."
      />
      {modo === "tabela" ? (
        <Card title={`Indicadores (${kpis.length})`} subtitle="Valor na data-base, meta, status e tendência" bodyClassName="px-0 pb-0" className="overflow-hidden">
          <DataTable
            columns={[
              { key: "n", header: "Indicador", sticky: true, minWidth: 230, value: (k) => k.def.nome, render: (k) => (<div><div className="font-semibold">{k.def.nome}</div><div className="text-xs text-label">{k.def.formula}</div></div>) },
              { key: "v", header: "Valor", align: "right", render: (k) => <span className="font-semibold">{fmt(k.def, k.valor)}</span> },
              { key: "m", header: "Meta", align: "right", render: (k) => k.meta ?? "–" },
              { key: "s", header: "Status", value: (k) => k.texto, render: (k) => <ObjectStatus state={k.state}>{k.texto}</ObjectStatus> },
              { key: "t", header: "Tendência", render: (k) => <span className="whitespace-nowrap text-[13px]">{k.tendencia.texto}</span> },
              { key: "o", header: "Origem", render: (k) => <Link to={k.def.rota} className="text-link hover:underline whitespace-nowrap">{k.def.origem}</Link> },
            ]}
            rows={kpis}
            rowKey={(k) => k.def.id}
          />
        </Card>
      ) : (
        SECOES.map((s) => {
          const doGrupo = kpis.filter((k) => k.def.secao === s.id);
          const n = contarPlacar(doGrupo);
          return (
            <KpiSecao key={s.id} id={s.id} titulo={s.titulo} contagem={{ ok: n.ok, total: n.comMeta, estado: n.fora ? "negative" : n.atencao ? "critical" : "positive" }}>
              {doGrupo.map((k) => (
                <div key={k.def.id} id={`kpi-${k.def.id}`} className="flex min-w-0 scroll-mt-24">
                  <KpiCard
                    className="w-full"
                    titulo={k.def.nome}
                    subtitulo={k.def.formula}
                    valor={fmt(k.def, k.valor)}
                    state={k.state}
                    tendencia={k.tendencia}
                    laterais={k.meta ? [{ label: "Meta", value: k.meta }] : undefined}
                    serie={k.serie}
                    referencia={k.def.meta?.limite}
                    status={{ state: k.state, texto: k.texto }}
                    rota={k.def.rota}
                    origem={k.def.origem}
                  />
                </div>
              ))}
            </KpiSecao>
          );
        })
      )}
    </ReportPage>
  );
}
