import { ArrowRight, BarChart3, FileSpreadsheet, ShieldCheck } from "lucide-react";
import { useEffect, useId, useState, type ReactNode } from "react";
import { Button } from "../components/fiori/Button";
import { DexterityLogo } from "../components/shell/DexterityLogo";
import { PRODUTOS_ACESSO, reenviarPendente, temAcesso, type ProdutoId } from "./acesso";
import { useFormularioAcesso } from "./useFormularioAcesso";

/**
 * Porta de entrada de cada demo: quem ainda não se cadastrou vê o formulário (só o e-mail é obrigatório); depois do
 * cadastro a demo abre na mesma página e na mesma rota, e as outras duas demos ficam liberadas neste navegador.
 */
export function PortaoAcesso({ produto, children }: { produto: ProdutoId; children: ReactNode }) {
  const [liberado, setLiberado] = useState(temAcesso);

  useEffect(() => {
    if (liberado) void reenviarPendente();
  }, [liberado]);

  if (liberado) return <>{children}</>;
  return <TelaCadastro produto={produto} aoLiberar={() => setLiberado(true)} />;
}

const campo =
  "w-full h-10 px-3 rounded-[0.25rem] bg-white text-sm text-text border border-[#bcc3ca] shadow-[inset_0_-1px_0_0_var(--color-field)] placeholder:text-muted hover:border-brand focus:outline-none focus:border-brand focus:shadow-[0_0_0_2px_var(--color-brand)]";

function TelaCadastro({ produto, aoLiberar }: { produto: ProdutoId; aoLiberar: () => void }) {
  const f = useFormularioAcesso(produto, aoLiberar);
  const id = useId();
  const nomeProduto = PRODUTOS_ACESSO[produto].nome;

  useEffect(() => {
    const anterior = document.title;
    document.title = `Acessar a demo | Reporting Pack – ${nomeProduto}`;
    return () => {
      document.title = anterior;
    };
  }, [nomeProduto]);

  return (
    <div className="min-h-screen bg-page text-text flex flex-col">
      <header className="bg-shell shadow-shell">
        <div className="max-w-5xl mx-auto px-4 sm:px-6 h-14 flex items-center justify-between gap-4">
          <a href="./" className="flex items-center gap-3 min-w-0" aria-label="Reporting Pack: voltar ao portal dos três produtos">
            <DexterityLogo className="h-6 w-auto shrink-0" />
            <span className="text-sm text-label truncate">Reporting Pack · {nomeProduto}</span>
          </a>
          <a href="./" className="text-sm text-link hover:underline whitespace-nowrap">
            Ver os três produtos
          </a>
        </div>
      </header>

      <main className="flex-1 flex items-center justify-center px-4 py-8 sm:py-12">
        <div className="w-full max-w-4xl grid md:grid-cols-[1fr_1.05fr] bg-white rounded-2xl shadow-fiori-lg overflow-hidden">
          <section className="p-6 sm:p-8 bg-[#f5f6f7] border-b md:border-b-0 md:border-r border-line-soft">
            <p className="text-xs font-semibold tracking-wide uppercase text-label">Demo online · SAP Fiori</p>
            <h1 className="mt-2 text-2xl font-bold leading-tight">Reporting Pack – {nomeProduto}</h1>
            <p className="mt-3 text-sm text-label leading-relaxed">
              Os relatórios do fechamento da tesouraria prontos sobre o SAP S/4HANA Treasury and Risk Management. Navegue pela demo
              completa, com data-base selecionável e exportação para Excel.
            </p>
            <ul className="mt-5 space-y-3 text-sm leading-relaxed">
              <li className="flex gap-3">
                <BarChart3 className="w-5 h-5 shrink-0 mt-0.5 text-brand" />
                <span>Todos os relatórios, o painel de KPIs e a central de alertas do produto.</span>
              </li>
              <li className="flex gap-3">
                <FileSpreadsheet className="w-5 h-5 shrink-0 mt-0.5 text-[#8b47d7]" />
                <span>Quinze fechamentos mensais para comparar, de outubro de 2025 a dezembro de 2026.</span>
              </li>
              <li className="flex gap-3">
                <ShieldCheck className="w-5 h-5 shrink-0 mt-0.5 text-positive" />
                <span>Dados fictícios do nosso ambiente de teste. Nada do que você fizer é gravado.</span>
              </li>
            </ul>
          </section>

          <section className="p-6 sm:p-8">
            <h2 className="text-lg font-bold">Cadastre seu e-mail para abrir a demo</h2>
            <p className="mt-1.5 text-sm text-label leading-relaxed">
              O acesso é liberado na hora, sem senha, e vale para as três demos neste navegador.
            </p>
            <form className="mt-5 space-y-4" onSubmit={f.enviar} noValidate>
              <div>
                <label htmlFor={`${id}-email`} className="block text-sm text-label mb-1">
                  E-mail de trabalho <span className="text-negative">*</span>
                </label>
                <input
                  id={`${id}-email`}
                  type="email"
                  name="email"
                  autoComplete="email"
                  inputMode="email"
                  required
                  autoFocus
                  placeholder="nome@empresa.com.br"
                  value={f.email}
                  onChange={(e) => f.setEmail(e.target.value)}
                  aria-invalid={f.erro ? true : undefined}
                  aria-describedby={f.erro ? `${id}-erro` : undefined}
                  className={campo}
                />
                {f.erro && (
                  <p id={`${id}-erro`} role="alert" className="mt-1.5 text-sm text-negative">
                    {f.erro}
                  </p>
                )}
              </div>
              <div className="grid sm:grid-cols-2 gap-4">
                <div>
                  <label htmlFor={`${id}-nome`} className="block text-sm text-label mb-1">
                    Nome <span className="text-muted">(opcional)</span>
                  </label>
                  <input id={`${id}-nome`} type="text" name="nome" autoComplete="name" value={f.nome} onChange={(e) => f.setNome(e.target.value)} className={campo} />
                </div>
                <div>
                  <label htmlFor={`${id}-empresa`} className="block text-sm text-label mb-1">
                    Empresa <span className="text-muted">(opcional)</span>
                  </label>
                  <input
                    id={`${id}-empresa`}
                    type="text"
                    name="empresa"
                    autoComplete="organization"
                    value={f.empresa}
                    onChange={(e) => f.setEmpresa(e.target.value)}
                    className={campo}
                  />
                </div>
              </div>
              <Button type="submit" variant="emphasized" disabled={f.enviando} className="w-full justify-center h-10" icon={<ArrowRight className="w-4 h-4" />}>
                {f.enviando ? "Liberando o acesso…" : "Abrir a demo"}
              </Button>
              <p className="text-xs text-muted leading-relaxed">
                Ao continuar, você concorda que a Dexterity entre em contato sobre o Reporting Pack. Não enviamos spam nem repassamos o seu
                e-mail a terceiros.
              </p>
            </form>
          </section>
        </div>
      </main>
    </div>
  );
}
