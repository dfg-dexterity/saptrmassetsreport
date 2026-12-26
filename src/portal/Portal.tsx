import { useEffect, useId, useRef, useState, type MouseEvent } from "react";
import { PRODUTOS_ACESSO, reenviarPendente, temAcesso, type ProdutoId } from "../shared/acesso/acesso";
import { useFormularioAcesso } from "../shared/acesso/useFormularioAcesso";
import { DexterityLogo } from "../shared/components/shell/DexterityLogo";
import { AVISO_DADOS } from "../shared/data/mercado";
import type { RelatorioBase } from "../shared/data/relatorio";
import { APLICATIVO, FAQ, FICHA, PRODUTOS, SITE, TOTAL_FECHAMENTOS, TOTAL_RELATORIOS, type ProdutoPortal } from "./conteudo";

/**
 * Portal do Reporting Pack: apresenta os três produtos (vendidos separadamente), o que cada relatório entrega, as
 * informações do aplicativo e o cadastro de e-mail que libera as demos. Usa as classes do design system do site
 * (site.css); o miolo (`ConteudoSite`) é o mesmo conteúdo publicado na página /reporting-pack do site.
 */
export function Portal() {
  const [pedido, setPedido] = useState<{ produto: ProdutoId; destino: string } | null>(null);

  useEffect(() => {
    void reenviarPendente();
  }, []);

  /** Links de demo: quem já se cadastrou segue direto; quem não, informa o e-mail antes. */
  function abrirDemo(e: MouseEvent<HTMLAnchorElement>, produto: ProdutoId) {
    if (temAcesso() || e.metaKey || e.ctrlKey || e.shiftKey || e.button !== 0) return;
    e.preventDefault();
    setPedido({ produto, destino: e.currentTarget.href });
  }

  return (
    <div className="dxt dxp">
      <nav className="dx-nav" aria-label="Principal">
        <div className="dx-wrap dx-nav__in">
          <a className="dx-brand" href={SITE} aria-label="Dexterity IT Solutions: ir para o site">
            <DexterityLogo mark="#F7F3E7" accent="#009994" />
          </a>
          <span className="rp-nav__tag">Reporting Pack</span>
          <div className="rp-nav__links">
            <a href="#produtos">Produtos</a>
            <a href="#aplicativo">O aplicativo</a>
            <a href="#acesso">Acesso às demos</a>
            <a href="#faq">FAQ</a>
            <a className="dx-btn" href={`${SITE}/contato`}>
              Falar com a gente
            </a>
          </div>
        </div>
      </nav>

      <ConteudoSite abrirDemo={abrirDemo} />

      <section className="dx-section dx-cta">
        <div className="dx-wrap">
          <div>
            <h2>Quer ver com os seus contratos?</h2>
            <p>Levantamos as suas aplicações, a sua dívida e os seus derivativos e mostramos o fechamento no SAP.</p>
          </div>
          <a className="dx-btn" href={`${SITE}/contato`}>
            Agendar uma demonstração
          </a>
        </div>
      </section>

      <footer className="rp-rodape">
        <div className="dx-wrap">
          <p>Dexterity IT Solutions · Consultoria SAP especializada em Tesouraria e Risco</p>
          <p>
            <a href={SITE}>dexterityit.com.br</a> · <a href={`${SITE}/solucoes`}>Soluções</a> · <a href={`${SITE}/contato`}>Contato</a>
          </p>
        </div>
      </footer>

      {pedido && <DialogoAcesso produto={pedido.produto} destino={pedido.destino} aoFechar={() => setPedido(null)} />}
    </div>
  );
}

type AbrirDemo = (e: MouseEvent<HTMLAnchorElement>, produto: ProdutoId) => void;

/**
 * Miolo da página: é o que o portal mostra e também o que vai para a página /reporting-pack do site (gerado por
 * `npm run site`, sem os cliques do portal: lá os botões levam direto à demo, que pede o cadastro).
 */
