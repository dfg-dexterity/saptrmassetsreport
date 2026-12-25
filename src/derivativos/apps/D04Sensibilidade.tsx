import clsx from "clsx";
import { useState } from "react";
import { Bar, BarChart, CartesianGrid, Cell, LabelList, ReferenceLine, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import { Card } from "../../shared/components/fiori/Card";
import { DataTable, type Column } from "../../shared/components/fiori/DataTable";
import { FilterField, SegmentedButton } from "../../shared/components/fiori/Inputs";
import { AXIS_STYLE, HeaderKpi } from "../../shared/components/fiori/Kpi";
import { MessageStrip } from "../../shared/components/fiori/MessageStrip";
import { ReportPage } from "../../shared/components/shell/ReportPage";
import { exportarExcel } from "../../shared/lib/exportar";
import { fmtBRL, fmtCompact, fmtDec, fmtInt, fmtNum, fmtPct } from "../../shared/lib/format";
import { useDerivativos, useSensibilidade, type Escopo } from "../context/useDerivativos";
import { relatorioDerivativo } from "../data/catalogo";
import { SIMBOLO_MOEDA, descricaoPosicao, type FatorRisco } from "../data/contratos";
import { CHOQUES, FATORES_RISCO, type SensibilidadeContrato } from "../lib/sensibilidade";
import { FAIXAS_VENCIMENTO } from "../lib/vencimentos";
import { BarraFiltros, CORES_POSICAO, CelulaContrato, FiltroEmpresa, Valor, nomeEscopo, somar, tooltipStyle } from "./comum";

const rel = relatorioDerivativo("d04");
const rotuloChoque = (c: number) => `${c > 0 ? "+" : "−"}${Math.abs(c * 100)}%`;
export const fmtNivel = (v: number, unidade: "R$" | "% a.a.") => (unidade === "R$" ? `R$ ${fmtDec(v, 4)}` : `${fmtPct(v)} a.a.`);

export function D04Sensibilidade() {
  const [escopo, setEscopo] = useState<Escopo>("todas");
  const [fator, setFator] = useState<FatorRisco>("USD");
  const { premissas: p } = useDerivativos(escopo);
  const { fatores, exposicao, dv01 } = useSensibilidade(escopo);
  const f = fatores.find((x) => x.fator === fator)!;
  const usd = exposicao.find((x) => x.fator === "USD")!;
  const pior = fatores.flatMap((x) => x.cenarios.filter((c) => Math.abs(c.choque) === 0.25).map((c) => ({ x, c }))).sort((a, b) => a.c.efeito - b.c.efeito)[0];

  const colunasContrato: Column<SensibilidadeContrato>[] = [
    { key: "id", header: "Contrato", sticky: true, value: (l) => l.pos.c.id, render: (l) => <CelulaContrato c={l.pos.c} sub={descricaoPosicao(l.pos.c)} /> },
    { key: "base", header: "Cenário-base", align: "right", value: (l) => l.base, render: (l) => <Valor v={l.base} />, total: (ls) => <Valor v={somar(ls, (l) => l.base)} /> },
    ...CHOQUES.map((c, i): Column<SensibilidadeContrato> => ({
      key: `c${i}`,
      header: rotuloChoque(c),
      align: "right",
      value: (l) => l.cenarios[i].efeito,
      render: (l) => <Valor v={l.cenarios[i].efeito} />,
      total: (ls) => <Valor v={somar(ls, (l) => l.cenarios[i].efeito)} />,
    })),
  ];

  const exportar = () =>
    exportarExcel(
      `D04_Sensibilidade_${p.dataBase}.xlsx`,
      [
        {
          nome: "Sensibilidade",
          titulo: "D04 – Análise de sensibilidade (CPC 40 (R1), item 40)",
          subtitulo: `${nomeEscopo(escopo)} · efeito em R$`,
          colunas: [{ titulo: "Fator de risco", largura: 20 }, { titulo: "Variável", largura: 38 }, { titulo: "Nível na data-base", largura: 20 }, { titulo: "Cenário-base", tipo: "moeda" }, ...CHOQUES.map((c) => ({ titulo: rotuloChoque(c), tipo: "moeda" as const }))],
          linhas: fatores.map((x) => [x.rotulo, x.variavel, fmtNivel(x.nivelBase, x.unidade), x.base, ...x.cenarios.map((c) => c.efeito)]),
          notas: ["(i) Efeito = valor no cenário − valor no cenário-base, por fator, mantidos os demais constantes. Não somar os fatores.", "(ii) Efeito do derivativo isolado: a variação oposta do objeto protegido não está incluída."],
        },
        {
          nome: "Por contrato",
          titulo: "D04 – Sensibilidade por contrato e fator de risco",
          subtitulo: nomeEscopo(escopo),
          colunas: [{ titulo: "Fator", largura: 18 }, { titulo: "Contrato", largura: 11 }, { titulo: "Cenário-base", tipo: "moeda" }, ...CHOQUES.map((c) => ({ titulo: rotuloChoque(c), tipo: "moeda" as const }))],
          linhas: fatores.flatMap((x) => x.linhas.map((l) => [x.rotulo, l.pos.c.id, l.base, ...l.cenarios.map((c) => c.efeito)])),
        },
        {
          nome: "Exposição",
          titulo: "D04 – Exposição por fator de risco e faixa de vencimento",
          subtitulo: `${nomeEscopo(escopo)} · nocional em R$`,
          colunas: [{ titulo: "Fator", largura: 18 }, { titulo: "Comprada / ativa", tipo: "moeda" }, { titulo: "Vendida / passiva", tipo: "moeda" }, { titulo: "Líquida", tipo: "moeda" }, { titulo: "Líquida (delta)", tipo: "moeda" }, ...FAIXAS_VENCIMENTO.map((x) => ({ titulo: x.rotulo, tipo: "moeda" as const }))],
          linhas: exposicao.map((e) => [e.rotulo, e.compradaBRL, e.vendidaBRL, e.liquidaBRL, e.liquidaDeltaBRL, ...e.porFaixa.map((x) => x.liquidaBRL)]),
        },
      ],
      p.dataBase,
    );

  return (
    <ReportPage
      relatorio={rel}
      onExport={exportar}
      kpis={
        <>
          <HeaderKpi label="Exposição líquida em dólar" value={`${usd.liquida < 0 ? "−" : ""}US$ ${fmtDec(Math.abs(usd.liquida) / 1e6, 1)}`} unit="mi" sub={`${fmtCompact(usd.liquidaBRL)} · ${usd.liquida < 0 ? "vendida" : "comprada"}`} />
          <HeaderKpi label="Ponderada pelo delta" value={`${usd.liquidaDelta < 0 ? "−" : ""}US$ ${fmtDec(Math.abs(usd.liquidaDelta) / 1e6, 1)}`} unit="mi" sub="Opções pelo delta" />
          <HeaderKpi label="DV01" value={fmtBRL(dv01.total)} sub="Efeito de +1 ponto-base na pré" />
          {pior && <HeaderKpi label="Maior perda em ±25%" value={fmtCompact(pior.c.efeito)} state={pior.c.efeito < 0 ? "negative" : "neutral"} sub={`${pior.x.rotulo} ${rotuloChoque(pior.c.choque)}`} />}
        </>
      }
    >
      <BarraFiltros>
        <FiltroEmpresa value={escopo} onChange={setEscopo} />
        <FilterField label="Fator de risco" className="sm:col-span-2 lg:col-span-3">
          <SegmentedButton value={fator} onChange={setFator} items={FATORES_RISCO.map((x) => ({ value: x.id, label: x.id === "Juros" ? "Juros" : x.rotulo }))} />
        </FilterField>
      </BarraFiltros>

      <Card title="Análise de sensibilidade por fator de risco" subtitle="Efeito no valor da carteira em cada cenário, mantidos os demais fatores constantes · R$" bodyClassName="px-0 pb-0" className="overflow-hidden">
        <DataTable
          columns={[
            { key: "f", header: "Fator de risco", sticky: true, minWidth: 180, render: (x) => (<div><div className="font-semibold">{x.rotulo}</div><div className="text-xs text-label">{x.variavel}</div></div>) },
            { key: "n", header: "Nível na data-base", align: "right", render: (x) => fmtNivel(x.nivelBase, x.unidade) },
            { key: "c", header: "Contratos", align: "right", render: (x) => fmtInt(x.contratos) },
            ...CHOQUES.map((c, i): Column<(typeof fatores)[number]> => ({ key: `c${i}`, header: rotuloChoque(c), align: "right", render: (x) => (<div><Valor v={x.cenarios[i].efeito} forte={x.fator === fator} /><div className="text-xs text-label">{fmtNivel(x.cenarios[i].nivel, x.unidade)}</div></div>) })),
          ]}
          rows={fatores}
          rowKey={(x) => x.fator}
          onRowClick={(x) => setFator(x.fator)}
          selectedKey={fator}
        />
      </Card>

      <div className="grid gap-5 lg:grid-cols-2">
        <Card title={`Efeito dos cenários – ${f.rotulo}`} subtitle={`R$ mil · nível na data-base: ${fmtNivel(f.nivelBase, f.unidade)}`}>
          <div className="h-64 -ml-2">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={f.cenarios.map((c) => ({ nome: rotuloChoque(c.choque), efeito: c.efeito / 1000 }))} barSize={44} margin={{ top: 22, right: 8, left: 0, bottom: 8 }}>
                <CartesianGrid vertical={false} stroke="#e5e5e5" />
                <XAxis dataKey="nome" tick={AXIS_STYLE} tickLine={false} axisLine={false} />
                <YAxis tick={AXIS_STYLE} tickLine={false} axisLine={false} width={60} tickFormatter={(v: number) => fmtNum(v)} />
                <ReferenceLine y={0} stroke="#a8b2bd" />
                <Tooltip contentStyle={tooltipStyle} formatter={(v: number) => [fmtBRL(v * 1000), "Efeito"]} cursor={{ fill: "#0070f2", fillOpacity: 0.05 }} />
                <Bar dataKey="efeito" radius={3} isAnimationActive={false}>
                  {f.cenarios.map((c) => (
                    <Cell key={c.choque} fill={c.efeito >= 0 ? CORES_POSICAO.ativo : CORES_POSICAO.passivo} />
                  ))}
                  <LabelList dataKey="efeito" position="top" formatter={(v: number) => fmtNum(v)} style={{ ...AXIS_STYLE, fill: "#1d2d3e" }} />
                </Bar>
              </BarChart>
            </ResponsiveContainer>
          </div>
        </Card>
        <Card title="Exposição por faixa de vencimento" subtitle="Nocional líquido em R$ mil · positivo = comprado ou ativo" bodyClassName="px-0 pb-0" className="overflow-hidden">
          <DataTable
            columns={[
              { key: "faixa", header: "Faixa", sticky: true, render: (x) => <span className="whitespace-nowrap">{x.rotulo}</span> },
              ...exposicao.map((e): Column<(typeof FAIXAS_VENCIMENTO)[number]> => ({
                key: e.fator,
                header: e.fator === "Juros" ? "Pré" : e.rotulo,
                align: "right",
                render: (x) => <Valor v={(e.porFaixa.find((y) => y.faixa === x.id)?.liquidaBRL ?? 0) / 1000} />,
                total: () => <Valor v={e.liquidaBRL / 1000} />,
              })),
            ]}
            rows={FAIXAS_VENCIMENTO}
            rowKey={(x) => x.id}
            showTotals
          />
          <ul className="px-4 py-3 text-xs text-label space-y-0.5">
            {exposicao.filter((e) => e.moeda !== "BRL" && e.contratos > 0).map((e) => (
              <li key={e.fator}>
                {e.rotulo}: compra de {SIMBOLO_MOEDA[e.moeda]} {fmtNum(e.comprada)} e venda de {SIMBOLO_MOEDA[e.moeda]} {fmtNum(Math.abs(e.vendida))}
              </li>
            ))}
          </ul>
        </Card>
      </div>

      <Card title={`Efeito por contrato – ${f.rotulo} (${f.linhas.length})`} subtitle="Valor no cenário-base e efeito de cada choque · R$" bodyClassName="px-0 pb-0" className={clsx("overflow-hidden")}>
        <DataTable columns={colunasContrato} rows={f.linhas} rowKey={(l) => l.pos.c.id} showTotals emptyText="Nenhum contrato sensível a este fator" />
      </Card>

      <MessageStrip>
        O efeito é o do derivativo isolado: a variação oposta do objeto protegido (dívida, aplicação ou exportação) não entra na conta. No choque de juros a inflação implícita fica constante; no de IPCA, a curva pré. Nos futuros, o efeito é o
        ajuste diário adicional.
      </MessageStrip>
    </ReportPage>
  );
}
