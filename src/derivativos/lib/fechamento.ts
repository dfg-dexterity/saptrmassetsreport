import type { Escopo } from "../../shared/data/empresas";
import { CDI_MENSAL, IMPORTACAO_SAP, PTAX_MENSAL, ultimoDadoNaDataBase } from "../../shared/data/mercado";
import { fmtDate, previousYearEnd } from "../../shared/lib/dates";
import { fmtDec, plural } from "../../shared/lib/format";
import type { ContratoDerivativo } from "../data/contratos";
import {
  CHECKLIST_FECHAMENTO_DERIVATIVOS,
  CONTAS_DERIVATIVOS,
  DIFERENCAS_CONTRAPARTE,
  DIFERENCAS_GL_DERIVATIVOS,
  DISPERSAO_CONTRAPARTE,
  TOLERANCIA_CONTRAPARTE,
  TOLERANCIA_GL,
  fontePosicaoExterna,
  type ContaContabilDerivativos,
  type EtapaChecklist,
  type StatusEtapa,
} from "../data/fechamento";
import { diferencaRollforward, movimentacaoDerivativos, reservaORA } from "./movimentacao";
import { posicoesDerivativos, precificar, totaisCarteira, type PosicaoDerivativo } from "./precificacao";

/**
 * D05 – Fechamento e conciliação: TRM × FI-GL por conta contábil, valor justo × posição das contrapartes (balcão),
 * futuros e margem × B3, checagens de integridade e checklist SAP. As posições externas e o saldo do FI-GL são
 * simulados a partir do TRM, com diferenças explicadas em algumas datas-base.
 */

export interface LinhaConciliacaoGL {
  conta: ContaContabilDerivativos;
  saldoTRM: number;
  saldoGL: number;
  diferenca: number;
  status: "Conciliado" | "Divergente";
  motivo: string | null;
}

/** TRM × FI-GL por conta contábil. `escopo` define quais diferenças simuladas (por empresa) entram */
export function conciliacaoGL(contratos: ContratoDerivativo[], dataBase: string, escopo: Escopo = "todas"): LinhaConciliacaoGL[] {
  const totais = totaisCarteira(posicoesDerivativos(contratos, dataBase));
  const mov = movimentacaoDerivativos(contratos, previousYearEnd(dataBase), dataBase).total;
  const reserva = contratos.reduce((s, c) => s + reservaORA(c, dataBase), 0);
  return CONTAS_DERIVATIVOS.map((conta) => {
    let saldoTRM = 0;
    switch (conta.rubrica) {
      case "ativoCirculante":
        saldoTRM = totais.ativoCirculante;
        break;
      case "ativoNaoCirculante":
        saldoTRM = totais.ativoNaoCirculante;
        break;
      case "passivoCirculante":
        saldoTRM = totais.passivoCirculante;
        break;
      case "passivoNaoCirculante":
        saldoTRM = totais.passivoNaoCirculante;
        break;
      case "margem":
        saldoTRM = totais.margemDepositada;
        break;
      case "ora":
        saldoTRM = reserva;
        break;
      case "resultado":
        saldoTRM = mov.variacaoResultado;
        break;
    }
    const difs = DIFERENCAS_GL_DERIVATIVOS.filter((d) => d.dataBase === dataBase && d.conta === conta.conta && (escopo === "todas" || d.empresa === escopo));
    const diferenca = difs.reduce((s, d) => s + d.valor, 0);
    return {
      conta,
      saldoTRM,
      saldoGL: saldoTRM + diferenca,
      diferenca,
      status: Math.abs(diferenca) <= TOLERANCIA_GL ? "Conciliado" : "Divergente",
      motivo: difs.length ? difs.map((d) => d.motivo).join("; ") : null,
    };
  });
}

export interface LinhaConciliacaoContraparte {
  pos: PosicaoDerivativo;
  fonte: string;
  /** Valor justo no TRM */
  valorTRM: number;
  /** Valor a mercado informado pela contraparte, do ponto de vista da empresa */
  valorContraparte: number;
  diferenca: number;
  /** Tolerância em reais: fração do nocional */
  tolerancia: number;
  status: "Conciliado" | "Dentro da tolerância" | "Divergente";
  motivo: string | null;
}

/** Diferença de metodologia determinística por contrato e data-base: fração entre −1 e 1 */
function dispersao(chave: string): number {
  let h = 0;
  for (let i = 0; i < chave.length; i++) h = (h * 31 + chave.charCodeAt(i)) % 1_000_003;
  return ((h % 401) - 200) / 200;
}

