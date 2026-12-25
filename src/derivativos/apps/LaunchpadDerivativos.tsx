import clsx from "clsx";
import {
  AlertTriangle,
  ArrowLeftRight,
  ArrowRight,
  Building2,
  CalendarClock,
  CheckCircle2,
  Info,
  PieChart,
  ShieldCheck,
  Sparkles,
  Waypoints,
  XCircle,
} from "lucide-react";
import { useEffect, useMemo, useState, type ReactNode } from "react";
import { useNavigate } from "react-router";
import { Area, AreaChart, Bar, BarChart, Cell, ResponsiveContainer } from "recharts";
import { Card, SectionTitle } from "../../shared/components/fiori/Card";
import { GenericTile } from "../../shared/components/fiori/GenericTile";
import { MicroBar } from "../../shared/components/fiori/Kpi";
import { MessageStrip } from "../../shared/components/fiori/MessageStrip";
import { ObjectStatus, type ValueState } from "../../shared/components/fiori/ObjectStatus";
import { ShellBar } from "../../shared/components/shell/ShellBar";
import { useProduto } from "../../shared/context/ProdutoContext";
import cdsResumo from "../../shared/data/cdsResumo";
import { AVISO_DADOS, IMPORTACAO_SAP, ultimoDadoNaDataBase } from "../../shared/data/mercado";
import type { RelatorioBase } from "../../shared/data/relatorio";
import { addDays, fmtDate, lastMonthEnds } from "../../shared/lib/dates";
import { fmtCompact, fmtDec, fmtInt, fmtMi, fmtPct, plural } from "../../shared/lib/format";
import { DIAS_ALERTA_VENCIMENTO, useDerivativos, useFechamento, useMovimentacao, useSensibilidade, useVencimentos } from "../context/useDerivativos";
import { RELATORIOS_DERIVATIVOS, SECOES_DERIVATIVOS } from "../data/catalogo";
import { COR_TIPO, ROTULO_TIPO } from "../data/contratos";
import { posicoesDerivativos, totaisCarteira } from "../lib/precificacao";

// ---------------------------------------------------------------------------
// Helpers locais
// ---------------------------------------------------------------------------

function saudacao(d: Date) {
  const h = d.getHours();
  if (h < 12) return "Bom dia";
  if (h < 18) return "Boa tarde";
  return "Boa noite";
}

/** "2026-03-31T19:05:00" → "31/03/2026 às 19:05" */
function fmtDataHora(isoDataHora: string) {
  return `${fmtDate(isoDataHora.slice(0, 10))} às ${isoDataHora.slice(11, 16)}`;
}

/** Valor em R$ milhões com sinal explícito: "+1,2" / "−0,5" / "0,0" */
function fmtMiSinal(v: number) {
  const sinal = v >= 0.05e6 ? "+" : v <= -0.05e6 ? "\u2212" : "";
  return `${sinal}${fmtMi(Math.abs(v))}`;
}

/** Valor compacto com sinal explícito nos ganhos */
function fmtCompactSinal(v: number) {
  return `${v > 0.5 ? "+" : ""}${fmtCompact(v)}`;
}

function estadoDoValor(v: number): ValueState {
  return v > 0.5 ? "positive" : v < -0.5 ? "negative" : "neutral";
}

/** Faixas de até 360 dias (circulante) em laranja; acima de 360 dias em azul – mesmas cores do D03 */
const COR_CURTO = "#e26300";
const COR_LONGO = "#0070f2";

const COR_ESTADO: Record<ValueState, string> = {
  positive: "#256f3a",
  critical: "#b44f00",
  negative: "#aa0808",
  information: "#0070f2",
  neutral: "#1d2d3e",
};

// ---------------------------------------------------------------------------
// Launchpad
// ---------------------------------------------------------------------------