export function ConteudoSite({ abrirDemo }: { abrirDemo?: AbrirDemo }) {
  const demo = (id: ProdutoId) => (abrirDemo ? { onClick: (e: MouseEvent<HTMLAnchorElement>) => abrirDemo(e, id) } : {});
  return (
    <div data-site-conteudo="">
      <header className="dx-phead rp-hero">
        <div className="dx-wrap">
          <span className="dx-eyebrow">Reporting Pack · SAP S/4HANA Treasury and Risk Management</span>
          <h1>
            O fechamento da tesouraria, pronto <em>dentro do SAP</em>.
          </h1>
          <p>
            Três produtos, vendidos separadamente: Aplicações Financeiras, Captações Financeiras e Derivativos. Cada um entrega os
            relatórios do fechamento, da posição à nota explicativa, em apps no padrão SAP Fiori. Você contrata só o que a sua
            tesouraria precisa.
          </p>
          <div className="rp-acoes">
            <a className="dx-btn" href="#produtos">
              Ver os três produtos
            </a>
            <a className="dx-btn dx-btn--ghost" href="#acesso">
              Acessar as demos
            </a>
          </div>
          <dl className="rp-nums">
            <div>
              <dt>{PRODUTOS.length}</dt>
              <dd>produtos vendidos separadamente</dd>
            </div>
            <div>
              <dt>{TOTAL_RELATORIOS}</dt>
              <dd>relatórios do fechamento</dd>
            </div>
            <div>
              <dt>{TOTAL_FECHAMENTOS}</dt>
              <dd>fechamentos mensais em cada demo</dd>
            </div>
          </dl>
        </div>
      </header>

      <section className="dx-section" id="produtos">
        <div className="dx-wrap">
          <div className="dx-sec-head">
            <h2>Três produtos</h2>
            <p>Um para cada carteira da tesouraria. Contrate um, dois ou os três.</p>
          </div>
          <div className="dx-prods">
            {PRODUTOS.map((p) => (
              <article className="dx-prod rp-prod" key={p.id}>
                <div className="dx-prod__top">
                  <div className="dx-prod__route">
                    {p.escopo.map((x, i) => (
                      <span key={x}>
                        {i > 0 && <i>·</i>}
                        {x}
                      </span>
                    ))}
                  </div>
                  <span className="dx-prod__st">Demo online</span>
                </div>
                <div className="dx-prod__code">Reporting Pack · {p.ordem}</div>
                <h3>{p.nome}</h3>
                <div className="dx-prod__sub">{p.subtitulo}</div>
                <p>{p.resumo}</p>
                <ul className="dx-prod__list">
                  {p.destaques.map((d) => (
                    <li key={d}>{d}</li>
                  ))}
                </ul>
                <div className="rp-prod__pe">
                  <span className="rp-prod__num">
                    {p.relatorios.length} relatórios · {p.apoio.length} apps de apoio
                  </span>
                  <div className="rp-acoes">
                    <a className="dx-btn rp-btn--sm" href={`./${p.pagina}`} data-demo={p.id} {...demo(p.id)}>
                      Acessar a demo
                    </a>
                    <a className="dx-btn dx-btn--ghost rp-btn--sm" href={`#${p.id}`}>
                      Ver os relatórios
                    </a>
                  </div>
                </div>
              </article>
            ))}
          </div>
        </div>
      </section>

      {PRODUTOS.map((p) => (
        <Detalhe key={p.id} produto={p} demo={demo} />
      ))}

      <section className="dx-section" id="aplicativo">
        <div className="dx-wrap">
          <div className="dx-sec-head">
            <h2>O aplicativo</h2>
            <p>O que os três produtos têm em comum.</p>
          </div>
          {APLICATIVO.map((a) => (
            <div className="dx-svc" key={a.codigo}>
              <div className="dx-svc__code">{a.codigo}</div>
              <h3>{a.titulo}</h3>
              <p>{a.texto}</p>
            </div>
          ))}
          <h3 className="rp-grupo">Ficha técnica</h3>
          <dl className="rp-ficha">
            {FICHA.map((f) => (
              <div key={f.rotulo}>
                <dt>{f.rotulo}</dt>
                <dd>{f.valor}</dd>
              </div>
            ))}
          </dl>
          <div className="dx-demo">
            <p>
              <strong>Demos navegáveis, build no SAP S/4HANA em andamento.</strong> {AVISO_DADOS}
            </p>
            <a className="dx-btn" href={`${SITE}/contato`}>
              Agendar uma demonstração
            </a>
          </div>
        </div>
      </section>

      <section className="dx-section" id="acesso">
        <div className="dx-wrap">
          <div className="dx-sec-head">
            <h2>Acesso às demos</h2>
            <p>Só o e-mail. Sem senha e sem instalação.</p>
          </div>
          <div className="dx-svc">
            <div className="dx-svc__code">01 · Cadastro</div>
            <h3>Informe o e-mail</h3>
            <p>Escolha a demo e informe o seu e-mail de trabalho. Nome e empresa são opcionais.</p>
          </div>
          <div className="dx-svc">
            <div className="dx-svc__code">02 · Acesso</div>
            <h3>Liberado na hora</h3>
            <p>A demo abre em seguida, no navegador. O mesmo cadastro vale para as três demos.</p>
          </div>
          <div className="dx-svc">
            <div className="dx-svc__code">03 · Demos</div>
            <h3>Navegue à vontade</h3>
            <p>Troque a data-base, abra cada relatório, exporte para Excel. Os dados são fictícios e nada é gravado.</p>
          </div>
          <div className="rp-demos">
            {PRODUTOS.map((p) => (
              <a className="rp-demo" key={p.id} href={`./${p.pagina}`} data-demo={p.id} {...demo(p.id)}>
                <span className="rp-demo__k">Demo {p.ordem}</span>
                <span className="rp-demo__n">{p.nome}</span>
                <span className="rp-demo__go">Acessar a demo</span>
              </a>
            ))}
          </div>
        </div>
      </section>

      <section className="dx-section" id="faq">
        <div className="dx-wrap">
          <div className="dx-sec-head">
            <h2>Perguntas frequentes</h2>
            <p>Requisitos, dados, inteligência artificial, atualização e segurança. Vale para os três produtos.</p>
          </div>
          {FAQ.map((g) => (
            <div className="rp-faq" key={g.grupo}>
              <h3 className="rp-grupo">{g.grupo}</h3>
              <div className="rp-faq__itens">
                {g.itens.map((i) => (
                  <details key={i.pergunta}>
                    <summary>{i.pergunta}</summary>
                    <p>{i.resposta}</p>
                  </details>
                ))}
              </div>
            </div>
          ))}
          <div className="dx-demo">
            <p>
              <strong>Ficou alguma dúvida?</strong> Fale com quem constrói o Reporting Pack.
            </p>
            <a className="dx-btn" href={`${SITE}/contato`}>
              Falar com a gente
            </a>
          </div>
        </div>
      </section>
    </div>
  );
}