/** Valor justo do TRM × posição informada pela contraparte – derivativos de balcão (NDF, swaps e opções) */
export function conciliacaoContrapartes(posicoes: PosicaoDerivativo[], dataBase: string): LinhaConciliacaoContraparte[] {
  return posicoes
    .filter((x) => x.c.tipo !== "Futuro")
    .map((x) => {
      const tolerancia = TOLERANCIA_CONTRAPARTE * x.nocionalBRL;
      const dif = DIFERENCAS_CONTRAPARTE.find((d) => d.dataBase === dataBase && d.contrato === x.c.id);
      const diferenca = dif ? dif.valor : Math.round(dispersao(`${x.c.id}|${dataBase}`) * DISPERSAO_CONTRAPARTE * x.nocionalBRL * 100) / 100;
      const status = Math.abs(diferenca) > tolerancia ? "Divergente" : Math.abs(diferenca) >= 0.01 ? "Dentro da tolerância" : "Conciliado";
      return {
        pos: x,
        fonte: fontePosicaoExterna(x.c.tipo, x.c.contraparte),
        valorTRM: x.valorJusto,
        valorContraparte: x.valorJusto + diferenca,
        diferenca,
        tolerancia,
        status,
        motivo: dif?.motivo ?? (status === "Dentro da tolerância" ? "Diferença de curva e de horário de marcação – dentro da tolerância" : null),
      };
    });
}

export interface LinhaConciliacaoB3 {
  pos: PosicaoDerivativo;
  fonte: string;
  codigoB3: string;
  quantidadeTRM: number;
  quantidadeB3: number;
  /** Ajustes diários acumulados desde a contratação: TRM × extrato da B3 */
  ajusteTRM: number;
  ajusteB3: number;
  /** Margem depositada: TRM × extrato de garantias da B3 */
  margemTRM: number;
  margemB3: number;
  /** Margem exigida pela B3 na data-base e chamada pendente de depósito */
  margemRequerida: number;
  chamadaMargem: number;
  diferenca: number;
  status: "Conciliado" | "Chamada de margem" | "Divergente";
  motivo: string | null;
}

/** Futuros × B3: quantidade, ajustes acumulados e margem de garantia; chamada de margem pendente vira pendência */
export function conciliacaoB3(posicoes: PosicaoDerivativo[]): LinhaConciliacaoB3[] {
  const out: LinhaConciliacaoB3[] = [];
  for (const x of posicoes) {
    if (x.c.tipo !== "Futuro" || !x.futuro) continue;
    const f = x.futuro;
    const diferenca = 0;
    out.push({
      pos: x,
      fonte: fontePosicaoExterna("Futuro", x.c.contraparte),
      codigoB3: x.c.codigoB3,
      quantidadeTRM: x.c.quantidade,
      quantidadeB3: x.c.quantidade,
      ajusteTRM: f.ajusteAcumulado,
      ajusteB3: f.ajusteAcumulado,
      margemTRM: f.margemDepositada,
      margemB3: f.margemDepositada,
      margemRequerida: f.margemRequerida,
      chamadaMargem: f.chamadaMargem,
      diferenca,
      status: f.chamadaMargem > 0.005 ? "Chamada de margem" : "Conciliado",
      motivo:
        f.chamadaMargem > 0.005
          ? `A B3 elevou a margem exigida para R$\u00a0${fmtDec(f.margemRequerida, 2)}; falta depositar R$\u00a0${fmtDec(f.chamadaMargem, 2)}`
          : null,
    });
  }
  return out;
}

export interface Checagem {
  id: string;
  descricao: string;
  ok: boolean;
  detalhe: string;
}