export function LaunchpadDerivativos() {
  const navigate = useNavigate();
  const produto = useProduto();
  const alertas = produto.alertas;
  const { premissas: p, mercado, contratos, posicoes, totais, porTipo, abertura } = useDerivativos("todas");
  const mov = useMovimentacao("todas");
  const venc = useVencimentos("todas");
  const risco = useSensibilidade("todas");
  const fechamento = useFechamento("todas");
  const [busca, setBusca] = useState("");
  const [agora, setAgora] = useState(new Date());

  useEffect(() => {
    const t = setInterval(() => setAgora(new Date()), 60_000);
    return () => clearInterval(t);
  }, []);

  const db = p.dataBase;

  const d = useMemo(() => {
    const empresas = new Set(posicoes.map((x) => x.c.empresa)).size;
    const aReceber = posicoes.filter((x) => x.valorJusto > 0.005).length;
    const aPagar = posicoes.filter((x) => x.valorJusto < -0.005).length;

    // Evolução do valor justo líquido (13 fins de mês)
    const evolucao = lastMonthEnds(db, 13).map((m) => ({ data: m, v: totaisCarteira(posicoesDerivativos(contratos, m)).valorJusto }));

    // Vencimentos
    const em30 = venc.proximos.filter((e) => e.diasCorridos <= DIAS_ALERTA_VENCIMENTO);
    const nocional30 = em30.reduce((s, e) => s + e.pos.nocionalBRL, 0);
    const nocional90 = venc.faixas.filter((f) => f.faixa === "ate30" || f.faixa === "31a90").reduce((s, f) => s + f.nocionalBRL, 0);
    const contratos90 = venc.faixas.filter((f) => f.faixa === "ate30" || f.faixa === "31a90").reduce((s, f) => s + f.contratos, 0);

    // Hedge accounting: parcela do nocional designada
    const designado = posicoes.filter((x) => x.c.hedgeAccounting !== null).reduce((s, x) => s + x.nocionalBRL, 0);

    // Valor justo por contraparte
    const porContraparte = new Map<string, { contraparte: string; valorJusto: number; nocional: number; contratos: number }>();
    for (const x of posicoes) {
      const g = porContraparte.get(x.c.contraparte) ?? { contraparte: x.c.contraparte, valorJusto: 0, nocional: 0, contratos: 0 };
      g.valorJusto += x.valorJusto;
      g.nocional += x.nocionalBRL;
      g.contratos += 1;
      porContraparte.set(x.c.contraparte, g);
    }
    const contrapartes = [...porContraparte.values()].sort((a, b) => b.nocional - a.nocional);

    // Composição por tipo (nocional)
    const composicao = porTipo.filter((t) => t.contratos > 0).map((t) => ({ ...t, share: totais.nocionalBRL > 0 ? t.nocionalBRL / totais.nocionalBRL : 0 }));

    // Sensibilidade ao dólar (cenários de ±25%)
    const dolar = risco.fatores.find((f) => f.fator === "USD");
    const dolarMais25 = dolar?.cenarios.find((c) => c.choque === 0.25)?.efeito ?? 0;
    const dolarMenos25 = dolar?.cenarios.find((c) => c.choque === -0.25)?.efeito ?? 0;
    const exposicaoUSD = risco.exposicao.find((e) => e.fator === "USD");

    // Fechamento (D05)
    const checagensOk = fechamento.checagens.filter((c) => c.ok).length;
    const aprovado = fechamento.checklist.find((e) => e.id === "aprovacao")?.status === "Concluído";

    const reservaORA = mov.total.oraFinal;
    const balcao = posicoes.filter((x) => x.c.nivelValorJusto === 2).length;
    const bolsa = posicoes.filter((x) => x.c.nivelValorJusto === 1).length;

    return {
      empresas,
      aReceber,
      aPagar,
      evolucao,
      em30,
      nocional30,
      nocional90,
      contratos90,
      pctDesignado: totais.nocionalBRL > 0 ? designado / totais.nocionalBRL : 0,
      contrapartes,
      composicao,
      dolarMais25,
      dolarMenos25,
      exposicaoUSD,
      checagensOk,
      aprovado,
      reservaORA,
      balcao,
      bolsa,
    };
  }, [posicoes, contratos, db, venc, risco, fechamento, mov, porTipo, totais]);

  const checagensPendentes = fechamento.checagens.length - d.checagensOk;
  const ano = db.slice(0, 4);
  const proximo = venc.proximos[0];
  const limite30 = addDays(db, DIAS_ALERTA_VENCIMENTO);
  const comChamada = totais.chamadaMargem > 0.005;

  const tiles: Record<string, Parameters<typeof GenericTile>[0]> = {
    premissas: {
      title: "Premissas",
      subtitle: "Importadas do SAP",
      value: fmtDec(mercado.spot.USD, 4),
      unit: "PTAX R$/US$",
      footer: `CDI ${fmtPct(p.cdi)} · € ${fmtDec(mercado.spot.EUR, 4)}`,
    },
    d00: {
      title: "Carteira de Derivativos",
      subtitle: "D00 · Valor justo líquido",
      value: fmtMiSinal(totais.valorJusto),
      unit: "R$\u00a0milhões",
      state: totais.valorJusto < -0.05e6 ? "negative" : "neutral",
      footer: `${plural(posicoes.length, "contrato ativo", "contratos ativos")} · nocional ${fmtCompact(totais.nocionalBRL)}`,
      wide: true,
      chart: (
        <ResponsiveContainer width="100%" height="100%">
          <AreaChart data={d.evolucao} margin={{ top: 4, right: 0, bottom: 0, left: 0 }}>
            <defs>
              <linearGradient id="spark-derivativos" x1="0" y1="0" x2="0" y2="1">
                <stop offset="0%" stopColor="#0070f2" stopOpacity={0.3} />
                <stop offset="100%" stopColor="#0070f2" stopOpacity={0} />
              </linearGradient>
            </defs>
            <Area type="monotone" dataKey="v" stroke="#0070f2" strokeWidth={2} fill="url(#spark-derivativos)" isAnimationActive={false} baseValue="dataMin" />
          </AreaChart>
        </ResponsiveContainer>
      ),
    },
    d03: {
      title: "Vencimentos e Liquidações",
      subtitle: "D03 · Nocional por faixa de prazo",
      value: fmtMi(d.nocional90),
      unit: "R$\u00a0milhões vencem em 90 dias",
      footer: proximo ? `Próximo: ${proximo.pos.c.id} em ${fmtDate(proximo.data)}` : "Sem contratos em carteira",
      wide: true,
      chart: (
        <ResponsiveContainer width="100%" height="100%">
          <BarChart data={venc.faixas} margin={{ top: 4, right: 0, bottom: 0, left: 0 }} barCategoryGap="18%">
            <Bar dataKey="nocionalBRL" isAnimationActive={false} radius={[2, 2, 0, 0]}>
              {venc.faixas.map((f) => (
                <Cell key={f.faixa} fill={f.faixa === "acima360" ? COR_LONGO : COR_CURTO} fillOpacity={f.faixa === "acima360" ? 0.55 : 1} />
              ))}
            </Bar>
          </BarChart>
        </ResponsiveContainer>
      ),
    },
    d01: {
      title: "Movimentação do Valor Justo",
      subtitle: `D01 · Desde ${fmtDate(abertura)}`,
      value: fmtMiSinal(mov.total.variacaoValorJusto),
      indicator: mov.total.variacaoValorJusto >= 0 ? "up" : "down",
      unit: "R$\u00a0milhões de variação",
      footer: `Resultado ${fmtCompact(mov.total.variacaoResultado)} · ORA ${fmtCompact(mov.total.variacaoORA)}`,
    },
    d02: {
      title: "Marcação a Mercado",
      subtitle: "D02 · Memória de cálculo",
      value: String(posicoes.length),
      unit: posicoes.length === 1 ? "contrato marcado" : "contratos marcados",
      footer: `Balcão (nível 2): ${d.balcao} · B3 (nível 1): ${d.bolsa}`,
    },
    kpis: {
      title: "Painel de KPIs",
      subtitle: "Carteira · metas e tendência",
      value: fmtDec(d.pctDesignado * 100, 0),
      unit: "% do nocional com hedge accounting",
      footer: `DV01: ${fmtCompact(risco.dv01.total)} por ponto-base`,
    },
    d04: {
      title: "Exposição e Sensibilidade",
      subtitle: "D04 · Cenário de dólar +25%",
      value: fmtMiSinal(d.dolarMais25),
      unit: "R$\u00a0milhões no valor justo",
      state: d.dolarMais25 < -0.05e6 ? "critical" : "neutral",
      footer: `Dólar −25%: ${fmtCompactSinal(d.dolarMenos25)}`,
    },
    d05: {
      title: "Fechamento e Conciliação",
      subtitle: "D05 · Integridade",
      value: `${d.checagensOk}/${fechamento.checagens.length}`,
      unit: "checagens OK",
      state: checagensPendentes ? "critical" : "positive",
      footer: checagensPendentes ? plural(checagensPendentes, "checagem pendente", "checagens pendentes") : d.aprovado ? "Aprovado" : "Pronto para aprovação",
      footerState: checagensPendentes ? "critical" : "positive",
    },
    d06: {
      title: "Nota Explicativa de Derivativos",
      subtitle: "D06 · CPC 40 / CPC 46",
      value: fmtMiSinal(totais.valorJusto),
      unit: "R$\u00a0milhões (consolidado)",
      footer: (
        <span title={`Valor justo ativo ${fmtCompact(totais.ativo)} · Valor justo passivo ${fmtCompact(totais.passivo)}`}>
          Ativo {fmtMi(totais.ativo)} · Passivo {fmtMi(totais.passivo)}
        </span>
      ),
    },
    cds: {
      title: "Catálogo de CDS Views",
      subtitle: "Base técnica SAP",
      value: String(cdsResumo.visoes),
      unit: "CDS Views catalogadas",
      footer: `${fmtInt(cdsResumo.campos)} campos mapeados`,
    },
  };

  const termo = busca.trim().toLowerCase();
  const filtra = (r: RelatorioBase) =>
    !termo || [r.titulo, r.tituloCurto, r.descricao, r.codigo, r.publico, r.aba].some((t) => t.toLowerCase().includes(termo));
  const visiveis = RELATORIOS_DERIVATIVOS.filter(filtra);
  const abrir = (r: RelatorioBase) => navigate(r.rota);

  return (
    <div className="min-h-screen flex flex-col horizon-backdrop">
      <ShellBar search={{ value: busca, onChange: setBusca }} />

      <main className="flex-1 max-w-[1440px] mx-auto w-full px-4 sm:px-6 lg:px-8 py-6 sm:py-8">
        {/* Cabeçalho da página */}
        <div className="flex flex-col lg:flex-row lg:items-end justify-between gap-5 mb-6">
          <div className="min-w-0">
            <p className="text-sm text-label first-letter:uppercase">
              {agora.toLocaleDateString("pt-BR", { weekday: "long", day: "numeric", month: "long", year: "numeric" })}
            </p>
            <h1 className="text-2xl sm:text-[1.75rem] font-bold text-text leading-tight mt-0.5">{saudacao(agora)}!</h1>
            <p className="text-base text-label mt-1">{produto.descricao}</p>
          </div>
          <div className="flex items-stretch gap-4 sm:gap-6 bg-white/70 backdrop-blur rounded-2xl shadow-fiori px-5 py-3 self-start lg:self-auto">
            <QuickStat label="Valor justo líquido" value={fmtCompact(totais.valorJusto)} />
            <div className="w-px bg-line-soft" />
            <QuickStat label="Nocional" value={fmtCompact(totais.nocionalBRL)} />
            <div className="w-px bg-line-soft hidden sm:block" />
            <QuickStat label="Data-base" value={fmtDate(db)} className="hidden sm:block" />
          </div>
        </div>

        <MessageStrip design="critical" className="mb-2">
          <strong>{AVISO_DADOS}</strong>
        </MessageStrip>
        <p className="text-xs text-label mb-7 px-1">
          Dados de mercado importados do {IMPORTACAO_SAP.sistema} em {fmtDataHora(IMPORTACAO_SAP.ultimaImportacao)} · último dado disponível{" "}
          {fmtDate(ultimoDadoNaDataBase(p.dataBase))} ·{" "}
          <button type="button" className="text-link font-semibold hover:underline" onClick={() => navigate("/premissas")}>
            ver premissas
          </button>{" "}
          · altere a data-base no topo da página para rever o fechamento de meses anteriores.
        </p>

        {/* Visão geral */}
        {!termo && (
          <section className="mb-8">
            <SectionTitle extra={<span className="text-xs text-label whitespace-nowrap">Posição em {fmtDate(db)}</span>}>Visão geral</SectionTitle>
            <div className="grid grid-cols-2 md:grid-cols-4 min-[1400px]:grid-cols-7 gap-3">
              <KpiCard
                className="col-span-2 xl:col-span-1"
                label="Valor justo líquido"
                value={fmtCompact(totais.valorJusto)}
                color={totais.valorJusto < -0.5 ? COR_ESTADO.negative : undefined}
                sub="Ativo − passivo (CPC 46)"
              />
              <KpiCard label="Valor justo ativo" value={fmtCompact(totais.ativo)} sub={`${plural(d.aReceber, "contrato", "contratos")} a receber`} />
              <KpiCard label="Valor justo passivo" value={fmtCompact(totais.passivo)} sub={`${plural(d.aPagar, "contrato", "contratos")} a pagar`} />
              <KpiCard
                label="Nocional"
                value={fmtCompact(totais.nocionalBRL)}
                sub={`${plural(posicoes.length, "contrato", "contratos")} · ${plural(d.empresas, "empresa", "empresas")}`}
              />
              <KpiCard
                label={`Resultado em ${ano}`}
                value={fmtCompact(mov.total.variacaoResultado)}
                color={COR_ESTADO[estadoDoValor(mov.total.variacaoResultado)]}
                sub={`Reserva em ORA: ${fmtCompact(d.reservaORA)}`}
                hint={`Variação do valor justo no resultado financeiro desde ${fmtDate(abertura)}; reserva de hedge de fluxo de caixa em ORA de ${fmtCompact(d.reservaORA)} (bruta de impostos)`}
              />
              <KpiCard
                label="Vencimentos em 30 dias"
                value={d.em30.length ? fmtCompact(d.nocional30) : "—"}
                sub={d.em30.length ? `${plural(d.em30.length, "contrato", "contratos")} até ${fmtDate(limite30)}` : "Nenhum vencimento previsto"}
              />
              <KpiCard
                label="Margem na B3"
                value={fmtCompact(totais.margemDepositada)}
                color={comChamada ? COR_ESTADO.negative : undefined}
                sub={comChamada ? `Chamada de ${fmtCompact(totais.chamadaMargem)}` : totais.margemRequerida > 0 ? "Exigência coberta" : "Sem futuros em carteira"}
                subState={comChamada ? "negative" : undefined}
                hint={`Margem exigida pela B3: ${fmtCompact(totais.margemRequerida)} · depositada: ${fmtCompact(totais.margemDepositada)}`}
              />
            </div>
          </section>
        )}

        {/* Aplicativos agrupados pelas seções do catálogo */}
        <div className="flex flex-wrap gap-x-10 gap-y-7 mb-8">
          {SECOES_DERIVATIVOS.map((s) => {
            const rels = visiveis.filter((r) => r.secao === s.id);
            if (!rels.length) return null;
            return (
              <section key={s.id} className="min-w-0 w-full sm:w-auto">
                <h2 className="text-base font-bold text-text mb-3 sm:whitespace-nowrap">
                  <span className="text-label font-normal mr-1">{s.numero}.</span>
                  {s.titulo}
                </h2>
                <div className="flex flex-wrap gap-3">
                  {rels.map((r) => (
                    <GenericTile key={r.id} icon={r.icone} iconColor={r.cor} onClick={() => abrir(r)} {...tiles[r.id]} />
                  ))}
                </div>
              </section>
            );
          })}
        </div>

        {visiveis.length === 0 && (
          <div className="text-center py-16 text-label">
            <p className="text-base">Nenhum relatório encontrado para “{busca}”.</p>
          </div>
        )}

        {/* Informações e alertas */}
        {!termo && (
          <section className="mt-2">
            <SectionTitle extra={<span className="text-xs text-label whitespace-nowrap">{plural(alertas.length, "alerta", "alertas")} na data-base</span>}>
              Informações e alertas
            </SectionTitle>
            <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-4 gap-4">
              {/* Próximos vencimentos e fixings */}
              <Card
                title="Próximos vencimentos e fixings"
                subtitle="Liquidação estimada pelo mercado da data-base (D03)"
                icon={<CalendarClock className="w-5 h-5 text-[#8b47d7]" />}
                actions={<VerMais onClick={() => navigate("/d03-vencimentos")} />}
              >
                {venc.proximos.length === 0 ? (
                  <Vazio texto="Nenhum contrato em carteira" />
                ) : (
                  <>
                    <ul className="divide-y divide-line-soft -mx-1">
                      {venc.proximos.slice(0, 5).map((e) => (
                        <li key={e.pos.c.id} className="flex items-center justify-between gap-3 px-1 py-2">
                          <div className="min-w-0">
                            <div className="text-sm font-semibold text-text truncate">
                              {e.pos.c.id} · {e.pos.c.contraparte}
                            </div>
                            <div className="text-xs text-label truncate" title={e.pos.c.instrumento}>
                              {fmtDate(e.data)} · {fmtCompact(Math.abs(e.valorEstimado))} {e.valorEstimado < 0 ? "a pagar" : "a receber"}
                            </div>
                          </div>
                          <ObjectStatus inverted icon={false} state={e.diasCorridos <= DIAS_ALERTA_VENCIMENTO ? "information" : "neutral"}>
                            {plural(e.diasCorridos, "dia", "dias")}
                          </ObjectStatus>
                        </li>
                      ))}
                    </ul>
                    <div className="mt-2 pt-2 border-t border-line-soft flex items-center justify-between gap-3 text-xs">
                      <span className="text-label">Vencem em 90 dias</span>
                      <span className="font-semibold text-text tabular whitespace-nowrap">
                        {fmtCompact(d.nocional90)} · {plural(d.contratos90, "contrato", "contratos")}
                      </span>
                    </div>
                  </>
                )}
              </Card>

              {/* Composição por tipo */}
              <Card
                title="Composição da carteira"
                subtitle="Nocional e valor justo por tipo de instrumento (D00)"
                icon={<PieChart className="w-5 h-5 text-brand" />}
                actions={<VerMais onClick={() => navigate("/d00-carteira")} />}
              >
                {d.composicao.length === 0 ? (
                  <Vazio texto="Nenhum contrato em carteira" />
                ) : (
                  <>
                    <ul className="space-y-2.5">
                      {d.composicao.map((t) => (
                        <li key={t.tipo}>
                          <div className="flex items-center justify-between gap-3 text-[13px] mb-1">
                            <span className="inline-flex items-center gap-2 text-text font-semibold truncate">
                              <span className="w-2.5 h-2.5 rounded-full shrink-0" style={{ backgroundColor: COR_TIPO[t.tipo] }} />
                              {ROTULO_TIPO[t.tipo]}
                            </span>
                            <span className="tabular text-label whitespace-nowrap" title={`Valor justo: ${fmtCompact(t.valorJusto)}`}>
                              {fmtCompact(t.nocionalBRL)} · {fmtPct(t.share, 1)}
                            </span>
                          </div>
                          <MicroBar value={t.share} max={1} color={COR_TIPO[t.tipo]} />
                        </li>
                      ))}
                    </ul>
                    <div className="mt-3 pt-2 border-t border-line-soft flex items-center justify-between gap-3 text-xs">
                      <span className="text-label">Nocional ({plural(posicoes.length, "contrato", "contratos")})</span>
                      <span className="font-semibold text-text tabular whitespace-nowrap">{fmtCompact(totais.nocionalBRL)}</span>
                    </div>
                  </>
                )}
              </Card>

              {/* Valor justo por contraparte */}
              <Card
                title="Valor justo por contraparte"
                subtitle="Posição líquida a receber ou a pagar (D00)"
                icon={<Building2 className="w-5 h-5 text-[#c87b00]" />}
                actions={<VerMais onClick={() => navigate("/d00-carteira")} />}
              >
                {d.contrapartes.length === 0 ? (
                  <Vazio texto="Nenhum contrato em carteira" />
                ) : (
                  <ul className="divide-y divide-line-soft -mx-1">
                    {d.contrapartes.slice(0, 6).map((g) => (
                      <li key={g.contraparte} className="flex items-center justify-between gap-3 px-1 py-2">
                        <div className="min-w-0">
                          <div className="text-sm font-semibold text-text truncate">{g.contraparte}</div>
                          <div className="text-xs text-label truncate">
                            {plural(g.contratos, "contrato", "contratos")} · nocional {fmtCompact(g.nocional)}
                          </div>
                        </div>
                        {g.contraparte === "B3" ? (
                          <ObjectStatus state="neutral" icon={false}>
                            Ajuste diário
                          </ObjectStatus>
                        ) : (
                          <ObjectStatus state={estadoDoValor(g.valorJusto)} icon={false}>
                            {fmtCompact(g.valorJusto)}
                          </ObjectStatus>
                        )}
                      </li>
                    ))}
                  </ul>
                )}
              </Card>

              {/* Resultado × ORA */}
              <Card
                title="Resultado × ORA no exercício"
                subtitle={`Movimentação do valor justo desde ${fmtDate(abertura)} (D01)`}
                icon={<Waypoints className="w-5 h-5 text-[#049f9a]" />}
                actions={<VerMais onClick={() => navigate("/d01-movimentacao")} />}
              >
                <ul className="divide-y divide-line-soft -mx-1">
                  <LinhaValor rotulo="Saldo inicial" detalhe={`Valor justo em ${fmtDate(abertura)}`} valor={mov.total.saldoInicial} neutro />
                  <LinhaValor rotulo="Variação no resultado" detalhe="Resultado financeiro de derivativos" valor={mov.total.variacaoResultado} />
                  <LinhaValor rotulo="Variação em ORA" detalhe="Parte efetiva do hedge de fluxo de caixa" valor={mov.total.variacaoORA} />
                  <LinhaValor
                    rotulo="Liquidações e prêmios"
                    detalhe="Recebimentos (−) e pagamentos (+) do período"
                    valor={mov.total.premiosPagos - mov.total.premiosRecebidos - mov.total.liquidacoesRecebidas + mov.total.liquidacoesPagas}
                    neutro
                  />
                  <LinhaValor rotulo="Saldo final" detalhe={`Valor justo em ${fmtDate(db)}`} valor={mov.total.saldoFinal} neutro forte />
                </ul>
              </Card>
            </div>

            {/* Lista de alertas */}
            <Card
              className="mt-4"
              title="Central de alertas"
              subtitle="Gerada automaticamente a partir dos relatórios para a data-base selecionada"
              icon={<Sparkles className="w-5 h-5 text-brand" />}
            >
              {alertas.length === 0 ? (
                <Vazio texto="Nenhum alerta" />
              ) : (
                <ul className="grid grid-cols-1 lg:grid-cols-2 gap-x-6 divide-y lg:divide-y-0 divide-line-soft">
                  {alertas.map((a) => {
                    const Icon = a.severidade === "negative" ? XCircle : a.severidade === "critical" ? AlertTriangle : Info;
                    return (
                      <li key={a.id} className="lg:border-b lg:border-line-soft">
                        <button
                          type="button"
                          onClick={() => navigate(a.rota)}
                          className="w-full flex items-start gap-3 py-2.5 text-left rounded-lg hover:bg-hover px-2 -mx-2"
                        >
                          <Icon
                            className={clsx(
                              "w-4 h-4 mt-0.5 shrink-0",
                              a.severidade === "negative" ? "text-negative" : a.severidade === "critical" ? "text-critical-strong" : "text-brand",
                            )}
                          />
                          <span className="min-w-0 flex-1">
                            <span className="block text-sm font-semibold text-text">{a.titulo}</span>
                            <span className="block text-xs text-label mt-0.5">{a.descricao}</span>
                          </span>
                          <ArrowRight className="w-4 h-4 text-label mt-0.5 shrink-0" />
                        </button>
                      </li>
                    );
                  })}
                </ul>
              )}
            </Card>

            {/* Sobre o produto */}
            <div className="mt-4 grid grid-cols-1 md:grid-cols-3 gap-4">
              <Destaque
                icon={<ArrowLeftRight className="w-5 h-5 text-brand" />}
                titulo="Fonte: SAP S/4HANA TRM"
                texto="Contratos, valor justo e dados de mercado lidos das CDS Views do SAP (IFINTRAN, IFINTRANSACTY, CTRSYMRKFVALQ, CMKTFXQUERY, CMKTREFINTQUERY)."
              />
              <Destaque
                icon={<CheckCircle2 className="w-5 h-5 text-positive" />}
                titulo="Conciliação automática"
                texto="A movimentação do D01 fecha com a carteira do D00, que concilia com o FI-GL, com as posições das contrapartes e com os extratos da B3 (D05)."
              />
              <Destaque
                icon={<ShieldCheck className="w-5 h-5 text-[#8b47d7]" />}
                titulo="Normas contábeis"
                texto="Valor justo com memória de cálculo (CPC 46), resultado × ORA conforme a designação do hedge (CPC 48), circulante × não circulante (CPC 26) e sensibilidade (CPC 40 (R1))."
              />
            </div>
          </section>
        )}
      </main>

      <footer className="border-t border-line-soft bg-white/80 mt-8">
        <div className="max-w-[1440px] mx-auto px-4 sm:px-6 lg:px-8 py-3 flex flex-wrap gap-2 items-center justify-between text-xs text-label">
          <span>SAP Fiori Launchpad · tema Horizon · Demo Dexterity IT Solutions</span>
          <span className="tabular">{agora.toLocaleTimeString("pt-BR", { hour: "2-digit", minute: "2-digit" })}</span>
        </div>
      </footer>
    </div>
  );
}

