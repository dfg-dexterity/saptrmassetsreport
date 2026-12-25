import { Database, FileSpreadsheet, Scale } from "lucide-react";
import type { ProdutoInfo } from "../shared/context/ProdutoContext";
import { SECOES_DERIVATIVOS } from "./data/catalogo";

export const PRODUTO_DERIVATIVOS: ProdutoInfo = {
  id: "derivativos",
  nome: "Derivativos",
  descricao: "Reporting Pack de Derivativos · SAP S/4HANA Treasury and Risk Management",
  secoes: SECOES_DERIVATIVOS,
  sobre: [
    {
      icone: FileSpreadsheet,
      cor: "#0070f2",
      texto:
        "Os relatórios cobrem o fechamento da carteira de derivativos (D00 a D06): carteira, movimentação do valor justo, marcação a mercado, vencimentos, sensibilidade, conciliação e nota explicativa.",
    },
    {
      icone: Scale,
      cor: "#df1278",
      texto:
        "Valor justo por instrumento (CPC 46), classificação ativo × passivo e circulante × não circulante (CPC 26), variação no resultado ou em ORA conforme a designação do hedge (CPC 48) e análise de sensibilidade (CPC 40 (R1)).",
    },
    {
      icone: Database,
      cor: "#5d36ff",
      texto:
        "No ambiente produtivo os contratos e os dados de mercado vêm das CDS Views do SAP (IFINTRAN, IFINTRANSACTY, CTRSYMRKFVALQ, CMKTFXQUERY, CMKTREFINTQUERY), documentadas no Catálogo de CDS Views.",
    },
  ],
};