export function checagensIntegridade(
  contratos: ContratoDerivativo[],
  posicoes: PosicaoDerivativo[],
  dataBase: string,
  gl: LinhaConciliacaoGL[],
  contrapartes: LinhaConciliacaoContraparte[],
  b3: LinhaConciliacaoB3[],
): Checagem[] {
  const fmt = (v: number) => fmtDec(v, 2);
  const t = totaisCarteira(posicoes);
  const abertura = previousYearEnd(dataBase);
  const mov = movimentacaoDerivativos(contratos, abertura, dataBase);
  const difMov = Math.max(Math.abs(diferencaRollforward(mov.total)), ...mov.linhas.map((l) => Math.abs(diferencaRollforward(l))), 0);
  const difClassificacao = t.ativoCirculante + t.ativoNaoCirculante - t.passivoCirculante - t.passivoNaoCirculante - t.valorJusto;
  const vencidos = contratos.filter((c) => c.vencimento <= dataBase);
  const vencidosAbertos = vencidos.filter((c) => {
    const p = precificar(c, dataBase);
    return Math.abs(p.valorJusto) > 0.01 || !p.liquidacao;
  });
  const futuros = posicoes.filter((x) => x.c.tipo === "Futuro");
  const estruturas = new Map<string, PosicaoDerivativo[]>();
  for (const x of posicoes) {
    if (x.c.tipo !== "Opção" || !x.c.estrutura) continue;
    estruturas.set(x.c.estrutura.id, [...(estruturas.get(x.c.estrutura.id) ?? []), x]);
  }
  const incompletas = [...estruturas.entries()].filter(([, pernas]) => {
    const [a, b] = pernas;
    return pernas.length !== 2 || a.c.nocional !== b.c.nocional || a.c.vencimento !== b.c.vencimento || a.c.contraparte !== b.c.contraparte;
  });
  const oraIndevida = contratos.filter((c) => c.hedgeAccounting !== "fluxo-de-caixa" && Math.abs(reservaORA(c, dataBase)) > 0.01);
  const mes = dataBase.slice(0, 7);
  const glDiv = gl.filter((l) => l.status === "Divergente");
  const cpDiv = contrapartes.filter((l) => l.status === "Divergente");
  const b3Div = b3.filter((l) => l.status === "Divergente");
  const chamadas = b3.filter((l) => l.chamadaMargem > 0.005);
  return [
    {
      id: "classificacao",
      descricao: "Ativo − passivo (circulante e não circulante) = valor justo líquido da carteira",
      ok: Math.abs(difClassificacao) < 0.01,
      detalhe: `Diferença de R$\u00a0${fmt(difClassificacao)}`,
    },
    {
      id: "rollforward",
      descricao: "Movimentação (D01) fecha com o valor justo, por contrato e no total",
      ok: difMov < 0.01,
      detalhe: `Maior diferença de R$\u00a0${fmt(difMov)} na movimentação desde ${fmtDate(abertura)}`,
    },
    {
      id: "vencidos",
      descricao: "Contratos vencidos liquidados (valor justo zero e liquidação registrada)",
      ok: vencidosAbertos.length === 0,
      detalhe: vencidos.length ? `${plural(vencidos.length, "contrato vencido", "contratos vencidos")}: ${vencidos.map((c) => c.id).join(", ")}` : "Nenhum contrato vencido",
    },
    {
      id: "futuros",
      descricao: "Futuros com valor justo zero após o ajuste diário",
      ok: futuros.every((x) => x.valorJusto === 0),
      detalhe: futuros.length ? `${plural(futuros.length, "contrato futuro verificado", "contratos futuros verificados")}` : "Sem futuros em carteira",
    },
    {
      id: "estruturas",
      descricao: "Estruturas de opções completas (mesmas condições nas duas pernas)",
      ok: incompletas.length === 0,
      detalhe: estruturas.size ? `${plural(estruturas.size, "estrutura verificada", "estruturas verificadas")}: ${[...estruturas.keys()].join(", ")}` : "Sem estruturas em carteira",
    },
    {
      id: "ora",
      descricao: "Reserva de ORA só em contratos designados como hedge de fluxo de caixa",
      ok: oraIndevida.length === 0,
      detalhe: `${plural(contratos.length, "contrato verificado", "contratos verificados")}`,
    },
    {
      id: "mercado",
      descricao: "Dados de mercado importados do SAP até a data-base",
      ok: dataBase <= IMPORTACAO_SAP.ultimoDadoDisponivel && CDI_MENSAL[mes] !== undefined && PTAX_MENSAL.USD[mes] !== undefined && PTAX_MENSAL.EUR[mes] !== undefined,
      detalhe: `Último dado disponível na data-base: ${fmtDate(ultimoDadoNaDataBase(dataBase))}`,
    },
    {
      id: "gl",
      descricao: `TRM × FI-GL dentro da tolerância (R$\u00a0${fmt(TOLERANCIA_GL)})`,
      ok: glDiv.length === 0,
      detalhe: glDiv.length ? `${plural(glDiv.length, "conta divergente", "contas divergentes")}: ${glDiv.map((l) => l.conta.conta).join(", ")}` : `${gl.length} contas conciliadas`,
    },
    {
      id: "contrapartes",
      descricao: `Valor justo × contrapartes dentro da tolerância (${fmtDec(TOLERANCIA_CONTRAPARTE * 100, 2)}% do nocional)`,
      ok: cpDiv.length === 0,
      detalhe: cpDiv.length ? `Divergência em ${cpDiv.map((l) => l.pos.c.id).join(", ")}` : `${plural(contrapartes.length, "posição conciliada", "posições conciliadas")}`,
    },
    {
      id: "b3",
      descricao: "Futuros, ajustes e margem depositada conferem com os extratos da B3",
      ok: b3Div.length === 0,
      detalhe: b3.length ? `${plural(b3.length, "posição conferida", "posições conferidas")}` : "Sem futuros em carteira",
    },
    {
      id: "margem",
      descricao: "Margem depositada cobre a exigência da B3 (sem chamada pendente)",
      ok: chamadas.length === 0,
      detalhe: chamadas.length
        ? `Chamada de R$\u00a0${fmt(chamadas.reduce((s, l) => s + l.chamadaMargem, 0))} em ${chamadas.map((l) => l.pos.c.id).join(", ")}`
        : b3.length
          ? `Margem exigida de R$\u00a0${fmt(b3.reduce((s, l) => s + l.margemRequerida, 0))} coberta`
          : "Sem futuros em carteira",
    },
  ];
}

