import clsx from "clsx";
import { useMemo, useState, type ReactNode } from "react";
import { Card } from "../../shared/components/fiori/Card";
import { HeaderKpi } from "../../shared/components/fiori/Kpi";
import { ReportPage } from "../../shared/components/shell/ReportPage";
import { arredondarTabela, ratear } from "../../shared/lib/arredondamento";
import { fmtDate } from "../../shared/lib/dates";
import { exportarExcel } from "../../shared/lib/exportar";
import { fmtCompact, fmtNum } from "../../shared/lib/format";
import { useDerivativos, useMovimentacao, useSensibilidade, type Escopo } from "../context/useDerivativos";
import { relatorioDerivativo } from "../data/catalogo";
import { ROTULO_TIPO, type ContratoDerivativo } from "../data/contratos";
import { CHOQUES } from "../lib/sensibilidade";
import { TIPOS_DERIVATIVO, posicoesDerivativos, totaisPorTipo } from "../lib/precificacao";
import { FAIXAS_VENCIMENTO, vencimentosPorFaixa } from "../lib/vencimentos";
import { fmtNivel } from "./D04Sensibilidade";
import { BarraFiltros, FiltroEmpresa, nomeEscopo, somar } from "./comum";

const rel = relatorioDerivativo("d06");
const mil = (v: number) => fmtNum(v, { parens: true, dash: true });

interface Linha {
  rotulo: string;
  valores: number[];
  total?: boolean;
}
interface Quadro {
  id: string;
  titulo: string;
  texto: string;
  cabecalho: string[];
  linhas: Linha[];
  nota?: string;
}

/** Composição em R$ mil numa data: ativo e passivo por prazo, com linhas e colunas que somam os totais exibidos */
function composicao(contratos: ContratoDerivativo[], data: string) {
  const pos = posicoesDerivativos(contratos, data);
  const tipos = totaisPorTipo(pos);
  const tab = arredondarTabela(tipos.map((t) => [t.ativoCirculante, t.ativoNaoCirculante, -t.passivoCirculante, -t.passivoNaoCirculante].map((v) => v / 1000)));
  const nocional = ratear(tipos.map((t) => t.nocionalBRL / 1000));
  return { pos, tipos, tab, nocional };
}

