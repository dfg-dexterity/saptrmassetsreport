import { useState } from "react";
import { Card } from "../../shared/components/fiori/Card";
import { DataTable } from "../../shared/components/fiori/DataTable";
import { TabBar } from "../../shared/components/fiori/Inputs";
import { HeaderKpi } from "../../shared/components/fiori/Kpi";
import { MessageStrip } from "../../shared/components/fiori/MessageStrip";
import { ObjectStatus, Tag, type ValueState } from "../../shared/components/fiori/ObjectStatus";
import { ReportPage } from "../../shared/components/shell/ReportPage";
import { exportarExcel } from "../../shared/lib/exportar";
import { fmtBRL, fmtDec, fmtInt, fmtNum, plural } from "../../shared/lib/format";
import { useDerivativos, useFechamento, type Escopo } from "../context/useDerivativos";
import { relatorioDerivativo } from "../data/catalogo";
import { TOLERANCIA_CONTRAPARTE, TOLERANCIA_GL, type StatusEtapa } from "../data/fechamento";
import { BarraFiltros, CelulaContrato, FiltroEmpresa, Valor, nomeEscopo, somar } from "./comum";

const rel = relatorioDerivativo("d05");
type Aba = "resumo" | "gl" | "contrapartes" | "b3" | "checagens";

const ESTADO_ETAPA: Record<StatusEtapa, ValueState> = { Concluído: "positive", "Com pendência": "critical", Pendente: "neutral" };
const ESTADO_CONCILIACAO: Record<string, ValueState> = { Conciliado: "positive", "Dentro da tolerância": "positive", "Chamada de margem": "critical", Divergente: "negative" };