// ---------------------------------------------------------------------------
// Componentes locais
// ---------------------------------------------------------------------------

function QuickStat({ label, value, className }: { label: string; value: string; className?: string }) {
  return (
    <div className={className}>
      <div className="text-xs text-label whitespace-nowrap">{label}</div>
      <div className="text-lg font-bold text-text tabular whitespace-nowrap">{value}</div>
    </div>
  );
}

function KpiCard({
  label,
  value,
  sub,
  subState,
  hint,
  color = "#1d2d3e",
  className,
}: {
  label: string;
  value: string;
  sub?: string;
  subState?: ValueState;
  /** texto completo exibido como tooltip do subtítulo */
  hint?: string;
  color?: string;
  className?: string;
}) {
  return (
    <div className={clsx("bg-white rounded-[var(--radius-card)] shadow-fiori px-4 py-3 min-w-0", className)}>
      <div className="text-[13px] text-label truncate" title={label}>
        {label}
      </div>
      <div className="text-xl font-bold tabular truncate mt-0.5" style={{ color }}>
        {value}
      </div>
      {sub && (
        <div
          className={clsx("text-xs truncate mt-0.5", subState ? "font-semibold" : "text-label")}
          style={subState ? { color: COR_ESTADO[subState] } : undefined}
          title={hint ?? sub}
        >
          {sub}
        </div>
      )}
    </div>
  );
}