/** O que cada relatório do produto entrega */
function Detalhe({ produto: p, demo }: { produto: ProdutoPortal; demo: (id: ProdutoId) => object }) {
  const item = (r: RelatorioBase) => (
    <a className="rp-rel" key={r.id} href={`./${p.pagina}#${r.rota}`} data-demo={p.id} {...demo(p.id)}>
      <span className="rp-rel__cod">{r.codigo}</span>
      <span className="rp-rel__tit">{r.tituloCurto}</span>
      <span className="rp-rel__txt">{r.descricao}</span>
      {r.norma !== "—" && <span className="rp-rel__norma">{r.norma}</span>}
    </a>
  );
  return (
    <section className="dx-section rp-det" id={p.id}>
      <div className="dx-wrap">
        <div className="dx-sec-head">
          <div>
            <span className="dx-eyebrow">Reporting Pack · {p.ordem}</span>
            <h2>{p.nome}</h2>
          </div>
          <p>{p.cobre}.</p>
        </div>
        <h3 className="rp-grupo">O que cada relatório entrega</h3>
        <div className="rp-rels">{p.relatorios.map(item)}</div>
        <h3 className="rp-grupo">Apps de apoio</h3>
        <div className="rp-rels rp-rels--apoio">{p.apoio.map(item)}</div>
        <div className="dx-demo">
          <p>
            <strong>Demo online de {p.nome}.</strong> Cadastre o seu e-mail e navegue por todos os relatórios, com dados fictícios.
          </p>
          <a className="dx-btn" href={`./${p.pagina}`} data-demo={p.id} {...demo(p.id)}>
            Acessar a demo
          </a>
        </div>
      </div>
    </section>
  );
}

