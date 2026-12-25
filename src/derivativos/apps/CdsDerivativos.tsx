import { CdsCatalogo } from "../../shared/apps/CdsCatalogo";
import { MAPEAMENTOS_DERIVATIVOS, relatorioDerivativo } from "../data/catalogo";

export function CdsDerivativos() {
  return <CdsCatalogo relatorio={relatorioDerivativo("cds")} mapeamentos={MAPEAMENTOS_DERIVATIVOS} />;
}