export interface Pendencia {
  id: string;
  origem: "FI-GL" | "Contraparte" | "B3";
  /** Conta contábil ou contrato */
  referencia: string;
  descricao: string;
  valor: number;
  motivo: string;
}

/** Pendências de conciliação da data-base: contas e posições divergentes e chamadas de margem */
export function pendenciasFechamento(gl: LinhaConciliacaoGL[], contrapartes: LinhaConciliacaoContraparte[], b3: LinhaConciliacaoB3[]): Pendencia[] {
  const out: Pendencia[] = [];
  for (const l of gl) {
    if (l.status !== "Divergente") continue;
    out.push({ id: `gl-${l.conta.conta}`, origem: "FI-GL", referencia: l.conta.conta, descricao: l.conta.descricao, valor: l.diferenca, motivo: l.motivo ?? "Diferença a analisar" });
  }
  for (const l of contrapartes) {
    if (l.status !== "Divergente") continue;
    out.push({ id: `cp-${l.pos.c.id}`, origem: "Contraparte", referencia: l.pos.c.id, descricao: `${l.pos.c.instrumento} – ${l.pos.c.contraparte}`, valor: l.diferenca, motivo: l.motivo ?? "Diferença a analisar" });
  }
  for (const l of b3) {
    if (l.status === "Conciliado") continue;
    out.push({
      id: `b3-${l.pos.c.id}`,
      origem: "B3",
      referencia: l.pos.c.id,
      descricao: `${l.pos.c.instrumento}`,
      valor: l.status === "Chamada de margem" ? -l.chamadaMargem : l.diferenca,
      motivo: l.motivo ?? "Diferença a analisar",
    });
  }
  return out;
}

export interface EtapaStatus extends EtapaChecklist {
  status: StatusEtapa;
}

/** Status do checklist: meses anteriores fechados; na data-base mais recente, as conciliações dependem das exceções */
export function checklistFechamento(dataBase: string, checagens: Checagem[]): EtapaStatus[] {
  const ultimo = dataBase === IMPORTACAO_SAP.ultimoDadoDisponivel;
  const ok = (id: string) => checagens.find((c) => c.id === id)?.ok ?? true;
  const glOk = ok("gl");
  const cpOk = ok("contrapartes");
  const b3Ok = ok("b3") && ok("margem");
  return CHECKLIST_FECHAMENTO_DERIVATIVOS.map((e) => {
    let status: StatusEtapa = "Concluído";
    if (ultimo) {
      if (e.id === "gl" && !glOk) status = "Com pendência";
      if (e.id === "contrapartes" && !cpOk) status = "Com pendência";
      if (e.id === "b3" && !b3Ok) status = "Com pendência";
      if (e.id === "aprovacao" && (!glOk || !cpOk || !b3Ok)) status = "Pendente";
    }
    return { ...e, status };
  });
}

export interface FechamentoDerivativos {
  gl: LinhaConciliacaoGL[];
  contrapartes: LinhaConciliacaoContraparte[];
  b3: LinhaConciliacaoB3[];
  checagens: Checagem[];
  pendencias: Pendencia[];
  checklist: EtapaStatus[];
}

/** D05 completo para os contratos do escopo na data-base */
export function fechamentoDerivativos(contratos: ContratoDerivativo[], dataBase: string, escopo: Escopo = "todas"): FechamentoDerivativos {
  const posicoes = posicoesDerivativos(contratos, dataBase);
  const gl = conciliacaoGL(contratos, dataBase, escopo);
  const contrapartes = conciliacaoContrapartes(posicoes, dataBase);
  const b3 = conciliacaoB3(posicoes);
  const checagens = checagensIntegridade(contratos, posicoes, dataBase, gl, contrapartes, b3);
  return { gl, contrapartes, b3, checagens, pendencias: pendenciasFechamento(gl, contrapartes, b3), checklist: checklistFechamento(dataBase, checagens) };
}