export function D06NotaExplicativa() {
  const [escopo, setEscopo] = useState<Escopo>("todas");
  const { premissas: p, contratos, totais, abertura } = useDerivativos(escopo);
  const mov = useMovimentacao(escopo).total;
  const { fatores } = useSensibilidade(escopo);
  const db = p.dataBase;

  const quadros = useMemo<Quadro[]>(() => {
    const atual = composicao(contratos, db);
    const ant = composicao(contratos, abertura);
    const c = atual.tab.colunas;
    const a = ant.tab.colunas;
    const d1 = fmtDate(db);
    const d0 = fmtDate(abertura);

    // Vencimentos: linhas por tipo fecham com o valor justo líquido da composição
    const faixas = FAIXAS_VENCIMENTO.map((f) => f.id);
    const venc = arredondarTabela(
      TIPOS_DERIVATIVO.map((t) => {
        const vf = vencimentosPorFaixa(atual.pos.filter((x) => x.c.tipo === t));
        return faixas.map((f) => (vf.find((x) => x.faixa === f)?.valorJusto ?? 0) / 1000);
      }),
      { linhas: atual.tab.linhas, geral: atual.tab.geral },
    );
    const [oraIni, oraVar, oraRec] = ratear([mov.oraInicial / 1000, mov.variacaoORA / 1000, -mov.oraReclassificada / 1000]);
    const iSwap = TIPOS_DERIVATIVO.indexOf("Swap");
    const resultado = ratear([mov.accrualSwaps, mov.ajusteFuturos, mov.inefetividade, mov.variacaoResultado - mov.accrualSwaps - mov.ajusteFuturos - mov.inefetividade].map((v) => v / 1000));

    return [
      {
        id: "composicao",
        titulo: "a) Composição por tipo de instrumento",
        texto: `A Companhia contrata derivativos somente para proteção de exposições a câmbio, juros e inflação. Em ${d1}, o valor justo líquido da carteira era de ${fmtCompact(totais.valorJusto)}.`,
        cabecalho: [`Nocional ${d1}`, `Valor justo ${d1}`, `Nocional ${d0}`, `Valor justo ${d0}`],
        linhas: [
          ...TIPOS_DERIVATIVO.map((t, i) => ({ rotulo: ROTULO_TIPO[t], valores: [atual.nocional[i], atual.tab.linhas[i], ant.nocional[i], ant.tab.linhas[i]] })),
          { rotulo: "Total", valores: [somar(atual.nocional, (x) => x), atual.tab.geral, somar(ant.nocional, (x) => x), ant.tab.geral], total: true },
        ],
        nota: "Futuros negociados na B3 têm valor justo zero após o ajuste diário, liquidado em caixa.",
      },
      {
        id: "classificacao",
        titulo: "b) Valor justo ativo e passivo no balanço patrimonial",
        texto: "Os derivativos são classificados no circulante quando vencem em até 12 meses da data do balanço (CPC 26).",
        cabecalho: [d1, d0],
        linhas: [
          { rotulo: "Ativo circulante", valores: [c[0], a[0]] },
          { rotulo: "Ativo não circulante", valores: [c[1], a[1]] },
          { rotulo: "Total do ativo", valores: [c[0] + c[1], a[0] + a[1]], total: true },
          { rotulo: "Passivo circulante", valores: [c[2], a[2]] },
          { rotulo: "Passivo não circulante", valores: [c[3], a[3]] },
          { rotulo: "Total do passivo", valores: [c[2] + c[3], a[2] + a[3]], total: true },
          { rotulo: "Posição líquida", valores: [atual.tab.geral, ant.tab.geral], total: true },
        ],
      },
      {
        id: "vencimentos",
        titulo: "c) Valor justo por faixa de vencimento",
        texto: `Posição em ${d1}, por dias corridos até o vencimento.`,
        cabecalho: [...FAIXAS_VENCIMENTO.map((f) => f.rotulo), "Total"],
        linhas: [
          ...TIPOS_DERIVATIVO.map((t, i) => ({ rotulo: ROTULO_TIPO[t], valores: [...venc.celulas[i], venc.linhas[i]] })),
          { rotulo: "Total", valores: [...venc.colunas, venc.geral], total: true },
        ],
      },
      {
        id: "hierarquia",
        titulo: "d) Hierarquia de valor justo",
        texto: "Nível 1: preços cotados em mercado ativo. Nível 2: técnicas de avaliação com dados observáveis (PTAX, curva pré, cupom cambial, juro real e volatilidade). Não há instrumentos de nível 3 (CPC 46).",
        cabecalho: ["Nível 1", "Nível 2", "Nível 3", "Total"],
        linhas: [
          { rotulo: "Ativo", valores: [0, c[0] + c[1], 0, c[0] + c[1]] },
          { rotulo: "Passivo", valores: [0, c[2] + c[3], 0, c[2] + c[3]] },
          { rotulo: "Valor justo líquido", valores: [0, atual.tab.geral, 0, atual.tab.geral], total: true },
        ],
      },
      {
        id: "sensibilidade",
        titulo: "e) Análise de sensibilidade",
        texto: "Efeito no valor da carteira de variações de 25% e 50% em cada fator de risco, mantidos os demais constantes (CPC 40 (R1), item 40). A variação oposta dos itens protegidos não está incluída.",
        cabecalho: CHOQUES.map((x) => `${x > 0 ? "+" : "−"}${Math.abs(x * 100)}%`),
        linhas: fatores.map((f) => ({ rotulo: `${f.rotulo} – ${fmtNivel(f.nivelBase, f.unidade)}`, valores: f.cenarios.map((y) => Math.round(y.efeito / 1000)) })),
      },
      {
        id: "hedge",
        titulo: "f) Hedge de fluxo de caixa – reserva em outros resultados abrangentes",
        texto: `Movimentação da reserva de ${d0} a ${d1}, bruta de impostos diferidos (CPC 48). A reserva é reclassificada quando o item protegido afeta o resultado.`,
        cabecalho: [d1],
        linhas: [
          { rotulo: "Saldo inicial", valores: [oraIni] },
          { rotulo: "Parte efetiva da variação do valor justo", valores: [oraVar] },
          { rotulo: "Reclassificação para o item protegido", valores: [oraRec] },
          { rotulo: "Saldo final", valores: [oraIni + oraVar + oraRec], total: true },
        ],
      },
      {
        id: "resultado",
        titulo: "g) Ganhos e perdas no resultado financeiro",
        texto: `Efeito dos derivativos no resultado de ${d0} a ${d1}.`,
        cabecalho: [d1],
        linhas: [
          { rotulo: `Juros líquidos dos ${ROTULO_TIPO[TIPOS_DERIVATIVO[iSwap]].toLowerCase()}`, valores: [resultado[0]] },
          { rotulo: "Ajustes diários dos futuros", valores: [resultado[1]] },
          { rotulo: "Parte inefetiva do hedge de fluxo de caixa", valores: [resultado[2]] },
          { rotulo: "Marcação a mercado dos demais derivativos", valores: [resultado[3]] },
          { rotulo: "Total", valores: [somar(resultado, (x) => x)], total: true },
        ],
      },
    ];
  }, [contratos, db, abertura, mov, fatores, totais]);

  const exportar = () =>
    exportarExcel(
      `D06_Nota_Explicativa_${db}.xlsx`,
      quadros.map((q) => ({
        nome: q.titulo.replace(/^([a-g])\) /, "$1 - ").slice(0, 31),
        titulo: `D06 – ${q.titulo}`,
        subtitulo: `${nomeEscopo(escopo)} · R$ mil`,
        colunas: [{ titulo: "R$ mil", largura: 46 }, ...q.cabecalho.map((h) => ({ titulo: h, tipo: "inteiro" as const, largura: 22 }))],
        linhas: q.linhas.map((l) => [l.rotulo, ...l.valores]),
        notas: [q.texto, ...(q.nota ? [q.nota] : [])],
      })),
      db,
    );

  return (
    <ReportPage
      relatorio={rel}
      onExport={exportar}
      kpis={
        <>
          <HeaderKpi label="Valor justo ativo" value={fmtCompact(totais.ativo)} sub={fmtDate(db)} />
          <HeaderKpi label="Valor justo passivo" value={fmtCompact(totais.passivo)} sub={fmtDate(db)} />
          <HeaderKpi label="Reserva em ORA" value={fmtCompact(mov.oraFinal)} sub="Hedge de fluxo de caixa" />
          <HeaderKpi label="No resultado" value={fmtCompact(mov.variacaoResultado)} state={mov.variacaoResultado < 0 ? "negative" : "neutral"} sub={`Desde ${fmtDate(abertura)}`} />
        </>
      }
    >
      <BarraFiltros>
        <FiltroEmpresa value={escopo} onChange={setEscopo} />
      </BarraFiltros>
      <nav className="flex flex-wrap gap-2 no-print" aria-label="Quadros da nota">
        {quadros.map((q) => (
          <button key={q.id} type="button" onClick={() => document.getElementById(`quadro-${q.id}`)?.scrollIntoView({ behavior: "smooth", block: "start" })} className="rounded-lg border border-line-soft bg-white px-2.5 py-1 text-[13px] text-link font-semibold hover:bg-hover">
            {q.titulo.replace(/ – .*/, "")}
          </button>
        ))}
      </nav>
      <p className="text-sm font-bold">Instrumentos financeiros derivativos · valores em milhares de reais</p>
      {quadros.map((q) => (
        <Card key={q.id} title={<span id={`quadro-${q.id}`} className="scroll-mt-20">{q.titulo}</span>}>
          <p className="text-sm leading-relaxed max-w-4xl mb-3">{q.texto}</p>
          <TabelaNota q={q} />
          {q.nota && <p className="text-xs text-label mt-2">{q.nota}</p>}
        </Card>
      ))}
    </ReportPage>
  );
}

function TabelaNota({ q }: { q: Quadro }): ReactNode {
  return (
    <div className="overflow-x-auto fiori-scroll">
      <table className="w-full text-sm border-separate border-spacing-0" style={{ minWidth: 220 + q.cabecalho.length * 105 }}>
        <thead>
          <tr className="text-[13px]">
            <th className="sticky left-0 bg-white text-left font-semibold py-2 pr-3 border-b border-[#a8b2bd] max-sm:w-[130px]">R$ mil</th>
            {q.cabecalho.map((h) => (
              <th key={h} className="text-right font-semibold py-2 pl-4 border-b border-[#a8b2bd]">
                {h}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {q.linhas.map((l) => (
            <tr key={l.rotulo} className={clsx(l.total && "font-bold")}>
              <td className={clsx("sticky left-0 bg-white py-1.5 pr-3 border-b", l.total ? "border-[#a8b2bd]" : "border-line-soft")}>{l.rotulo}</td>
              {l.valores.map((v, i) => (
                <td key={q.cabecalho[i]} className={clsx("text-right tabular py-1.5 pl-4 border-b whitespace-nowrap", l.total ? "border-[#a8b2bd]" : "border-line-soft")}>
                  {mil(v)}
                </td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
