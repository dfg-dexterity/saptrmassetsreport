import { useMemo, useState } from "react";
import { useSearchParams } from "react-router";
import { Card, Field } from "../../shared/components/fiori/Card";
import { DataTable, type Column } from "../../shared/components/fiori/DataTable";
import { FilterField, Select } from "../../shared/components/fiori/Inputs";
import { HeaderKpi } from "../../shared/components/fiori/Kpi";
import { MessageStrip } from "../../shared/components/fiori/MessageStrip";
import { ReportPage } from "../../shared/components/shell/ReportPage";
import { fmtDate } from "../../shared/lib/dates";
import { exportarExcel } from "../../shared/lib/exportar";
import { fmtCompact, fmtDec, fmtInt, fmtNum, fmtPct } from "../../shared/lib/format";
import { useDerivativos, type Escopo } from "../context/useDerivativos";
import { relatorioDerivativo } from "../data/catalogo";
import { SIMBOLO_MOEDA, descricaoPosicao } from "../data/contratos";
import { valorEconomico, type MemoriaPonta, type PosicaoDerivativo } from "../lib/precificacao";
import { BarraFiltros, CelulaContrato, FiltroEmpresa, Valor, nomeEscopo, somar } from "./comum";

const rel = relatorioDerivativo("d02");

type Formato = "reais" | "cotacao" | "taxa" | "fator" | "dias" | "moeda" | "numero";
interface Passo {
  rotulo: string;
  formula?: string;
  valor: number;
  formato: Formato;
  forte?: boolean;
}
interface Bloco {
  titulo: string;
  passos: Passo[];
}

function formatar(p: Passo): string {
  switch (p.formato) {
    case "reais":
      return fmtDec(p.valor, 2);
    case "cotacao":
      return `R$ ${fmtDec(p.valor, 4)}`;
    case "taxa":
      return fmtPct(p.valor);
    case "fator":
      return fmtDec(p.valor, 6);
    case "numero":
      return fmtDec(p.valor, 4);
    default:
      return fmtNum(p.valor);
  }
}

const passo = (rotulo: string, valor: number, formato: Formato, formula?: string, forte?: boolean): Passo => ({ rotulo, valor, formato, formula, forte });

function blocoPonta(titulo: string, m: MemoriaPonta): Bloco {
  const passos: Passo[] = [passo("Nocional", m.nocional, "reais", m.descricao)];
  if (m.nocionalMoeda !== null) passos.push(passo("Nocional em moeda", m.nocionalMoeda, "moeda", "Nocional ÷ PTAX inicial"));
  if (m.spot !== null) passos.push(passo("Câmbio à vista", m.spot, "cotacao", "PTAX de venda"));
  if (m.indexador !== "Pré") passos.push(passo(m.indexador === "Cambial" ? "Variação cambial" : `${m.indexador} acumulado`, m.fatorIndice, "fator", "Da contratação à data-base"));
  if (m.indexador !== "CDI") passos.push(passo("Juros apropriados", m.fatorJuros, "fator", m.indexador === "Cambial" ? "1 + cupom × dc ÷ 360" : "(1 + taxa)^(du ÷ 252)"));
  passos.push(passo("Valor na curva", m.valorCurva, "reais", "Nocional × índice × juros"));
  if (m.taxaProjecao !== null) passos.push(passo("Taxa de projeção", m.taxaProjecao, "taxa", "Curva pré no prazo"));
  passos.push(passo("Fator de projeção", m.fatorProjecao, "fator", "Da data-base ao vencimento"));
  passos.push(passo("Valor futuro", m.valorFuturo, "reais"));
  passos.push(passo("Taxa de desconto", m.taxaDesconto, "taxa", m.indexador === "Cambial" ? "Cupom cambial" : m.indexador === "IPCA" ? "Juro real (cupom de IPCA)" : "Curva pré"));
  passos.push(passo("Fator de desconto", m.fatorDesconto, "fator"));
  passos.push(passo("Valor presente", m.valorPresente, "reais", "Valor futuro × fator de desconto", true));
  return { titulo, passos };
}