/** Cadastro de e-mail antes de abrir a demo escolhida */
function DialogoAcesso({ produto, destino, aoFechar }: { produto: ProdutoId; destino: string; aoFechar: () => void }) {
  const f = useFormularioAcesso(produto, () => window.location.assign(destino));
  const id = useId();
  const emailRef = useRef<HTMLInputElement>(null);
  const nome = PRODUTOS_ACESSO[produto].nome;

  useEffect(() => {
    emailRef.current?.focus();
    const tecla = (e: KeyboardEvent) => e.key === "Escape" && aoFechar();
    document.addEventListener("keydown", tecla);
    const rolagem = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => {
      document.removeEventListener("keydown", tecla);
      document.body.style.overflow = rolagem;
    };
  }, [aoFechar]);

  return (
    <div className="rp-dlg" onMouseDown={aoFechar}>
      <div className="rp-dlg__painel" role="dialog" aria-modal="true" aria-labelledby={`${id}-titulo`} onMouseDown={(e) => e.stopPropagation()}>
        <button type="button" className="rp-dlg__fechar" onClick={aoFechar} aria-label="Fechar">
          ×
        </button>
        <span className="dx-eyebrow">Demo online · {nome}</span>
        <h2 id={`${id}-titulo`}>Informe o e-mail e abra a demo</h2>
        <p>O acesso é liberado na hora, sem senha, e vale para as três demos neste navegador.</p>
        <form onSubmit={f.enviar} noValidate>
          <label htmlFor={`${id}-email`}>E-mail de trabalho</label>
          <input
            ref={emailRef}
            id={`${id}-email`}
            className="rp-campo"
            type="email"
            name="email"
            autoComplete="email"
            inputMode="email"
            required
            placeholder="nome@empresa.com.br"
            value={f.email}
            onChange={(e) => f.setEmail(e.target.value)}
            aria-invalid={f.erro ? true : undefined}
            aria-describedby={f.erro ? `${id}-erro` : undefined}
          />
          {f.erro && (
            <p className="rp-erro" id={`${id}-erro`} role="alert">
              {f.erro}
            </p>
          )}
          <div className="rp-dlg__dupla">
            <div>
              <label htmlFor={`${id}-nome`}>
                Nome <small>opcional</small>
              </label>
              <input id={`${id}-nome`} className="rp-campo" type="text" name="nome" autoComplete="name" value={f.nome} onChange={(e) => f.setNome(e.target.value)} />
            </div>
            <div>
              <label htmlFor={`${id}-empresa`}>
                Empresa <small>opcional</small>
              </label>
              <input
                id={`${id}-empresa`}
                className="rp-campo"
                type="text"
                name="empresa"
                autoComplete="organization"
                value={f.empresa}
                onChange={(e) => f.setEmpresa(e.target.value)}
              />
            </div>
          </div>
          <button type="submit" className="dx-btn" disabled={f.enviando}>
            {f.enviando ? "Liberando o acesso…" : "Abrir a demo"}
          </button>
          <p className="rp-dlg__nota">
            Ao continuar, você concorda que a Dexterity entre em contato sobre o Reporting Pack. Não enviamos spam nem repassamos o seu
            e-mail a terceiros.
          </p>
        </form>
      </div>
    </div>
  );
}
