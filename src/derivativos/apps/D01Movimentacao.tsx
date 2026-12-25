import { useState } from "react";
import { Bar, BarChart, CartesianGrid, Cell, LabelList, Legend, ReferenceLine, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import { Card } from "../../shared/components/fiori/Card";
import { DataTable, type Column } from "../../shared/components/fiori/DataTable";
import { FilterField, SegmentedButton } from "../../shared/components/fiori/Inputs";
import { AXIS_STYLE, HeaderKpi } from "../../shared/components/fiori/Kpi";
import { ObjectStatus } from "../../shared/components/fiori/ObjectStatus";
import { ReportPage } from "../../shared/components/shell/ReportPage";
import { fmtDate, lastMonthEnds, previousYearEnd } from "../../shared/lib/dates";
import { exportarExcel } from "../../shared/lib/exportar";
import { fmtBRL, fmtCompact, fmtNum } from "../../shared/lib/format";
import { useDerivativos, useMovimentacao, type Escopo } from "../context/useDerivativos";
import { relatorioDerivativo } from "../data/catalogo";
import { ROTULO_TIPO } from "../data/contratos";
import { diferencaRollforward, type MovDerivativo, type ValoresMovimentacao } from "../lib/movimentacao";
import { BarraFiltros, CORES_POSICAO, CelulaContrato, FiltroEmpresa, LinhaDado, Valor, legendStyle, nomeEscopo, somar, tooltipStyle } from "./comum";

const rel = relatorioDerivativo("d01");

/** Etapas da movimentação, com o sinal que cada uma tem no saldo */
const ETAPAS: { id: string; rotulo: string; curto: string; valor: (m: ValoresMovimentacao) => number; saldo?: boolean }[] = [
  { id: "ini", rotulo: "Saldo inicial", curto: "Saldo inicial", valor: (m) => m.saldoInicial, saldo: true },
  { id: "pp", rotulo: "(+) Prêmios pagos", curto: "Prêmios pagos", valor: (m) => m.premiosPagos },
  { id: "pr", rotulo: "(−) Prêmios recebidos", curto: "Prêmios recebidos", valor: (m) => -m.premiosRecebidos },
  { id: "res", rotulo: "Variação no resultado", curto: "Resultado", valor: (m) => m.variacaoResultado },
  { id: "ora", rotulo: "Variação em ORA (hedge de fluxo de caixa)", curto: "ORA", valor: (m) => m.variacaoORA },
  { id: "lr", rotulo: "(−) Liquidações e ajustes recebidos", curto: "Recebimentos", valor: (m) => -m.liquidacoesRecebidas },
  { id: "lp", rotulo: "(+) Liquidações e ajustes pagos", curto: "Pagamentos", valor: (m) => m.liquidacoesPagas },
  { id: "fim", rotulo: "Saldo final", curto: "Saldo final", valor: (m) => m.saldoFinal, saldo: true },
];

export function D01Movimentacao() {
  const [escopo, setEscopo] = useState<Escopo>("todas");
  const [periodo, setPeriodo] = useState<"exercicio" | "mes">("exercicio");
  const { premissas: p } = useDerivativos(escopo);
  const db = p.dataBase;
  const inicio = periodo === "exercicio" ? previousYearEnd(db) : lastMonthEnds(db, 2)[0];
  const mov = useMovimentacao(escopo, inicio);
  const t = mov.total;
  const dif = diferencaRollforward(t);
  const tipos = mov.porTipo.filter((x) => x.contratos > 0);

  // Cascata: cada barra vai do nível anterior ao novo (R$ mil)
  let nivel = 0;
  const cascata = ETAPAS.map((e) => {
    const v = e.valor(t) / 1000;
    const de = e.saldo ? 0 : nivel;
    nivel = e.saldo ? v : nivel + v;
    return { id: e.id, nome: e.curto, rotulo: e.rotulo, faixa: [Math.min(de, nivel), Math.max(de, nivel)], valor: v, cor: e.saldo ? "#0070f2" : v >= 0 ? CORES_POSICAO.ativo : CORES_POSICAO.passivo };
  }).filter((d) => d.id === "ini" || d.id === "fim" || Math.abs(d.valor) > 0.0005);

  const colunas: Column<MovDerivativo>[] = [
    { key: "id", header: "Contrato", sticky: true, value: (m) => m.c.id, render: (m) => <CelulaContrato c={m.c} sub={m.c.vencimento <= db ? `Liquidado em ${fmtDate(m.c.vencimento)}` : m.c.contraparte} /> },
    ...ETAPAS.map((e): Column<MovDerivativo> => ({
      key: e.id,
      header: e.curto,
      headerTitle: e.rotulo,
      align: "right",
      value: e.valor,
      render: (m) => <Valor v={e.valor(m)} forte={e.saldo} />,
      total: (xs) => <Valor v={somar(xs, e.valor)} />,
    })),
  ];

  const exportar = () =>
    exportarExcel(
      `D01_Movimentacao_${db}.xlsx`,
      [
        {
          nome: "D01 - Por contrato",
          titulo: "D01 – Movimentação do valor justo por contrato",
          subtitulo: `${nomeEscopo(escopo)} · de ${fmtDate(inicio)} a ${fmtDate(db)} · Valores em R$`,
          colunas: [{ titulo: "Contrato", largura: 11 }, { titulo: "Tipo", largura: 10 }, { titulo: "Contraparte", largura: 20 }, ...ETAPAS.map((e) => ({ titulo: e.rotulo, tipo: "moeda" as const, largura: 20 }))],
          linhas: mov.linhas.map((m) => [m.c.id, m.c.tipo, m.c.contraparte, ...ETAPAS.map((e) => e.valor(m))]),
          total: ["TOTAL", "", "", ...ETAPAS.map((e) => e.valor(t))],
          notas: ["(i) Saldo inicial + prêmios pagos − prêmios recebidos + variação do valor justo − recebimentos + pagamentos = saldo final.", "(ii) Reserva de ORA bruta de impostos diferidos."],
        },
        {
          nome: "Reserva ORA",
          titulo: "D01 – Reserva de hedge de fluxo de caixa em ORA",
          subtitulo: nomeEscopo(escopo),
          colunas: [{ titulo: "Contrato", largura: 11 }, ...["Saldo inicial", "Parte efetiva do período", "(−) Reclassificado", "Saldo final"].map((x) => ({ titulo: x, tipo: "moeda" as const, largura: 22 })), { titulo: "Destino", largura: 40 }],
          linhas: mov.linhas.filter((m) => m.c.hedgeAccounting === "fluxo-de-caixa").map((m) => [m.c.id, m.oraInicial, m.variacaoORA, -m.oraReclassificada, m.oraFinal, m.c.destinoORA ?? ""]),
          total: ["TOTAL", t.oraInicial, t.variacaoORA, -t.oraReclassificada, t.oraFinal, ""],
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
          <HeaderKpi label="Saldo inicial" value={fmtCompact(t.saldoInicial)} sub={fmtDate(inicio)} />
          <HeaderKpi label="No resultado" value={fmtCompact(t.variacaoResultado)} state={t.variacaoResultado < 0 ? "negative" : "positive"} sub="Resultado financeiro" />
          <HeaderKpi label="Em ORA" value={fmtCompact(t.variacaoORA)} state={t.variacaoORA < 0 ? "negative" : "positive"} sub="Parte efetiva do hedge" />
          <HeaderKpi label="Caixa líquido" value={fmtCompact(t.liquidacoesRecebidas - t.liquidacoesPagas + t.premiosRecebidos - t.premiosPagos)} sub="Liquidações, ajustes e prêmios" />
          <HeaderKpi label="Saldo final" value={fmtCompact(t.saldoFinal)} sub={fmtDate(db)} />
        </>
      }
    >
      <BarraFiltros>
        <FiltroEmpresa value={escopo} onChange={setEscopo} />
        <FilterField label="Período">
          <SegmentedButton
            value={periodo}
            onChange={setPeriodo}
            items={[
              { value: "exercicio", label: "Exercício" },
              { value: "mes", label: "Mês" },
            ]}
          />
        </FilterField>
      </BarraFiltros>

      <div className="grid gap-5 xl:grid-cols-[minmax(0,1.5fr)_minmax(0,1fr)]">
        <Card
          className="min-w-0"
          title="Do saldo inicial ao saldo final"
          subtitle={`R$ mil · ${fmtDate(inicio)} a ${fmtDate(db)}`}
          status={<ObjectStatus state={Math.abs(dif) < 0.01 ? "positive" : "negative"}>{Math.abs(dif) < 0.01 ? "Fecha com o D00" : "Diferença"}</ObjectStatus>}
        >
          <div className="overflow-x-auto fiori-scroll">
            <div className="h-72 min-w-[720px] -ml-2">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={cascata} barCategoryGap="22%" margin={{ top: 20, right: 8, left: 0, bottom: 0 }}>
                  <CartesianGrid vertical={false} stroke="#e5e5e5" />
                  <XAxis dataKey="nome" tick={{ ...AXIS_STYLE, fontSize: 11.5 }} tickLine={false} axisLine={false} interval={0} />
                  <YAxis tick={AXIS_STYLE} tickLine={false} axisLine={false} width={56} tickFormatter={(v: number) => fmtNum(v)} />
                  <ReferenceLine y={0} stroke="#a8b2bd" />
                  <Tooltip
                    cursor={{ fill: "#0070f2", fillOpacity: 0.05 }}
                    content={({ active, payload }) => {
                      const d = active ? (payload?.[0]?.payload as (typeof cascata)[number] | undefined) : undefined;
                      return d ? (
                        <div style={tooltipStyle} className="bg-white px-3 py-2 shadow-fiori">
                          <div className="font-bold">{d.rotulo}</div>
                          <div className="tabular">{fmtBRL(d.valor * 1000)}</div>
                        </div>
                      ) : null;
                    }}
                  />
                  <Bar dataKey="faixa" radius={3} minPointSize={2} isAnimationActive={false}>
                    {cascata.map((d) => (
                      <Cell key={d.id} fill={d.cor} />
                    ))}
                    <LabelList dataKey="valor" position="top" formatter={(v: number) => fmtNum(v)} style={{ ...AXIS_STYLE, fill: "#1d2d3e" }} />
                  </Bar>
                </BarChart>
              </ResponsiveContainer>
            </div>
          </div>
        </Card>
        <Card title="Reserva de hedge em ORA" subtitle="Hedge de fluxo de caixa · bruta de impostos diferidos · R$">
          <dl>
            <LinhaDado rotulo="Saldo inicial" valor={<Valor v={t.oraInicial} />} />
            <LinhaDado rotulo="Parte efetiva do período" valor={<Valor v={t.variacaoORA} />} />
            <LinhaDado rotulo="(−) Reclassificado no vencimento" detalhe="Para receita de exportação, custo do imobilizado ou juros da dívida" valor={<Valor v={-t.oraReclassificada} />} />
            <LinhaDado rotulo="Saldo final" valor={<Valor v={t.oraFinal} />} forte />
          </dl>
          <div className="text-[13px] font-bold mt-4 mb-1">Abertura do resultado financeiro</div>
          <dl>
            <LinhaDado rotulo="Juros líquidos dos swaps" valor={<Valor v={t.accrualSwaps} />} />
            <LinhaDado rotulo="Ajustes diários dos futuros" valor={<Valor v={t.ajusteFuturos} />} />
            <LinhaDado rotulo="Parte inefetiva do hedge" valor={<Valor v={t.inefetividade} />} />
            <LinhaDado rotulo="Marcação a mercado e demais" valor={<Valor v={t.variacaoResultado - t.accrualSwaps - t.ajusteFuturos - t.inefetividade} />} />
            <LinhaDado rotulo="Total no resultado" valor={<Valor v={t.variacaoResultado} />} forte />
          </dl>
        </Card>
      </div>

      <Card title="Movimentação por instrumento" subtitle="Valores em R$" bodyClassName="px-0 pb-0" className="overflow-hidden">
        <DataTable
          columns={[
            { key: "etapa", header: "Etapa", sticky: true, minWidth: 210, render: (e) => <span className={e.saldo ? "font-bold" : undefined}>{e.rotulo}</span> },
            ...tipos.map((x): Column<(typeof ETAPAS)[number]> => ({ key: x.tipo, header: ROTULO_TIPO[x.tipo], align: "right", render: (e) => <Valor v={e.valor(x)} forte={e.saldo} /> })),
            { key: "total", header: "Total", align: "right", render: (e) => <Valor v={e.valor(t)} forte /> },
          ]}
          rows={ETAPAS}
          rowKey={(e) => e.id}
        />
      </Card>

      {periodo === "exercicio" && mov.mensal.length > 1 && (
        <Card title="Variação do valor justo por mês" subtitle="R$ mil · resultado financeiro e ORA">
          <div className="h-64 -ml-2">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={mov.mensal.map((m) => ({ mes: `${m.mes.slice(5)}/${m.mes.slice(2, 4)}`, Resultado: m.variacaoResultado / 1000, ORA: m.variacaoORA / 1000 }))} margin={{ top: 8, right: 8, left: 0, bottom: 0 }}>
                <CartesianGrid vertical={false} stroke="#e5e5e5" />
                <XAxis dataKey="mes" tick={AXIS_STYLE} tickLine={false} axisLine={false} />
                <YAxis tick={AXIS_STYLE} tickLine={false} axisLine={false} width={56} tickFormatter={(v: number) => fmtNum(v)} />
                <ReferenceLine y={0} stroke="#a8b2bd" />
                <Tooltip contentStyle={tooltipStyle} formatter={(v: number) => fmtBRL(v * 1000)} cursor={{ fill: "#0070f2", fillOpacity: 0.05 }} />
                <Legend wrapperStyle={legendStyle} iconType="circle" iconSize={8} />
                <Bar dataKey="Resultado" fill="#0070f2" radius={[3, 3, 0, 0]} isAnimationActive={false} />
                <Bar dataKey="ORA" fill="#c87b00" radius={[3, 3, 0, 0]} isAnimationActive={false} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </Card>
      )}

      <Card title={`Movimentação por contrato (${mov.linhas.length})`} subtitle="Contratos com saldo ou movimento no período · R$" bodyClassName="px-0 pb-0" className="overflow-hidden">
        <DataTable columns={colunas} rows={mov.linhas} rowKey={(m) => m.c.id} showTotals emptyText="Sem movimento no período" />
      </Card>

      {mov.margem.linhas.length > 0 && (
        <Card title="Margem de garantia na B3" subtitle="Ativo separado do valor justo · R$" bodyClassName="px-0 pb-0" className="overflow-hidden">
          <DataTable
            columns={[
              { key: "id", header: "Contrato", render: (l) => <CelulaContrato c={l.c} sub={l.c.codigoB3} />, value: (l) => l.c.id },
              { key: "i", header: "Saldo inicial", align: "right", render: (l) => <Valor v={l.saldoInicial} />, total: () => fmtNum(mov.margem.total.saldoInicial) },
              { key: "d", header: "Depósitos", align: "right", render: (l) => <Valor v={l.depositos} />, total: () => fmtNum(mov.margem.total.depositos) },
              { key: "r", header: "Devoluções", align: "right", render: (l) => <Valor v={-l.devolucoes} />, total: () => fmtNum(-mov.margem.total.devolucoes) },
              { key: "f", header: "Saldo final", align: "right", render: (l) => <Valor v={l.saldoFinal} forte />, total: () => fmtNum(mov.margem.total.saldoFinal) },
            ]}
            rows={mov.margem.linhas}
            rowKey={(l) => l.c.id}
            showTotals
          />
        </Card>
      )}
    </ReportPage>
  );
}
