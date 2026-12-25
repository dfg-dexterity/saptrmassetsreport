import clsx from "clsx";
import type { ReactNode } from "react";
import { FilterField, Select } from "../../shared/components/fiori/Inputs";
import { fmtNum, plural } from "../../shared/lib/format";
import { ESCOPOS, type Escopo } from "../context/useDerivativos";
import { COR_TIPO, type ContratoDerivativo } from "../data/contratos";

/** Peças comuns às páginas D00 a D06: filtros, valores com sinal e identificação do contrato */

export const TODOS = "__todos";
export const tooltipStyle = { borderRadius: 8, border: "1px solid #d9d9d9", fontFamily: "72, Arial", fontSize: 12 };
export const legendStyle = { fontSize: 12, fontFamily: "72, Arial" };
export const CORES_POSICAO = { ativo: "#30914c", passivo: "#f53232", neutro: "#758ca4" };

export const nomeEscopo = (e: Escopo) => ESCOPOS.find((x) => x.value === e)?.label ?? "";
export const somar = <T,>(xs: T[], fn: (x: T) => number) => xs.reduce((s, x) => s + fn(x), 0);

/** Prazo compacto: dias até 1 ano, depois anos */
export function fmtPrazo(dias: number): string {
  return dias <= 365 ? plural(dias, "dia", "dias") : `${(dias / 365).toLocaleString("pt-BR", { minimumFractionDigits: 1, maximumFractionDigits: 1 })} anos`;
}

/** Valor em reais com sinal: negativo (passivo, perda ou saída) em vermelho; zero como traço */
export function Valor({ v, forte }: { v: number; forte?: boolean }) {
  return <span className={clsx("tabular", v <= -0.5 && "text-negative", forte && "font-bold")}>{fmtNum(v, { dash: true })}</span>;
}

/** Barra de filtros da página (sap.ui.comp.FilterBar) */
export function BarraFiltros({ children, resumo, onLimpar }: { children: ReactNode; resumo?: string; onLimpar?: () => void }) {
  return (
    <div className="bg-white rounded-[var(--radius-card)] shadow-fiori px-4 py-3 no-print">
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3 items-end">{children}</div>
      {resumo && (
        <div className="flex flex-wrap items-center justify-between gap-x-3 gap-y-1 mt-2 text-[13px]">
          <span className="text-label">{resumo}</span>
          {onLimpar && (
            <button type="button" className="text-link font-semibold hover:underline" onClick={onLimpar}>
              Limpar filtros
            </button>
          )}
        </div>
      )}
    </div>
  );
}

export function FiltroEmpresa({ value, onChange }: { value: Escopo; onChange: (v: Escopo) => void }) {
  return (
    <FilterField label="Empresa">
      <Select value={value} onChange={onChange} options={ESCOPOS} />
    </FilterField>
  );
}

/** Contrato na primeira coluna das tabelas: marcador do tipo, código e contraparte */
export function CelulaContrato({ c, sub }: { c: ContratoDerivativo; sub?: ReactNode }) {
  return (
    <div className="min-w-[8.5rem]">
      <div className="flex items-center gap-1.5 whitespace-nowrap">
        <span className="w-2 h-2 rounded-full shrink-0" style={{ backgroundColor: COR_TIPO[c.tipo] }} />
        <span className="font-semibold">{c.id}</span>
      </div>
      <div className="text-xs text-label mt-0.5">{sub ?? c.contraparte}</div>
    </div>
  );
}

/** Linha "rótulo … valor" de quadros e memórias de cálculo */
export function LinhaDado({ rotulo, detalhe, valor, forte }: { rotulo: ReactNode; detalhe?: ReactNode; valor: ReactNode; forte?: boolean }) {
  return (
    <div className={clsx("flex items-start justify-between gap-4 py-1.5 border-b border-line-soft last:border-b-0 text-sm", forte && "font-bold")}>
      <dt className="min-w-0">
        {rotulo}
        {detalhe && <span className="block text-xs text-label font-normal leading-snug">{detalhe}</span>}
      </dt>
      <dd className="tabular whitespace-nowrap text-right">{valor}</dd>
    </div>
  );
}
