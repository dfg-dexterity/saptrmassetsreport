import { useState, type FormEvent } from "react";
import { emailValido, registrarAcesso, type ProdutoId } from "./acesso";

/** Estado do formulário de cadastro (usado pela tela de acesso das demos e pelo portal). */
export function useFormularioAcesso(produto: ProdutoId, aoLiberar: () => void) {
  const [email, setEmail] = useState("");
  const [nome, setNome] = useState("");
  const [empresa, setEmpresa] = useState("");
  const [erro, setErro] = useState<string | null>(null);
  const [enviando, setEnviando] = useState(false);

  async function enviar(e: FormEvent) {
    e.preventDefault();
    if (enviando) return;
    if (!emailValido(email)) {
      setErro("Informe um e-mail válido, por exemplo nome@empresa.com.br.");
      return;
    }
    setErro(null);
    setEnviando(true);
    try {
      await registrarAcesso({ email, nome, empresa }, produto);
      aoLiberar();
    } catch (ex) {
      setErro(ex instanceof Error ? ex.message : "Não foi possível concluir o cadastro. Tente de novo.");
      setEnviando(false);
    }
  }

  return { email, setEmail, nome, setNome, empresa, setEmpresa, erro, enviando, enviar };
}
