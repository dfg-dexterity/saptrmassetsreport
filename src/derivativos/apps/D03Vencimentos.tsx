import { useState } from "react";
import { Bar, BarChart, CartesianGrid, Legend, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import { Card } from "../../shared/components/fiori/Card";
import { DataTable } from "../../shared/components/fiori/DataTable";
import { FilterField, Select } from "../../shared/components/fiori/Inputs";
import { AXIS_STYLE, HeaderKpi } from "../../shared/components/fiori/Kpi";
import { ReportPage } from "../../shared/components/shell/ReportPage";
import { fmtDate } from "../../shared/lib/dates";
import { exportarExcel } from "../../shared/lib/exportar";
import { fmtBRL, fmtCompact, fmtDec, fmtInt, fmtNum, plural } from "../../shared/lib/format";
import { useDerivativos, useVencimentos, type Escopo } from "../context/useDerivativos";
import { relatorioDerivativo } from "../data/catalogo";
import { COR_TIPO, ROTULO_TIPO, descricaoPosicao } from "../data/contratos";
import { TIPOS_DERIVATIVO } from "../lib/precificacao";
import type { EventoCaixa } from "../lib/vencimentos";
import { BarraFiltros, CelulaContrato, FiltroEmpresa, TODOS, Valor, fmtPrazo, legendStyle, nomeEscopo, somar, tooltipStyle } from "./comum";

const rel = relatorioDerivativo("d03");
const EVENTOS: EventoCaixa[] = ["Prêmio pago", "Prêmio recebido", "Liquidação no vencimento", "Ajustes diários (B3)", "Depósito de margem", "Devolução de margem"];

export function D03Vencimentos() {
  const [escopo, setEscopo] = useState<Escopo>("todas");
  const [evento, setEvento] = useState<string>(TODOS);
  const { premissas: p, abertura, totais } = useDerivativos(escopo);
  const { faixas, proximos, liquidacoes } = useVencimentos(escopo);
  const lista = evento === TODOS ? liquidacoes : liquidacoes.filter((l) => l.evento === evento);
  const proximo = proximos[0];
  const em90 = faixas.filter((f) => f.faixa === "ate30" || f.faixa === "31a90");
  const tipos = TIPOS_DERIVATIVO.filter((t) => proximos.some((e) => e.pos.c.tipo === t));
  const grafico = faixas.map((f) => ({ nome: f.rotulo, ...Object.fromEntries(tipos.map((t) => [ROTULO_TIPO[t], somar(f.posicoes.filter((x) => x.c.tipo === t), (x) => x.nocionalBRL) / 1e6])) }));

  const exportar = () =>
    exportarExcel(
      `D03_Vencimentos_${p.dataBase}.xlsx`,
      [
        {
          nome: "Faixas",
          titulo: "D03 – Nocional e valor justo por faixa de vencimento",
          subtitulo: nomeEscopo(escopo),
          colunas: [{ titulo: "Faixa", largura: 20 }, { titulo: "Contratos", tipo: "inteiro", largura: 10 }, { titulo: "Nocional (R$)", tipo: "moeda" }, { titulo: "Ativo", tipo: "moeda" }, { titulo: "Passivo", tipo: "moeda" }, { titulo: "Valor justo", tipo: "moeda" }],
          linhas: faixas.map((f) => [f.rotulo, f.contratos, f.nocionalBRL, f.ativo, -f.passivo, f.valorJusto]),
          total: ["TOTAL", totais.contratos, totais.nocionalBRL, totais.ativo, -totais.passivo, totais.valorJusto],
        },
        {
          nome: "Próximos vencimentos",
          titulo: "D03 – Próximos vencimentos e fixings",
          subtitulo: nomeEscopo(escopo),
          colunas: [{ titulo: "Contrato", largura: 11 }, { titulo: "Contraparte", largura: 20 }, { titulo: "Evento", largura: 28 }, { titulo: "Data", tipo: "data", largura: 13 }, { titulo: "Dias corridos", tipo: "inteiro", largura: 13 }, { titulo: "Nocional (R$)", tipo: "moeda" }, { titulo: "Liquidação estimada", tipo: "moeda", largura: 20 }],
          linhas: proximos.map((e) => [e.pos.c.id, e.pos.c.contraparte, e.evento, e.data, e.diasCorridos, e.pos.nocionalBRL, e.valorEstimado]),
          notas: ["(i) Liquidação estimada pelo mercado da data-base: valor justo ou, nos futuros, ajuste acumulado (já recebido ou pago)."],
        },
        {
          nome: "Liquidações",
          titulo: "D03 – Liquidações financeiras do exercício",
          subtitulo: `${nomeEscopo(escopo)} · desde ${fmtDate(abertura)}`,
          colunas: [{ titulo: "Data", tipo: "data", largura: 13 }, { titulo: "Contrato", largura: 11 }, { titulo: "Evento", largura: 26 }, { titulo: "Descrição", largura: 60 }, { titulo: "PTAX do fixing", largura: 14 }, { titulo: "Valor", tipo: "moeda" }],
          linhas: lista.map((l) => [l.data, l.c.id, l.evento, l.descricao, l.ptaxFixing ? fmtDec(l.ptaxFixing, 4) : "", l.valor]),
          total: ["", "TOTAL", "", "", "", somar(lista, (l) => l.valor)],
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
          <HeaderKpi label="Próximo vencimento" value={proximo ? fmtDate(proximo.data) : "—"} sub={proximo ? `${proximo.pos.c.id} · ${fmtPrazo(proximo.diasCorridos)}` : "Sem contratos em carteira"} />
          <HeaderKpi label="Vence em até 90 dias" value={fmtCompact(somar(em90, (f) => f.nocionalBRL))} sub={`${plural(somar(em90, (f) => f.contratos), "contrato", "contratos")} · nocional`} />
          <HeaderKpi label="Valor justo em até 90 dias" value={fmtCompact(somar(em90, (f) => f.valorJusto))} state={somar(em90, (f) => f.valorJusto) < 0 ? "negative" : "neutral"} sub="Estimativa de liquidação" />
          <HeaderKpi label="Caixa no exercício" value={fmtCompact(somar(liquidacoes, (l) => l.valor))} sub={`Desde ${fmtDate(abertura)}`} />
        </>
      }
    >
      <BarraFiltros>
        <FiltroEmpresa value={escopo} onChange={setEscopo} />
        <FilterField label="Evento de liquidação">
          <Select value={evento} onChange={setEvento} options={[{ value: TODOS, label: "Todos os eventos" }, ...EVENTOS.map((e) => ({ value: e as string, label: e }))]} />
        </FilterField>
      </BarraFiltros>

      <div className="grid gap-5 xl:grid-cols-2">
        <Card title="Nocional por faixa de vencimento" subtitle="R$ milhões · dias corridos a partir da data-base">
          <div className="h-72 -ml-2">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={grafico} barSize={38} margin={{ top: 8, right: 8, left: 0, bottom: 0 }}>
                <CartesianGrid vertical={false} stroke="#e5e5e5" />
                <XAxis dataKey="nome" tick={{ ...AXIS_STYLE, fontSize: 11 }} tickLine={false} axisLine={{ stroke: "#a8b2bd" }} interval={0} tickFormatter={(v: string) => v.replace(" dias", " d").replace("Acima de", ">").replace("Até", "≤")} />
                <YAxis tick={AXIS_STYLE} tickLine={false} axisLine={false} width={44} tickFormatter={(v: number) => fmtNum(v)} />
                <Tooltip contentStyle={tooltipStyle} formatter={(v: number) => fmtBRL(v * 1e6)} cursor={{ fill: "#0070f2", fillOpacity: 0.05 }} />
                <Legend wrapperStyle={legendStyle} iconType="circle" iconSize={8} />
                {tipos.map((t) => (
                  <Bar key={t} dataKey={ROTULO_TIPO[t]} stackId="n" fill={COR_TIPO[t]} stroke="#fff" strokeWidth={1} isAnimationActive={false} />
                ))}
              </BarChart>
            </ResponsiveContainer>
          </div>
        </Card>
        <Card title="Valor justo por faixa" subtitle="Valores em R$" bodyClassName="px-0 pb-0" className="overflow-hidden">
          <DataTable
            columns={[
              { key: "f", header: "Faixa", render: (f) => <span className="whitespace-nowrap">{f.rotulo}</span> },
              { key: "n", header: "Contratos", align: "right", render: (f) => fmtInt(f.contratos), total: () => fmtInt(totais.contratos) },
              { key: "a", header: "Ativo", align: "right", render: (f) => <Valor v={f.ativo} />, total: () => fmtNum(totais.ativo) },
              { key: "p", header: "Passivo", align: "right", render: (f) => <Valor v={-f.passivo} />, total: () => <Valor v={-totais.passivo} /> },
              { key: "v", header: "Valor justo", align: "right", render: (f) => <Valor v={f.valorJusto} forte />, total: () => <Valor v={totais.valorJusto} /> },
            ]}
            rows={faixas}
            rowKey={(f) => f.faixa}
            showTotals
          />
        </Card>
      </div>

      <Card title={`Próximos vencimentos e fixings (${proximos.length})`} subtitle="Liquidação estimada pelo mercado da data-base; nos futuros, o ajuste acumulado já foi liquidado em caixa" bodyClassName="px-0 pb-0" className="overflow-hidden">
        <DataTable
          columns={[
            { key: "id", header: "Contrato", sticky: true, value: (e) => e.pos.c.id, render: (e) => <CelulaContrato c={e.pos.c} /> },
            { key: "pos", header: "Posição", minWidth: 180, value: (e) => descricaoPosicao(e.pos.c) },
            { key: "ev", header: "Evento", value: (e) => e.evento },
            { key: "data", header: "Data", align: "right", value: (e) => e.data, render: (e) => (<div><div>{fmtDate(e.data)}</div><div className="text-xs text-label">{fmtPrazo(e.diasCorridos)}</div></div>) },
            { key: "noc", header: "Nocional (R$)", align: "right", value: (e) => e.pos.nocionalBRL, render: (e) => fmtNum(e.pos.nocionalBRL) },
            { key: "liq", header: "Liquidação estimada", align: "right", value: (e) => e.valorEstimado, render: (e) => <Valor v={e.valorEstimado} forte /> },
          ]}
          rows={proximos}
          rowKey={(e) => e.pos.c.id}
          emptyText="Sem contratos em carteira"
        />
      </Card>

      <Card title={`Liquidações do exercício (${lista.length})`} subtitle={`De ${fmtDate(abertura)} a ${fmtDate(p.dataBase)} · entradas positivas e saídas negativas · R$`} bodyClassName="px-0 pb-0" className="overflow-hidden">
        <DataTable
          columns={[
            { key: "data", header: "Data", value: (l) => l.data, render: (l) => fmtDate(l.data) },
            { key: "id", header: "Contrato", value: (l) => l.c.id, render: (l) => <CelulaContrato c={l.c} /> },
            { key: "ev", header: "Evento", minWidth: 170, value: (l) => l.evento },
            { key: "desc", header: "Descrição", minWidth: 280, value: (l) => l.descricao },
            { key: "ptax", header: "PTAX do fixing", align: "right", value: (l) => l.ptaxFixing, render: (l) => (l.ptaxFixing ? fmtDec(l.ptaxFixing, 4) : "–") },
            { key: "valor", header: "Valor", align: "right", value: (l) => l.valor, render: (l) => <Valor v={l.valor} forte />, total: (ls) => <Valor v={somar(ls, (l) => l.valor)} /> },
          ]}
          rows={lista}
          rowKey={(l) => `${l.c.id}-${l.data}-${l.evento}-${l.valor}`}
          showTotals
          maxHeight={460}
          defaultSort={{ key: "data", dir: "desc" }}
          emptyText="Nenhuma liquidação no período"
        />
      </Card>
    </ReportPage>
  );
}
