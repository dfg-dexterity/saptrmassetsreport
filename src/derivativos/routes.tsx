import { lazy, Suspense } from "react";
import { createHashRouter, createMemoryRouter, Navigate, type RouteObject } from "react-router";
import { Carregando } from "../shared/components/shell/Carregando";
import { RootLayout } from "../shared/components/shell/RootLayout";
import { EM_ARTIFACT } from "../shared/lib/ambiente";
import { D00Carteira } from "./apps/D00Carteira";
import { D01Movimentacao } from "./apps/D01Movimentacao";
import { D02MarcacaoMercado } from "./apps/D02MarcacaoMercado";
import { D03Vencimentos } from "./apps/D03Vencimentos";
import { D04Sensibilidade } from "./apps/D04Sensibilidade";
import { D05Fechamento } from "./apps/D05Fechamento";
import { D06NotaExplicativa } from "./apps/D06NotaExplicativa";
import { KpisDerivativos } from "./apps/KpisDerivativos";
import { LaunchpadDerivativos } from "./apps/LaunchpadDerivativos";
import { PremissasDerivativos } from "./apps/PremissasDerivativos";
import { RELATORIOS_DERIVATIVOS } from "./data/catalogo";

// O catálogo de CDS (≈180 KB de metadados) é carregado sob demanda
const CdsDerivativos = lazy(() => import("./apps/CdsDerivativos").then((m) => ({ default: m.CdsDerivativos })));

const rotas: RouteObject[] = [
  {
    path: "/",
    Component: RootLayout,
    children: [
      { index: true, Component: LaunchpadDerivativos },
      { path: "premissas", Component: PremissasDerivativos },
      { path: "d00-carteira", Component: D00Carteira },
      { path: "d03-vencimentos", Component: D03Vencimentos },
      { path: "d01-movimentacao", Component: D01Movimentacao },
      { path: "d02-marcacao-a-mercado", Component: D02MarcacaoMercado },
      { path: "kpis", Component: KpisDerivativos },
      { path: "d04-sensibilidade", Component: D04Sensibilidade },
      { path: "d05-fechamento", Component: D05Fechamento },
      { path: "d06-nota-explicativa", Component: D06NotaExplicativa },
      {
        path: "cds",
        element: (
          <Suspense fallback={<Carregando />}>
            <CdsDerivativos />
          </Suspense>
        ),
      },
      { path: "*", element: <Navigate to="/" replace /> },
    ],
  },
];

/** Rota inicial a partir de uma âncora simples (ex.: …#d04-sensibilidade), único formato que o viewer repassa. */
function rotaInicial(): string {
  try {
    const token = window.location.hash.replace(/^#\/?/, "");
    return RELATORIOS_DERIVATIVOS.some((r) => r.rota === `/${token}`) ? `/${token}` : "/";
  } catch {
    return "/";
  }
}

export const router = EM_ARTIFACT ? createMemoryRouter(rotas, { initialEntries: [rotaInicial()] }) : createHashRouter(rotas);
