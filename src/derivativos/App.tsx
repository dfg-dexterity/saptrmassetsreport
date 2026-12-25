import { RouterProvider } from "react-router";
import { MercadoProvider } from "../shared/context/MercadoContext";
import { ProdutoProvider } from "../shared/context/ProdutoContext";
import { useAlertasDerivativos } from "./context/useDerivativos";
import { PRODUTO_DERIVATIVOS } from "./produto";
import { router } from "./routes";

export default function App() {
  return (
    <MercadoProvider chave="dxt-derivativos-data-base-2026">
      <ProdutoProvider info={PRODUTO_DERIVATIVOS} usarAlertas={useAlertasDerivativos}>
        <RouterProvider router={router} />
      </ProdutoProvider>
    </MercadoProvider>
  );
}