/** Linha "rótulo + detalhe" à esquerda e valor à direita (verde = ganho; vermelho = perda) */
function LinhaValor({ rotulo, detalhe, valor, neutro, forte }: { rotulo: string; detalhe: string; valor: number; neutro?: boolean; forte?: boolean }) {
  const estado = neutro ? "neutral" : estadoDoValor(valor);
  return (
    <li className="flex items-center justify-between gap-3 px-1 py-2">
      <div className="min-w-0">
        <div className={clsx("text-sm text-text truncate", forte ? "font-bold" : "font-semibold")}>{rotulo}</div>
        <div className="text-xs text-label truncate" title={detalhe}>
          {detalhe}
        </div>
      </div>
      <span className={clsx("text-sm tabular whitespace-nowrap", forte ? "font-bold" : "font-semibold")} style={{ color: COR_ESTADO[estado] }}>
        {fmtCompact(valor)}
      </span>
    </li>
  );
}

function VerMais({ onClick }: { onClick: () => void }) {
  return (
    <button type="button" onClick={onClick} className="p-1.5 rounded-lg text-link hover:bg-hover" aria-label="Abrir relatório" title="Abrir relatório">
      <ArrowRight className="w-4 h-4" />
    </button>
  );
}

function Vazio({ texto }: { texto: string }) {
  return (
    <div className="flex items-center gap-2 px-3 py-3 rounded-lg bg-positive-bg text-positive text-[13px] font-semibold">
      <CheckCircle2 className="w-4 h-4" /> {texto}
    </div>
  );
}

function Destaque({ icon, titulo, texto }: { icon: ReactNode; titulo: string; texto: string }) {
  return (
    <div className="bg-white/70 rounded-[var(--radius-card)] border border-line-soft px-4 py-3 flex gap-3">
      <div className="mt-0.5 shrink-0">{icon}</div>
      <div>
        <div className="text-sm font-bold text-text">{titulo}</div>
        <div className="text-[13px] text-label leading-relaxed mt-0.5">{texto}</div>
      </div>
    </div>
  );
}
