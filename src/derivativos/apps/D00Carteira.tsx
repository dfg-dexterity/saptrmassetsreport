import clsx from "clsx";
import { X } from "lucide-react";
import { useMemo, useState } from "react";
import { Link } from "react-router";
import { Bar, BarChart, CartesianGrid, Legend, ReferenceLine, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import { Card, Field } from "../../shared/components/fiori/Card";
import { DataTable, type Column } from "../../shared/components/fiori/DataTable";
import { FilterField, SearchField, Select } from "../../shared/components/fiori/Inputs";
import { AXIS_STYLE, HeaderKpi, MicroBar } from "../../shared/components/fiori/Kpi";
import { Tag } from "../../shared/components/fiori/ObjectStatus";
import { ReportPage } from "../../shared/components/shell/ReportPage";
import { fmtDate } from "../../shared/lib/dates";
import { exportarExcel } from "../../shared/lib/exportar";
import { fmtBRL, fmtCompact, fmtDec, fmtInt, fmtNum, fmtPct, plural } from "../../shared/lib/format";
import { useDerivativos, type Escopo } from "../context/useDerivativos";
import { relatorioDerivativo } from "../data/catalogo";
import { COR_TIPO, EMPRESAS_DERIVATIVOS, ROTULO_TIPO, SIMBOLO_MOEDA, descricaoPosicao, pontasDoContrato, rotuloHedge, type ContratoDerivativo, type TipoDerivativo } from "../data/contratos";
import { TIPOS_DERIVATIVO, totaisCarteira, totaisPorTipo, type PosicaoDerivativo } from "../lib/precificacao";
import { BarraFiltros, CORES_POSICAO, CelulaContrato, FiltroEmpresa, LinhaDado, TODOS, Valor, fmtPrazo, legendStyle, nomeEscopo, somar, tooltipStyle } from "./comum";

const rel = relatorioDerivativo("d00");

type Finalidade = typeof TODOS | "fluxo-de-caixa" | "valor-justo" | "economico";

/** Taxa, cotação ou strike contratado, no formato do instrumento */
export function condicaoContratada(c: ContratoDerivativo): string {
  switch (c.tipo) {
    case "NDF":
      return `R$ ${fmtDec(c.taxaTermo, 4)}`;
    case "Opção":
      return `Strike R$ ${fmtDec(c.strike, 2)}`;
    case "Futuro":
      return c.ativo === "DOL" ? `R$ ${fmtDec(c.precoEntrada, 4)}` : fmtPct(c.precoEntrada);
    case "Swap":
      return "Pontas";
  }
}

export function D00Carteira() {
  const [escopo, setEscopo] = useState<Escopo>("todas");
  const [tipo, setTipo] = useState<string>(TODOS);
  const [finalidade, setFinalidade] = useState<Finalidade>(TODOS);
  const [busca, setBusca] = useState("");
  const [selecionado, setSelecionado] = useState<string | null>(null);
  const { premissas: p, posicoes } = useDerivativos(escopo);

  const linhas = useMemo(() => {
    const t = busca.trim().toLowerCase();
    return posicoes.filter(({ c }) => {
      if (tipo !== TODOS && c.tipo !== tipo) return false;
      if (finalidade !== TODOS && (c.hedgeAccounting ?? "economico") !== finalidade) return false;
      return !t || [c.id, c.transacao, c.instrumento, c.contraparte, c.objetoProtegido.descricao].some((x) => x.toLowerCase().includes(t));
    });
  }, [posicoes, tipo, finalidade, busca]);

  const t = totaisCarteira(linhas);
  const porTipo = totaisPorTipo(linhas).filter((x) => x.contratos > 0);
  const sel = linhas.find((x) => x.c.id === selecionado) ?? null;
  const contrapartes = useMemo(() => {
    const m = new Map<string, { nome: string; contratos: number; nocional: number; vj: number }>();
    for (const x of linhas) {
      const g = m.get(x.c.contraparte) ?? { nome: x.c.contraparte, contratos: 0, nocional: 0, vj: 0 };
      g.contratos++;
      g.nocional += x.nocionalBRL;
      g.vj += x.valorJusto;
      m.set(x.c.contraparte, g);
    }
    return [...m.values()].sort((a, b) => b.nocional - a.nocional);
  }, [linhas]);

  const filtros = [tipo !== TODOS && ROTULO_TIPO[tipo as TipoDerivativo], finalidade !== TODOS && finalidade, busca.trim() && `"${busca.trim()}"`].filter(Boolean);
  const limpar = () => {
    setTipo(TODOS);
    setFinalidade(TODOS);
    setBusca("");
  };

  const colunas: Column<PosicaoDerivativo>[] = [
    { key: "id", header: "Contrato", sticky: true, value: (x) => x.c.id, render: (x) => <CelulaContrato c={x.c} /> },
    {
      key: "posicao",
      header: "Posição",
      minWidth: 220,
      value: (x) => descricaoPosicao(x.c),
      render: (x) => (
        <div>
          <div>{descricaoPosicao(x.c)}</div>
          <div className="text-xs text-label">{x.c.tipo === "Futuro" ? x.c.codigoB3 : x.c.tipo}</div>
        </div>
      ),
    },
    {
      key: "finalidade",
      header: "Finalidade",
      value: (x) => rotuloHedge(x.c.hedgeAccounting),
      render: (x) => <Tag color={x.c.hedgeAccounting ? "#0070f2" : undefined}>{x.c.hedgeAccounting === "fluxo-de-caixa" ? "Fluxo de caixa" : x.c.hedgeAccounting === "valor-justo" ? "Valor justo" : "Econômico"}</Tag>,
    },
    {
      key: "nocional",
      header: "Nocional (R$)",
      align: "right",
      value: (x) => x.nocionalBRL,
      render: (x) => (
        <div>
          <div>{fmtNum(x.nocionalBRL)}</div>
          {x.c.moedaNocional !== "BRL" && (
            <div className="text-xs text-label">
              {SIMBOLO_MOEDA[x.c.moedaNocional]} {fmtNum(x.c.nocional)}
            </div>
          )}
        </div>
      ),
      total: (xs) => fmtNum(somar(xs, (x) => x.nocionalBRL)),
    },
    { key: "condicao", header: "Contratado", align: "right", value: (x) => condicaoContratada(x.c), sortable: false },
    { key: "ativo", header: "Ativo", align: "right", value: (x) => x.ativo, render: (x) => <Valor v={x.ativo} />, total: (xs) => fmtNum(somar(xs, (x) => x.ativo)) },
    { key: "passivo", header: "Passivo", align: "right", value: (x) => x.passivo, render: (x) => <Valor v={-x.passivo} />, total: (xs) => fmtNum(-somar(xs, (x) => x.passivo)) },
    {
      key: "prazo",
      header: "Classificação",
      value: (x) => (x.circulante ? "Circulante" : "Não circulante"),
      render: (x) => <span className="whitespace-nowrap">{x.circulante ? "Circulante" : "Não circulante"}</span>,
    },
    {
      key: "vencimento",
      header: "Vencimento",
      align: "right",
      value: (x) => x.c.vencimento,
      render: (x) => (
        <div>
          <div>{fmtDate(x.c.vencimento)}</div>
          <div className={clsx("text-xs", x.diasCorridos <= 30 ? "text-critical font-semibold" : "text-label")}>{fmtPrazo(x.diasCorridos)}</div>
        </div>
      ),
    },
  ];

  const exportar = () =>
    exportarExcel(
      `D00_Carteira_Derivativos_${p.dataBase}.xlsx`,
      [
        {
          nome: "D00 - Carteira",
          titulo: "D00 – Carteira de derivativos",
          subtitulo: `${nomeEscopo(escopo)}${filtros.length ? ` · ${filtros.join(" · ")}` : ""} · Valores em R$`,
          colunas: [
            { titulo: "Contrato", largura: 11 },
            { titulo: "Transação SAP", largura: 13 },
            { titulo: "Empresa", largura: 10 },
            { titulo: "Tipo", largura: 10 },
            { titulo: "Instrumento", largura: 52 },
            { titulo: "Contraparte", largura: 20 },
            { titulo: "Ponta ativa", largura: 30 },
            { titulo: "Ponta passiva", largura: 30 },
            { titulo: "Contratado", largura: 18 },
            { titulo: "Finalidade", largura: 30 },
            { titulo: "Objeto protegido", largura: 60 },
            { titulo: "Contratação", tipo: "data", largura: 13 },
            { titulo: "Vencimento", tipo: "data", largura: 13 },
            { titulo: "Moeda", largura: 8 },
            { titulo: "Nocional (moeda)", tipo: "moeda" },
            { titulo: "Nocional (R$)", tipo: "moeda" },
            { titulo: "Ativo circulante", tipo: "moeda" },
            { titulo: "Ativo não circulante", tipo: "moeda" },
            { titulo: "Passivo circulante", tipo: "moeda" },
            { titulo: "Passivo não circulante", tipo: "moeda" },
            { titulo: "Valor justo líquido", tipo: "moeda" },
            { titulo: "Ajuste acumulado (futuros)", tipo: "moeda" },
            { titulo: "Margem depositada (B3)", tipo: "moeda" },
            { titulo: "Nível de valor justo", tipo: "inteiro", largura: 10 },
          ],
          linhas: linhas.map((x) => {
            const pontas = pontasDoContrato(x.c);
            return [
              x.c.id, x.c.transacao, x.c.empresa, x.c.tipo, x.c.instrumento, x.c.contraparte, pontas.ativa, pontas.passiva, condicaoContratada(x.c), rotuloHedge(x.c.hedgeAccounting),
              x.c.objetoProtegido.descricao, x.c.dataContratacao, x.c.vencimento, x.c.moedaNocional, x.c.nocional, x.nocionalBRL, x.ativoCirculante, x.ativoNaoCirculante,
              -x.passivoCirculante, -x.passivoNaoCirculante, x.valorJusto, x.futuro?.ajusteAcumulado ?? null, x.futuro?.margemDepositada ?? null, x.c.nivelValorJusto,
            ];
          }),
          total: ["TOTAL", plural(linhas.length, "contrato", "contratos"), "", "", "", "", "", "", "", "", "", "", "", "", "", t.nocionalBRL, t.ativoCirculante, t.ativoNaoCirculante, -t.passivoCirculante, -t.passivoNaoCirculante, t.valorJusto, t.ajusteAcumulado, t.margemDepositada, ""],
          notas: [
            "(i) Valor justo positivo = ativo (a receber); negativo = passivo (a pagar). Memória de cálculo por contrato no D02.",
            "(ii) Circulante = vencimento em até 12 meses da data-base (CPC 26).",
            "(iii) Futuros da B3: valor justo zero após o ajuste diário; o ajuste acumulado e a margem de garantia são informados em separado.",
          ],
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
          <HeaderKpi label="Valor justo líquido" value={fmtCompact(t.valorJusto)} state={t.valorJusto < 0 ? "negative" : "positive"} sub={t.valorJusto < 0 ? "Posição líquida passiva" : "Posição líquida ativa"} />
          <HeaderKpi label="Ativo" value={fmtCompact(t.ativo)} sub={`Circulante ${fmtCompact(t.ativoCirculante)}`} />
          <HeaderKpi label="Passivo" value={fmtCompact(t.passivo)} sub={`Circulante ${fmtCompact(t.passivoCirculante)}`} />
          <HeaderKpi label="Nocional" value={fmtCompact(t.nocionalBRL)} sub="Convertido pela PTAX" />
          <HeaderKpi label="Contratos" value={fmtInt(linhas.length)} sub={plural(contrapartes.length, "contraparte", "contrapartes")} />
        </>
      }
    >
      <BarraFiltros resumo={filtros.length ? `${plural(filtros.length, "filtro ativo", "filtros ativos")} · ${linhas.length} de ${plural(posicoes.length, "contrato", "contratos")}` : undefined} onLimpar={limpar}>
        <FiltroEmpresa value={escopo} onChange={setEscopo} />
        <FilterField label="Instrumento">
          <Select value={tipo} onChange={setTipo} options={[{ value: TODOS, label: "Todos os instrumentos" }, ...TIPOS_DERIVATIVO.map((x) => ({ value: x as string, label: ROTULO_TIPO[x] }))]} />
        </FilterField>
        <FilterField label="Finalidade">
          <Select
            value={finalidade}
            onChange={setFinalidade}
            options={[
              { value: TODOS, label: "Todas as finalidades" },
              { value: "fluxo-de-caixa", label: "Hedge de fluxo de caixa" },
              { value: "valor-justo", label: "Hedge de valor justo" },
              { value: "economico", label: "Hedge econômico" },
            ]}
          />
        </FilterField>
        <FilterField label="Pesquisa">
          <SearchField value={busca} onChange={setBusca} placeholder="Contrato, contraparte, objeto" />
        </FilterField>
      </BarraFiltros>

      <div className={clsx("grid gap-5", sel ? "xl:grid-cols-[minmax(0,1fr)_380px]" : "grid-cols-1")}>
        <Card
          title={`Contratos (${linhas.length})`}
          subtitle="Valores em R$ · clique em um contrato para ver as pontas, o objeto protegido e a classificação"
          bodyClassName="px-0 pb-0"
          className="min-w-0 overflow-hidden self-start"
        >
          <DataTable
            columns={colunas}
            rows={linhas}
            rowKey={(x) => x.c.id}
            onRowClick={(x) => setSelecionado(x.c.id === selecionado ? null : x.c.id)}
            selectedKey={selecionado}
            showTotals
            defaultSort={{ key: "vencimento", dir: "asc" }}
            emptyText="Nenhum contrato em carteira atende aos filtros"
          />
        </Card>
        {sel && <Detalhe x={sel} onFechar={() => setSelecionado(null)} />}
      </div>

      <div className="grid gap-5 lg:grid-cols-2">
        <Card title="Valor justo por instrumento" subtitle="R$ mil · ativo e passivo na data-base; futuros ficam zerados pelo ajuste diário">
          <div className="h-64 -ml-2">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={porTipo.map((x) => ({ nome: ROTULO_TIPO[x.tipo], Ativo: x.ativo / 1000, Passivo: -x.passivo / 1000 }))} stackOffset="sign" barSize={36} margin={{ top: 8, right: 8, left: 0, bottom: 0 }}>
                <CartesianGrid vertical={false} stroke="#e5e5e5" />
                <XAxis dataKey="nome" tick={AXIS_STYLE} tickLine={false} axisLine={false} />
                <YAxis tick={AXIS_STYLE} tickLine={false} axisLine={false} width={56} tickFormatter={(v: number) => fmtNum(v)} />
                <ReferenceLine y={0} stroke="#a8b2bd" />
                <Tooltip contentStyle={tooltipStyle} formatter={(v: number) => fmtBRL(v * 1000)} cursor={{ fill: "#0070f2", fillOpacity: 0.05 }} />
                <Legend wrapperStyle={legendStyle} iconType="circle" iconSize={8} />
                <Bar dataKey="Ativo" stackId="a" fill={CORES_POSICAO.ativo} radius={[3, 3, 0, 0]} isAnimationActive={false} />
                <Bar dataKey="Passivo" stackId="a" fill={CORES_POSICAO.passivo} radius={[3, 3, 0, 0]} isAnimationActive={false} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </Card>
        <Card title="Exposição por contraparte" subtitle="Participação no nocional e valor justo líquido">
          <ul className="space-y-3">
            {contrapartes.map((g) => (
              <li key={g.nome}>
                <div className="flex items-baseline justify-between gap-3 text-sm">
                  <span className="font-semibold min-w-0 truncate">
                    {g.nome} <span className="font-normal text-label text-xs">{plural(g.contratos, "contrato", "contratos")}</span>
                  </span>
                  <span className="tabular whitespace-nowrap">
                    {fmtCompact(g.nocional)} <span className="text-label text-xs">{fmtPct(t.nocionalBRL ? g.nocional / t.nocionalBRL : 0, 1)}</span>
                  </span>
                </div>
                <MicroBar value={g.nocional} max={contrapartes[0].nocional || 1} className="mt-1" />
                <div className="text-xs text-label mt-1">
                  Valor justo líquido: <span className={clsx("tabular", g.vj < 0 && "text-negative")}>{fmtCompact(g.vj)}</span>
                </div>
              </li>
            ))}
          </ul>
        </Card>
      </div>
    </ReportPage>
  );
}

function Detalhe({ x, onFechar }: { x: PosicaoDerivativo; onFechar: () => void }) {
  const { c } = x;
  const pontas = pontasDoContrato(c);
  return (
    <Card
      title={c.id}
      subtitle={c.instrumento}
      icon={<span className="block w-2.5 h-2.5 rounded-full mt-1.5" style={{ backgroundColor: COR_TIPO[c.tipo] }} />}
      className="self-start"
      actions={
        <button type="button" onClick={onFechar} aria-label="Fechar detalhe" className="p-1.5 rounded-lg text-label hover:bg-hover">
          <X className="w-4 h-4" />
        </button>
      }
    >
      <div className="grid grid-cols-2 gap-3">
        <Field label="Recebe (ponta ativa)">{pontas.ativa}</Field>
        <Field label="Paga (ponta passiva)">{pontas.passiva}</Field>
        <Field label="Contraparte">{c.contraparte}</Field>
        <Field label="Contratado">{condicaoContratada(c)}</Field>
        <Field label="Contratação">{fmtDate(c.dataContratacao)}</Field>
        <Field label="Vencimento">{fmtDate(c.vencimento)}</Field>
        <Field label="Empresa">
          {c.empresa} – {EMPRESAS_DERIVATIVOS[c.empresa]}
        </Field>
        <Field label="Transação SAP">{c.transacao}</Field>
      </div>
      <Field label="Objeto protegido" className="mt-3">
        {c.objetoProtegido.descricao}
      </Field>
      <Field label="Finalidade" className="mt-3">
        {rotuloHedge(c.hedgeAccounting)}
        {c.hedgeAccounting === "fluxo-de-caixa" && " – variação em ORA até o objeto afetar o resultado"}
      </Field>
      <dl className="mt-3 border-t border-line-soft pt-1">
        {c.tipo === "Futuro" && x.futuro ? (
          <>
            <LinhaDado rotulo="Ajustes diários acumulados" valor={<Valor v={x.futuro.ajusteAcumulado} />} />
            <LinhaDado rotulo="Margem depositada na B3" valor={fmtNum(x.futuro.margemDepositada)} />
            {x.futuro.chamadaMargem > 0 && <LinhaDado rotulo="Chamada de margem pendente" valor={<Valor v={-x.futuro.chamadaMargem} />} />}
          </>
        ) : (
          <>
            <LinhaDado rotulo="VP da ponta ativa" valor={fmtNum(x.vpAtiva, { dash: true })} />
            <LinhaDado rotulo="(−) VP da ponta passiva" valor={fmtNum(-x.vpPassiva, { dash: true })} />
          </>
        )}
        <LinhaDado rotulo="Valor justo" detalhe={`Nível ${c.nivelValorJusto} · ${x.circulante ? "circulante" : "não circulante"}`} valor={<Valor v={x.valorJusto} />} forte />
      </dl>
      <Link to={`/d02-marcacao-a-mercado?contrato=${c.id}`} className="inline-block mt-3 text-sm text-link font-semibold hover:underline no-print">
        Ver memória de cálculo (D02)
      </Link>
    </Card>
  );
}