/** Memória de cálculo em blocos, na ordem em que o valor justo é apurado */
export function memoriaEmBlocos(x: PosicaoDerivativo): Bloco[] {
  const m = x.memoria;
  const prazo = [passo("Dias úteis até o vencimento", m.diasUteis, "dias", "Calendário ANBIMA"), passo("Dias corridos até o vencimento", m.diasCorridos, "dias")];
  switch (m.tipo) {
    case "NDF":
      return [
        {
          titulo: "Câmbio a termo de mercado",
          passos: [
            ...prazo,
            passo("Câmbio à vista (S)", m.spot, "cotacao", "PTAX de venda"),
            passo("Taxa pré", m.taxaPre, "taxa", "Curva DI × pré, base 252"),
            passo("Fator pré", m.fatorPre, "fator", "(1 + pré)^(du ÷ 252)"),
            passo("Cupom cambial", m.cupomCambial, "taxa", "Linear, base 360"),
            passo("Fator do cupom", m.fatorCupom, "fator", "1 + cupom × dc ÷ 360"),
            passo("Taxa a termo de mercado (F)", m.taxaTermoMercado, "cotacao", "S × fator pré ÷ fator do cupom", true),
          ],
        },
        {
          titulo: "Valor justo",
          passos: [
            passo(`Nocional em ${SIMBOLO_MOEDA[m.moeda]} (N)`, m.nocional, "moeda"),
            passo("Taxa a termo contratada (K)", m.taxaTermoContratada, "cotacao"),
            passo("Resultado no vencimento", m.valorFuturo, "reais", m.posicao === "comprado" ? "N × (F − K)" : "N × (K − F)"),
            passo("Fator de desconto", m.fatorDesconto, "fator", "1 ÷ fator pré"),
            passo("Valor justo", m.valorPresente, "reais", "Resultado × fator de desconto", true),
          ],
        },
      ];
    case "Swap":
      return [
        blocoPonta("Ponta ativa (recebe)", m.ativa),
        blocoPonta("Ponta passiva (paga)", m.passiva),
        {
          titulo: "Valor justo",
          passos: [
            ...prazo,
            passo("VP da ponta ativa", m.ativa.valorPresente, "reais"),
            passo("(−) VP da ponta passiva", -m.passiva.valorPresente, "reais"),
            passo("Valor justo", m.valorPresente, "reais", "VP ativa − VP passiva", true),
            passo("Do qual: valor na curva líquido", m.valorCurva, "reais", "Juros apropriados das duas pontas"),
          ],
        },
      ];
    case "Opção": {
      const call = m.classe === "call";
      return [
        {
          titulo: "Dados de mercado",
          passos: [
            ...prazo,
            passo("Câmbio à vista", m.spot, "cotacao", "PTAX de venda"),
            passo("Taxa a termo de mercado (F)", m.taxaTermoMercado, "cotacao", "S × fator pré ÷ fator do cupom"),
            passo("Taxa pré", m.taxaPre, "taxa"),
            passo("Cupom cambial", m.cupomCambial, "taxa"),
            passo("Volatilidade implícita", m.volatilidade, "taxa", "Dólar no dinheiro, no prazo"),
          ],
        },
        {
          titulo: "Garman-Kohlhagen",
          passos: [
            passo("Strike (K)", m.strike, "cotacao"),
            passo("d1", m.d1, "numero"),
            passo("d2", m.d2, "numero", "d1 − σ√T"),
            passo("N(d1)", m.nd1, "numero"),
            passo("N(d2)", m.nd2, "numero"),
            passo("Delta", m.delta, "numero", "Do ponto de vista do titular"),
            passo("Prêmio de mercado por dólar", m.premioUnitario, "cotacao", call ? "DF × [F·N(d1) − K·N(d2)]" : "DF × [K·N(−d2) − F·N(−d1)]", true),
          ],
        },
        {
          titulo: "Valor justo",
          passos: [
            passo("Nocional em US$", m.nocional, "moeda"),
            passo("Valor intrínseco", m.valorIntrinseco, "reais"),
            passo("Valor no tempo", m.valorTempo, "reais"),
            passo("Valor justo", m.valorPresente, "reais", m.posicao === "comprada" ? "Nocional × prêmio" : "−Nocional × prêmio (posição vendida)", true),
            passo("Prêmio contratado", m.premioContratado, "reais", m.posicao === "comprada" ? "Pago na contratação" : "Recebido na contratação"),
          ],
        },
      ];
    }
    case "Futuro": {
      const di = m.ativo === "DI1";
      return [
        {
          titulo: "Preço de ajuste",
          passos: [
            ...prazo,
            ...(di
              ? [
                  passo("Taxa de entrada", m.precoEntrada, "taxa"),
                  passo("Taxa de ajuste", m.precoAjuste, "taxa", "Curva pré no prazo"),
                  passo("PU de entrada", m.puEntrada ?? 0, "reais", "100.000 ÷ (1 + taxa)^(du ÷ 252)"),
                  passo("CDI acumulado", m.fatorCDI ?? 1, "fator", "Corrige o PU de entrada"),
                  passo("PU de ajuste", m.puAjuste ?? 0, "reais"),
                ]
              : [
                  passo("Câmbio à vista", m.spot ?? 0, "cotacao", "PTAX de venda"),
                  passo("Cotação de entrada", m.precoEntrada, "cotacao"),
                  passo("Cotação de ajuste", m.precoAjuste, "cotacao", "S × fator pré ÷ fator do cupom"),
                ]),
          ],
        },
        {
          titulo: "Ajuste diário e valor justo",
          passos: [
            passo("Quantidade de contratos", m.quantidade, "dias"),
            passo(di ? "PU no vencimento por contrato" : "Tamanho do contrato em US$", m.tamanhoContrato, "moeda"),
            passo("Ajustes acumulados", m.ajusteAcumulado, "reais", "Já liquidados em caixa, dia a dia"),
            passo("Valor justo no balanço", 0, "reais", "Zero após o ajuste diário", true),
          ],
        },
      ];
    }
  }
}