export function D05Fechamento() {
  const [escopo, setEscopo] = useState<Escopo>("todas");
  const [aba, setAba] = useState<Aba>("resumo");
  const { premissas: p } = useDerivativos(escopo);
  const { gl, contrapartes, b3, checagens, pendencias, checklist } = useFechamento(escopo);
  const concluidas = checklist.filter((e) => e.status === "Concluído").length;
  const okChecagens = checagens.filter((c) => c.ok).length;
  const itens = gl.length + contrapartes.length + b3.length;

  const exportar = () =>
    exportarExcel(
      `D05_Fechamento_${p.dataBase}.xlsx`,
      [
        {
          nome: "TRM x FI-GL",
          titulo: "D05 – Conciliação TRM × FI-GL",
          subtitulo: `${nomeEscopo(escopo)} · Valores em R$`,
          colunas: [{ titulo: "Conta", largura: 14 }, { titulo: "Descrição", largura: 58 }, { titulo: "TRM", tipo: "moeda" }, { titulo: "FI-GL", tipo: "moeda" }, { titulo: "Diferença", tipo: "moeda" }, { titulo: "Status", largura: 14 }, { titulo: "Motivo", largura: 80 }],
          linhas: gl.map((l) => [l.conta.conta, l.conta.descricao, l.saldoTRM, l.saldoGL, l.diferenca, l.status, l.motivo ?? ""]),
        },
        {
          nome: "Contrapartes",
          titulo: "D05 – Valor justo × posição das contrapartes",
          subtitulo: nomeEscopo(escopo),
          colunas: [{ titulo: "Contrato", largura: 11 }, { titulo: "Fonte", largura: 60 }, { titulo: "TRM", tipo: "moeda" }, { titulo: "Contraparte", tipo: "moeda" }, { titulo: "Diferença", tipo: "moeda" }, { titulo: "Tolerância", tipo: "moeda" }, { titulo: "Status", largura: 20 }, { titulo: "Motivo", largura: 80 }],
          linhas: contrapartes.map((l) => [l.pos.c.id, l.fonte, l.valorTRM, l.valorContraparte, l.diferenca, l.tolerancia, l.status, l.motivo ?? ""]),
        },
        {
          nome: "B3",
          titulo: "D05 – Futuros × extratos da B3",
          subtitulo: nomeEscopo(escopo),
          colunas: [{ titulo: "Contrato", largura: 11 }, { titulo: "Código B3", largura: 12 }, { titulo: "Quantidade", tipo: "inteiro", largura: 12 }, { titulo: "Ajuste TRM", tipo: "moeda" }, { titulo: "Ajuste B3", tipo: "moeda" }, { titulo: "Margem depositada", tipo: "moeda" }, { titulo: "Margem exigida", tipo: "moeda" }, { titulo: "Chamada", tipo: "moeda" }, { titulo: "Status", largura: 20 }],
          linhas: b3.map((l) => [l.pos.c.id, l.codigoB3, l.quantidadeTRM, l.ajusteTRM, l.ajusteB3, l.margemTRM, l.margemRequerida, l.chamadaMargem, l.status]),
        },
        {
          nome: "Checklist",
          titulo: "D05 – Checklist de fechamento",
          subtitulo: nomeEscopo(escopo),
          colunas: [{ titulo: "Dia", largura: 8 }, { titulo: "Etapa", largura: 90 }, { titulo: "Transação", largura: 12 }, { titulo: "Responsável", largura: 20 }, { titulo: "Status", largura: 16 }],
          linhas: checklist.map((e) => [e.dia, e.etapa, e.transacao ?? "", e.responsavel, e.status]),
        },
        {
          nome: "Checagens",
          titulo: "D05 – Checagens de integridade",
          subtitulo: nomeEscopo(escopo),
          colunas: [{ titulo: "Checagem", largura: 80 }, { titulo: "Resultado", largura: 14 }, { titulo: "Detalhe", largura: 80 }],
          linhas: checagens.map((c) => [c.descricao, c.ok ? "OK" : "Não atendida", c.detalhe]),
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
          <HeaderKpi label="Pendências" value={fmtInt(pendencias.length)} state={pendencias.length ? "critical" : "positive"} sub={pendencias.length ? "A resolver na data-base" : "Tudo conciliado"} />
          <HeaderKpi label="Itens conciliados" value={`${itens - pendencias.length}/${itens}`} sub="Contas, contratos e futuros" />
          <HeaderKpi label="Checagens" value={`${okChecagens}/${checagens.length}`} state={okChecagens === checagens.length ? "positive" : "critical"} sub="Integridade dos dados" />
          <HeaderKpi label="Checklist" value={`${concluidas}/${checklist.length}`} sub="Etapas concluídas" />
        </>
      }
    >
      <BarraFiltros>
        <FiltroEmpresa value={escopo} onChange={setEscopo} />
      </BarraFiltros>

      <div className="bg-white rounded-[var(--radius-card)] shadow-fiori px-2 no-print">
        <TabBar
          value={aba}
          onChange={setAba}
          items={[
            { value: "resumo", label: "Pendências e checklist", count: pendencias.length },
            { value: "gl", label: "TRM × FI-GL", count: gl.length },
            { value: "contrapartes", label: "Contrapartes", count: contrapartes.length },
            { value: "b3", label: "B3", count: b3.length },
            { value: "checagens", label: "Checagens", count: checagens.length },
          ]}
        />
      </div>

      {aba === "resumo" && (
        <>
          <Card title={`Pendências (${pendencias.length})`} subtitle="Diferenças acima da tolerância e chamadas de margem" bodyClassName={pendencias.length ? "px-0 pb-0" : undefined} className="overflow-hidden">
            {pendencias.length === 0 ? (
              <MessageStrip design="positive">Nenhuma pendência: FI-GL, contrapartes e B3 conferem com o TRM.</MessageStrip>
            ) : (
              <DataTable
                columns={[
                  { key: "o", header: "Origem", value: (x) => x.origem, render: (x) => <Tag>{x.origem}</Tag> },
                  { key: "r", header: "Referência", value: (x) => x.referencia, render: (x) => <span className="font-semibold whitespace-nowrap">{x.referencia}</span> },
                  { key: "d", header: "Descrição e motivo", minWidth: 340, render: (x) => (<div><div>{x.descricao}</div><div className="text-xs text-label mt-0.5">{x.motivo}</div></div>) },
                  { key: "v", header: "Valor", align: "right", value: (x) => x.valor, render: (x) => <Valor v={x.valor} forte /> },
                ]}
                rows={pendencias}
                rowKey={(x) => x.id}
              />
            )}
          </Card>
          <Card title="Checklist de fechamento" subtitle="Etapas de DU-1 a DU+3, com as transações do SAP TRM" bodyClassName="px-0 pb-0" className="overflow-hidden">
            <DataTable
              columns={[
                { key: "dia", header: "Dia", render: (e) => <span className="font-semibold whitespace-nowrap">{e.dia}</span> },
                { key: "etapa", header: "Etapa", minWidth: 320, render: (e) => e.etapa },
                { key: "tx", header: "Transação", render: (e) => (e.transacao ? <Tag color="#0070f2">{e.transacao}</Tag> : "–") },
                { key: "resp", header: "Responsável", render: (e) => <span className="whitespace-nowrap">{e.responsavel}</span> },
                { key: "st", header: "Status", render: (e) => <ObjectStatus state={ESTADO_ETAPA[e.status]}>{e.status}</ObjectStatus> },
              ]}
              rows={checklist}
              rowKey={(e) => e.id}
            />
          </Card>
        </>
      )}

      {aba === "gl" && (
        <Card title="TRM × FI-GL por conta contábil" subtitle={`Tolerância de ${fmtBRL(TOLERANCIA_GL)} · valores em R$`} bodyClassName="px-0 pb-0" className="overflow-hidden">
          <DataTable
            columns={[
              { key: "c", header: "Conta", sticky: true, render: (l) => <span className="font-semibold whitespace-nowrap">{l.conta.conta}</span> },
              { key: "d", header: "Descrição", minWidth: 300, render: (l) => (<div><div>{l.conta.descricao}</div><div className="text-xs text-label">{l.motivo ?? l.conta.leitura}</div></div>) },
              { key: "t", header: "TRM", align: "right", render: (l) => <Valor v={l.saldoTRM} /> },
              { key: "g", header: "FI-GL", align: "right", render: (l) => <Valor v={l.saldoGL} /> },
              { key: "x", header: "Diferença", align: "right", render: (l) => <Valor v={l.diferenca} forte /> },
              { key: "s", header: "Status", render: (l) => <ObjectStatus state={ESTADO_CONCILIACAO[l.status]}>{l.status}</ObjectStatus> },
            ]}
            rows={gl}
            rowKey={(l) => l.conta.conta}
          />
        </Card>
      )}

      {aba === "contrapartes" && (
        <Card title="Valor justo × posição informada pela contraparte" subtitle={`Derivativos de balcão · tolerância de ${fmtDec(TOLERANCIA_CONTRAPARTE * 100, 2)}% do nocional · R$`} bodyClassName="px-0 pb-0" className="overflow-hidden">
          <DataTable
            columns={[
              { key: "c", header: "Contrato", sticky: true, value: (l) => l.pos.c.id, render: (l) => <CelulaContrato c={l.pos.c} /> },
              { key: "t", header: "TRM", align: "right", value: (l) => l.valorTRM, render: (l) => <Valor v={l.valorTRM} />, total: (ls) => <Valor v={somar(ls, (l) => l.valorTRM)} /> },
              { key: "g", header: "Contraparte", align: "right", value: (l) => l.valorContraparte, render: (l) => <Valor v={l.valorContraparte} />, total: (ls) => <Valor v={somar(ls, (l) => l.valorContraparte)} /> },
              { key: "x", header: "Diferença", align: "right", value: (l) => l.diferenca, render: (l) => <Valor v={l.diferenca} forte />, total: (ls) => <Valor v={somar(ls, (l) => l.diferenca)} /> },
              { key: "tol", header: "Tolerância", align: "right", value: (l) => l.tolerancia, render: (l) => `± ${fmtNum(l.tolerancia)}` },
              { key: "s", header: "Status", value: (l) => l.status, render: (l) => <ObjectStatus state={ESTADO_CONCILIACAO[l.status]}>{l.status}</ObjectStatus> },
              { key: "m", header: "Motivo", minWidth: 280, render: (l) => <span className="text-[13px] text-label">{l.motivo ?? "–"}</span> },
            ]}
            rows={contrapartes}
            rowKey={(l) => l.pos.c.id}
            showTotals
            emptyText="Sem derivativos de balcão em carteira"
          />
        </Card>
      )}

      {aba === "b3" && (
        <Card title="Futuros × extratos da B3" subtitle="Posição, ajustes diários acumulados e margem de garantia · R$" bodyClassName="px-0 pb-0" className="overflow-hidden">
          <DataTable
            columns={[
              { key: "c", header: "Contrato", sticky: true, render: (l) => <CelulaContrato c={l.pos.c} sub={l.codigoB3} /> },
              { key: "q", header: "Qtde. TRM / B3", align: "right", render: (l) => `${fmtInt(l.quantidadeTRM)} / ${fmtInt(l.quantidadeB3)}` },
              { key: "a", header: "Ajuste TRM", align: "right", render: (l) => <Valor v={l.ajusteTRM} /> },
              { key: "ab", header: "Ajuste B3", align: "right", render: (l) => <Valor v={l.ajusteB3} /> },
              { key: "m", header: "Margem depositada", align: "right", render: (l) => <Valor v={l.margemB3} /> },
              { key: "r", header: "Margem exigida", align: "right", render: (l) => <Valor v={l.margemRequerida} /> },
              { key: "ch", header: "Chamada", align: "right", render: (l) => <Valor v={-l.chamadaMargem} forte /> },
              { key: "s", header: "Status", render: (l) => <ObjectStatus state={ESTADO_CONCILIACAO[l.status]}>{l.status}</ObjectStatus> },
            ]}
            rows={b3}
            rowKey={(l) => l.pos.c.id}
            emptyText="Sem futuros em carteira"
          />
        </Card>
      )}

      {aba === "checagens" && (
        <Card title="Checagens de integridade" subtitle={`${plural(okChecagens, "checagem atendida", "checagens atendidas")} de ${checagens.length}`}>
          <ul className="divide-y divide-line-soft">
            {checagens.map((c) => (
              <li key={c.id} className="py-2.5 flex items-start justify-between gap-4">
                <div className="min-w-0">
                  <div className="text-sm">{c.descricao}</div>
                  <div className="text-xs text-label mt-0.5">{c.detalhe}</div>
                </div>
                <ObjectStatus state={c.ok ? "positive" : "critical"}>{c.ok ? "OK" : "Pendente"}</ObjectStatus>
              </li>
            ))}
          </ul>
        </Card>
      )}
    </ReportPage>
  );
}
