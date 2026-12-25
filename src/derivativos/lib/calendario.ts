import { addMonths, businessDays, endOfMonth, fromDay, isBusinessDay, toDay } from "../../shared/lib/dates";

/**
 * Calendário dos derivativos (calendário BR/ANBIMA de `shared/lib/dates`).
 *
 * As séries importadas do SAP são mensais (PTAX de venda do último dia útil de cada mês); por isso os vencimentos e os
 * fixings da carteira caem sempre no último dia útil do mês e são liquidados pela PTAX de fechamento daquele mês.
 */

/** Último dia útil do mês `mes` (AAAA-MM) */
export function ultimoDiaUtilDoMes(mes: string): string {
  const [y, m] = mes.split("-").map(Number);
  let d = toDay(endOfMonth(y, m));
  while (!isBusinessDay(d)) d--;
  return fromDay(d);
}

const cacheDiasUteis = new Map<string, number>();

/** Dias úteis no intervalo [de, ate) – com cache, pois o motor consulta os mesmos intervalos muitas vezes */
export function diasUteis(de: string, ate: string): number {
  if (ate <= de) return 0;
  const k = `${de}|${ate}`;
  let n = cacheDiasUteis.get(k);
  if (n === undefined) {
    n = businessDays(de, ate);
    cacheDiasUteis.set(k, n);
  }
  return n;
}

/** Fim do mês (dia de calendário) do mês de `iso` */
export function fimDoMes(iso: string): string {
  return endOfMonth(Number(iso.slice(0, 4)), Number(iso.slice(5, 7)));
}

/** Fins de mês (dias de calendário) posteriores a `inicio` e até `fim`, em ordem cronológica; inclui `fim` se não for fim de mês */
export function finsDeMesEntre(inicio: string, fim: string): string[] {
  const out: string[] = [];
  let m = fimDoMes(inicio);
  if (m <= inicio) m = fimDoMes(addMonths(`${inicio.slice(0, 7)}-01`, 1));
  while (m <= fim) {
    out.push(m);
    m = fimDoMes(addMonths(`${m.slice(0, 7)}-01`, 1));
  }
  if (out[out.length - 1] !== fim && fim > inicio) out.push(fim);
  return out;
}