/** Parâmetro de mercado que mais explica o valor justo de cada instrumento */
function parametro(x: PosicaoDerivativo): { rotulo: string; contratado: string; mercado: string } {
  const m = x.memoria;
  switch (m.tipo) {
    case "NDF":
      return { rotulo: "Taxa a termo", contratado: fmtDec(m.taxaTermoContratada, 4), mercado: fmtDec(m.taxaTermoMercado, 4) };
    case "Opção":
      return { rotulo: "Strike × termo", contratado: fmtDec(m.strike, 4), mercado: fmtDec(m.taxaTermoMercado, 4) };
    case "Futuro":
      return m.ativo === "DI1" ? { rotulo: "Taxa", contratado: fmtPct(m.precoEntrada), mercado: fmtPct(m.precoAjuste) } : { rotulo: "Cotação", contratado: fmtDec(m.precoEntrada, 4), mercado: fmtDec(m.precoAjuste, 4) };
    case "Swap":
      return { rotulo: "Taxa de desconto", contratado: m.ativa.descricao, mercado: fmtPct(m.ativa.taxaDesconto) };
  }
}

export function D02MarcacaoMercado() {
  const [params, setParams] = useSearchParams();
  const [escopo, setEscopo] = useState<Escopo>("todas");
  const { premissas: p, posicoes, totais } = useDerivativos(escopo);
  const pedido = params.get("contrato");
  const x = posicoes.find((y) => y.c.id === pedido) ?? posicoes[0];
  const blocos = useMemo(() => (x ? memoriaEmBlocos(x) : []), [x]);
  const escolher = (id: string) => setParams({ contrato: id }, { replace: true });

  const colunas: Column<PosicaoDerivativo>[] = [
    { key: "id", header: "Contrato", sticky: true, value: (y) => y.c.id, render: (y) => <CelulaContrato c={y.c} sub={descricaoPosicao(y.c)} /> },
    { key: "du", header: "Dias úteis", align: "right", value: (y) => y.diasUteis, render: (y) => fmtInt(y.diasUteis) },
    { key: "param", header: "Parâmetro", value: (y) => parametro(y).rotulo },
    { key: "contratado", header: "Contratado", align: "right", render: (y) => parametro(y).contratado },
    { key: "mercado", header: "Mercado", align: "right", render: (y) => parametro(y).mercado },
    { key: "va", header: "VP ponta ativa", align: "right", value: (y) => y.vpAtiva, render: (y) => fmtNum(y.vpAtiva, { dash: true }), total: (ys) => fmtNum(somar(ys, (y) => y.vpAtiva)) },
    { key: "vp", header: "VP ponta passiva", align: "right", value: (y) => y.vpPassiva, render: (y) => fmtNum(y.vpPassiva, { dash: true }), total: (ys) => fmtNum(somar(ys, (y) => y.vpPassiva)) },
    { key: "vj", header: "Valor justo", align: "right", value: (y) => y.valorJusto, render: (y) => <Valor v={y.valorJusto} forte />, total: (ys) => <Valor v={somar(ys, (y) => y.valorJusto)} /> },
    { key: "aj", header: "Ajuste acumulado", align: "right", value: (y) => y.futuro?.ajusteAcumulado ?? 0, render: (y) => <Valor v={y.futuro?.ajusteAcumulado ?? 0} />, total: (ys) => <Valor v={somar(ys, (y) => y.futuro?.ajusteAcumulado ?? 0)} /> },
  ];

  const exportar = () =>
    exportarExcel(
      `D02_Marcacao_a_Mercado_${p.dataBase}.xlsx`,
      [
        {
          nome: "D02 - Resumo",
          titulo: "D02 – Marcação a mercado da carteira",
          subtitulo: `${nomeEscopo(escopo)} · Valores em R$`,
          colunas: [
            { titulo: "Contrato", largura: 11 },
            { titulo: "Tipo", largura: 10 },
            { titulo: "Dias úteis", tipo: "inteiro", largura: 11 },
            { titulo: "Dias corridos", tipo: "inteiro", largura: 13 },
            { titulo: "Parâmetro", largura: 18 },
            { titulo: "Contratado", largura: 22 },
            { titulo: "Mercado", largura: 14 },
            { titulo: "VP ponta ativa", tipo: "moeda" },
            { titulo: "VP ponta passiva", tipo: "moeda" },
            { titulo: "Valor justo", tipo: "moeda" },
            { titulo: "Ajuste acumulado", tipo: "moeda" },
          ],
          linhas: posicoes.map((y) => {
            const q = parametro(y);
            return [y.c.id, y.c.tipo, y.diasUteis, y.diasCorridos, q.rotulo, q.contratado, q.mercado, y.vpAtiva, y.vpPassiva, y.valorJusto, y.futuro?.ajusteAcumulado ?? null];
          }),
          total: ["TOTAL", "", "", "", "", "", "", somar(posicoes, (y) => y.vpAtiva), somar(posicoes, (y) => y.vpPassiva), totais.valorJusto, totais.ajusteAcumulado],
        },
        {
          nome: "Memória de cálculo",
          titulo: "D02 – Memória de cálculo por contrato",
          subtitulo: nomeEscopo(escopo),
          colunas: [{ titulo: "Contrato", largura: 11 }, { titulo: "Bloco", largura: 28 }, { titulo: "Passo", largura: 36 }, { titulo: "Fórmula / origem", largura: 40 }, { titulo: "Valor", largura: 22 }],
          linhas: posicoes.flatMap((y) => memoriaEmBlocos(y).flatMap((b) => b.passos.map((s) => [y.c.id, b.titulo, s.rotulo, s.formula ?? "", formatar(s)]))),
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
          <HeaderKpi label="Valor justo líquido" value={fmtCompact(totais.valorJusto)} state={totais.valorJusto < 0 ? "negative" : "positive"} sub="Fecha com o D00" />
          <HeaderKpi label="Nível 1" value={fmtInt(posicoes.filter((y) => y.c.nivelValorJusto === 1).length)} sub="Futuros, preço cotado" />
          <HeaderKpi label="Nível 2" value={fmtInt(posicoes.filter((y) => y.c.nivelValorJusto === 2).length)} sub="Balcão, dados observáveis" />
          <HeaderKpi label="Ajuste dos futuros" value={fmtCompact(totais.ajusteAcumulado)} sub="Acumulado, já em caixa" />
        </>
      }
    >
      <BarraFiltros>
        <FiltroEmpresa value={escopo} onChange={setEscopo} />
        <FilterField label="Contrato" className="lg:col-span-2">
          <Select value={x?.c.id ?? ""} onChange={escolher} options={posicoes.map((y) => ({ value: y.c.id, label: `${y.c.id} – ${y.c.instrumento}` }))} />
        </FilterField>
      </BarraFiltros>

      {x ? (
        <Card title={`Memória de cálculo – ${x.c.id}`} subtitle={x.c.instrumento} actions={<span className="text-right"><span className="block text-xs text-label">{x.futuro ? "Ajuste acumulado" : "Valor justo"}</span><span className="text-xl font-light tabular">{fmtCompact(valorEconomico(x))}</span></span>}>
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 mb-4">
            <Field label="Contraparte">{x.c.contraparte}</Field>
            <Field label="Contratação">{fmtDate(x.c.dataContratacao)}</Field>
            <Field label="Vencimento">{fmtDate(x.c.vencimento)}</Field>
            <Field label="Nível de valor justo">Nível {x.c.nivelValorJusto} (CPC 46)</Field>
          </div>
          <div className={`grid gap-4 ${blocos.length === 3 ? "lg:grid-cols-3" : "lg:grid-cols-2"}`}>
            {blocos.map((b) => (
              <section key={b.titulo} className="rounded-lg border border-line-soft px-3.5 py-3">
                <h4 className="text-sm font-bold mb-1">{b.titulo}</h4>
                <dl>
                  {b.passos.map((s) => (
                    <div key={s.rotulo} className={`flex items-start justify-between gap-3 py-1.5 border-b border-line-soft last:border-b-0 text-[13px] ${s.forte ? "font-bold" : ""}`}>
                      <dt className="min-w-0">
                        {s.rotulo}
                        {s.formula && <span className="block text-xs text-label font-normal">{s.formula}</span>}
                      </dt>
                      <dd className={`tabular whitespace-nowrap ${s.formato === "reais" && s.valor < 0 ? "text-negative" : ""}`}>{formatar(s)}</dd>
                    </div>
                  ))}
                </dl>
              </section>
            ))}
          </div>
        </Card>
      ) : (
        <MessageStrip>Não há derivativos em carteira para esta empresa na data-base.</MessageStrip>
      )}

      <Card title={`Resumo da carteira (${posicoes.length})`} subtitle="Contratado × mercado e valor presente das pontas · clique para abrir a memória de cálculo · R$" bodyClassName="px-0 pb-0" className="overflow-hidden">
        <DataTable columns={colunas} rows={posicoes} rowKey={(y) => y.c.id} onRowClick={(y) => escolher(y.c.id)} selectedKey={x?.c.id} showTotals />
      </Card>
    </ReportPage>
  );
}
