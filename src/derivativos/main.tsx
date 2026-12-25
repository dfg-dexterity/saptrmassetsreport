import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import { PortaoAcesso } from "../shared/acesso/PortaoAcesso";
import App from "./App";
import "../styles/index.css";

createRoot(document.getElementById("root")!).render(
  <StrictMode>
    <PortaoAcesso produto="derivativos">
      <App />
    </PortaoAcesso>
  </StrictMode>,
);
