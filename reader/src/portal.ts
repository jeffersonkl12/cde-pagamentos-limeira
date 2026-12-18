// Modo portal: o leitor aberto pela Área do cliente ou pela área interna da Limeira (?portal=1).
//
// O portal entrega os IFC da revisão, quem está usando, as notas da etapa e se essa pessoa pode criar nota.
// Todas as regras continuam no portal: o leitor só mostra e pede. Uma nota nova vai para o portal, que confere
// quem pode criá-la e em que revisão, grava pelo mesmo caminho do visualizador e devolve a resposta.
// No computador e no tablet as notas do modelo ficam só aqui: responder, atender na próxima revisão (Limeira),
// encerrar e comparar também são pedidos ao portal, que confere com a mesma regra da lista da página (acoesNota)
// e grava pelo mesmo caminho. Os botões aparecem conforme `acoes` de cada nota, que vem do portal.
// Neste modo não há arquivos locais, importação/exportação BCF nem notas guardadas no navegador.
// Cada arquivo de `abrir` chega em `dados` (bytes) ou em `url` (o leitor baixa pela mesma origem, com o cookie de sessão):
// `/api/v1/files/<id>?ver=1` para o IFC e `/api/v1/files/<id>/fragments` para o `.frag` convertido pelo servidor.
// Um `nome` terminado em `.frag` abre direto, sem converter o IFC no navegador (modelos grandes).
//
// Mensagens (window.postMessage, sempre com { cde: "leitor" }):
//   leitor → portal: pronto · atualizar · criar-nota {pedido, titulo, obs, tipoNota, foto, vista, guids, rotulo, camadas, corte}
//                    acao-nota {pedido, id, acao: responder | atender | encerrar | comparou, texto}
//                    abrir-revisao {cod, irPara, comparar} (comparar a nota na revisão que a atendeu)
//                    tarefa-feita {miniatura, fotos} (moldura invisível, quando o portal pediu imagens)
//                    janela-propria {vista, guids} · fechar
//   portal → leitor: abrir {titulo, subtitulo, usuario, arquivos[{nome, rotulo, dados | url}], nota, notas, irPara, foco, acao, comparar,
//                          vista, guids, janela}  (foco "notas": abre a lista; acao "responder": abre a resposta da nota irPara)
//                    notas {nota, notas} · resposta {pedido, ok, mensagem} · vista? (o leitor responde com janela-propria)
// Dentro do portal (moldura), a barra escura do portal tem o título, "Abrir em janela própria" e o fechar;
// na janela própria, o cabeçalho do leitor mostra o projeto, quem está usando e "Fechar janela".
import type { Visualizador } from "./visualizador";

const params = new URLSearchParams(location.search);
export const MODO_PORTAL = params.has("portal");

interface Vista {
  pos: number[];
  alvo: number[];
  up?: number[];
  fov?: number;
}

interface NotaPortal {
  id: string;
  titulo: string;
  tipo: string;
  tipoNome: string;
  status: string;
  encerrada: boolean;
  autor: string;
  data: string;
  rev: string;
  obs: string;
  elemento: string;
  foto: string | null;
  vista: Vista | null;
  guids: string[];
  /** disciplina (rótulo do modelo) -> 0 a 100; ausente = 100. As camadas do visualizador do portal na nota. */
  camadas: Record<string, number>;
  /** plano de corte da nota: n·x + c ≥ 0 fica visível (coordenadas do projeto) */
  corte?: { n: number[]; c: number } | null;
  respostas: { autor: string; data: string; texto: string; voce?: boolean }[];
  /** revisão que atendeu a nota (só nas atendidas) */
  atendidaEm?: string;
  /** prazo da nota em andamento (dd/mm/aaaa) */
  prazo?: string;
  /** a nota aguarda você (a mesma conta do "aguardam você" do cartão do modelo) */
  suaVez?: boolean;
  /** o que você pode fazer nesta nota — decidido pelo portal */
  acoes?: { responder: boolean; atender: boolean; encerrar: boolean; comparar: boolean };
}

interface Permissao {
  pode: boolean;
  motivo: string;
  ajuda: string;
  tipos: { id: string; nome: string }[];
  padrao: string;
  /** área interna da Limeira (rótulos da resposta) */
  limeira?: boolean;
  /** revisão aberta no leitor */
  rev?: string;
}

/** Trabalho em segundo plano (moldura invisível): o portal pede imagens do modelo real. */
interface Tarefa {
  /** imagem da revisão (vista 3D inteira) */
  miniatura?: boolean;
  /** fotografias de vistas de notas, devolvidas por id */
  vistas?: { id: string; vista: Vista | null; guids: string[]; camadas: Record<string, number>; corte?: { n: number[]; c: number } | null }[];
}

interface Abrir {
  titulo: string;
  subtitulo: string;
  usuario: string;
  /** Cada arquivo chega em `dados` ou em `url` (o leitor baixa, sem o portal segurar centenas de MB). */
  arquivos: { nome: string; rotulo?: string; dados?: ArrayBuffer; url?: string }[];
  nota: Permissao;
  notas: NotaPortal[];
  irPara?: string | null;
  foco?: string | null;
  acao?: string | null;
  comparar?: boolean;
  vista?: Vista | null;
  guids?: string[];
  janela: boolean;
  tarefa?: Tarefa;
}

interface Ajuda {
  avisar: (msg: string, erro?: boolean) => void;
  progresso: (titulo: string | null, fracao?: number, detalhe?: string) => void;
  aoMudarSelecao: (f: (qtd: number) => void) => void;
  renderizarModelos: () => void;
}

/** Só arquivos do servidor do portal: o IFC (`?ver=1`) ou o `.frag` já convertido pelo servidor. */
const URL_ARQUIVO = /^\/api\/v1\/files\/[0-9a-f-]{36}(\/fragments|\?ver=1)?$/;

/** Baixa um arquivo do servidor, avisando o andamento quando o tamanho é conhecido. */
async function baixarArquivo(url: string, aoProgredir: (fracao: number) => void): Promise<Uint8Array<ArrayBuffer>> {
  const resposta = await fetch(url, { credentials: "same-origin" });
  if (!resposta.ok) throw new Error(`o servidor respondeu ${resposta.status}`);
  const total = Number(resposta.headers.get("Content-Length") ?? 0);
  if (!resposta.body) return new Uint8Array(await resposta.arrayBuffer());
  const leitor = resposta.body.getReader();
  const partes: Uint8Array[] = [];
  let lidos = 0;
  for (;;) {
    const { done, value } = await leitor.read();
    if (done) break;
    partes.push(value);
    lidos += value.byteLength;
    if (total > 0) aoProgredir(Math.min(1, lidos / total));
  }
  const inteiro = new Uint8Array(lidos);
  let posicao = 0;
  for (const parte of partes) {
    inteiro.set(parte, posicao);
    posicao += parte.byteLength;
  }
  return inteiro;
}

const $ = <T extends HTMLElement = HTMLElement>(id: string) => document.getElementById(id) as T;

/** Imagem só de fonte conhecida: dado de imagem, arquivo do servidor ou blob local (nada vira atributo livre). */
function imgOk(u: unknown): string {
  return typeof u === "string" &&
    (/^data:image\/(png|jpe?g|webp);base64,[A-Za-z0-9+/=]+$/.test(u) || /^\/api\/v1\/files\/[0-9a-f-]{36}(\?[\w=&]*)?$/.test(u))
    ? u
    : "";
}

function esc(v: unknown): string {
  return String(v ?? "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

export function iniciarPortal(v: Visualizador, ui: Ajuda) {
  const emMoldura = window.parent !== window;
  const host: Window | null = emMoldura ? window.parent : window.opener;
  const origemHost = params.get("origem") || location.origin;

  function enviar(tipo: string, dados: Record<string, unknown> = {}) {
    if (!host || (host as Window).closed) {
      ui.avisar("A página do portal foi fechada. Abra o leitor de novo pelo projeto.", true);
      return false;
    }
    host.postMessage({ ...dados, cde: "leitor", tipo }, origemHost);
    return true;
  }

  // pedidos com resposta (criar nota)
  let seq = 0;
  const pendentes = new Map<number, (r: { ok: boolean; mensagem: string }) => void>();
  function pedir(tipo: string, dados: Record<string, unknown>) {
    return new Promise<{ ok: boolean; mensagem: string }>((resolve) => {
      const pedido = ++seq;
      const t = window.setTimeout(() => {
        pendentes.delete(pedido);
        resolve({ ok: false, mensagem: "O portal não respondeu. Confira se a página do projeto continua aberta." });
      }, 20000);
      pendentes.set(pedido, (r) => {
        window.clearTimeout(t);
        resolve(r);
      });
      if (!enviar(tipo, { pedido, ...dados })) {
        window.clearTimeout(t);
        pendentes.delete(pedido);
        resolve({ ok: false, mensagem: "A página do portal foi fechada." });
      }
    });
  }

  // ---------------------------------------------------------------- interface
  document.body.classList.add("modo-portal");
  if (!emMoldura) document.body.classList.add("modo-janela");
  document.title = "Leitor IFC · Limeira Engenharia";
  $("vazio").innerHTML = `<div><strong>Recebendo o modelo do portal…</strong><span>Os IFC da revisão abrem aqui, com as notas da etapa.</span></div>`;

  const cab = document.createElement("div");
  cab.className = "portal-cab";
  cab.innerHTML = `<span id="pt-usuario" class="pt-usuario"></span>
    ${emMoldura ? "" : `<button id="pt-fechar" title="Fechar esta janela">Fechar janela</button>`}`;
  document.querySelector(".barra")!.appendChild(cab);

  $("dir").innerHTML = `
    <div class="cabecalho-notas">
      <h2>Notas da etapa <span id="qtd-notas" class="contador">0</span></h2>
      <button id="pn-nova" class="primario pequeno">+ Nova nota</button>
    </div>
    <p id="pn-ajuda" class="nota-ajuda pn-ajuda"></p>
    <form id="pn-form" class="form-nota" hidden>
      <input id="pn-titulo" type="text" placeholder="Título da nota" maxlength="120" required />
      <div id="pn-tipos" class="pn-tipos" role="radiogroup" aria-label="Tipo da nota"></div>
      <textarea id="pn-obs" rows="3" placeholder="Observações (opcional)"></textarea>
      <label class="check">
        <input id="pn-vincular" type="checkbox" checked />
        <span id="pn-vincular-texto">Vincular elementos selecionados</span>
      </label>
      <p class="nota-ajuda">A câmera atual e uma captura da tela vão junto com a nota.</p>
      <div class="botoes">
        <button type="button" id="pn-cancelar">Cancelar</button>
        <button type="submit" class="primario" id="pn-salvar">Salvar nota</button>
      </div>
    </form>
    <div id="pn-lista-area">
      <div class="filtros">
        <select id="pn-filtro" aria-label="Filtrar por situação"></select>
        <input id="pn-busca" type="search" placeholder="Buscar nas notas" />
      </div>
      <ul id="pn-lista" class="lista-notas"></ul>
      <p id="pn-vazio" class="vazio-texto">Nenhuma nota nesta etapa.</p>
    </div>
    <div id="pn-detalhe" class="detalhe" hidden></div>
    <footer class="rodape-notas pn-rodape">Aprovar a etapa e pedir ajustes ficam na página do projeto, no portal.</footer>`;

  // ---------------------------------------------------------------- estado
  let perm: Permissao = { pode: false, motivo: "Aguardando o portal.", ajuda: "", tipos: [], padrao: "" };
  let lista: NotaPortal[] = [];
  let aberta: string | null = null;
  let filtro = "";
  let busca = "";
  /** nota com a resposta aberta e o texto digitado (sobrevive às atualizações vindas do portal) */
  let respondendo: string | null = null;
  let rascunho = "";
  let ocupado = false;
  const SUA_VEZ = "__vez";

  function aplicarPermissao() {
    const bt = $<HTMLButtonElement>("pn-nova");
    bt.setAttribute("aria-disabled", String(!perm.pode));
    bt.title = perm.pode ? "Grava a vista atual com o seu comentário" : perm.motivo;
    $("pn-ajuda").textContent = perm.pode ? perm.ajuda : perm.motivo;
    $("pn-tipos").innerHTML = perm.tipos
      .map(
        (t) =>
          `<label class="chip-check"><input type="radio" name="pn-tipo" value="${esc(t.id)}" ${t.id === perm.padrao ? "checked" : ""} /><span>${esc(t.nome)}</span></label>`,
      )
      .join("");
    if (!perm.pode) $("pn-form").hidden = true;
  }

  function vincularTexto(qtd: number) {
    const chk = $<HTMLInputElement>("pn-vincular");
    $("pn-vincular-texto").textContent =
      qtd > 0 ? `Vincular ${qtd} elemento(s) selecionado(s)` : "Nenhum elemento selecionado — a nota vale para a vista inteira";
    chk.disabled = qtd === 0;
    if (qtd === 0) chk.checked = false;
  }
  let qtdSelecao = 0;
  ui.aoMudarSelecao((qtd) => {
    qtdSelecao = qtd;
    vincularTexto(qtd);
  });

  // ---------------------------------------------------------------- lista e detalhe
  function renderizarLista() {
    $("qtd-notas").textContent = String(lista.length);
    const situacoes = [...new Set(lista.map((n) => n.status))];
    const vez = lista.filter((n) => n.suaVez).length;
    if (filtro && !(filtro === SUA_VEZ ? vez : situacoes.includes(filtro))) filtro = "";
    $("pn-filtro").innerHTML =
      `<option value="">Todas as situações</option>` +
      (vez ? `<option value="${SUA_VEZ}" ${filtro === SUA_VEZ ? "selected" : ""}>Aguardam você (${vez})</option>` : "") +
      situacoes.map((s) => `<option value="${esc(s)}" ${s === filtro ? "selected" : ""}>${esc(s)}</option>`).join("");
    const termo = busca.toLowerCase();
    const visiveis = lista.filter(
      (n) =>
        (!filtro || (filtro === SUA_VEZ ? !!n.suaVez : n.status === filtro)) &&
        (!termo || [n.id, n.titulo, n.obs, n.autor, n.elemento, n.tipoNome, ...n.respostas.map((r) => r.texto)].join(" ").toLowerCase().includes(termo)),
    );
    $("pn-vazio").hidden = lista.length > 0;
    $("pn-lista").innerHTML = visiveis.length
      ? visiveis
          .map(
            (n) => `
      <li class="cartao-nota ${n.encerrada ? "pn-enc" : ""}" tabindex="0" role="button" aria-label="Abrir a nota ${esc(n.id)}: ${esc(n.titulo)}" data-id="${esc(n.id)}">
        ${imgOk(n.foto) ? `<img class="miniatura" src="${imgOk(n.foto)}" alt="" />` : `<div class="miniatura sem">${n.vista ? "sem imagem" : "sem vista"}</div>`}
        <div class="cartao-corpo">
          <div class="cartao-titulo" title="${esc(n.titulo)}">${esc(n.titulo)}</div>
          <div class="cartao-meta">${n.suaVez ? `<span class="pn-vez">Sua vez</span>` : ""}<span class="tag pn-tipo-${esc(n.tipo)}">${esc(n.tipoNome)}</span><span class="pn-status">${esc(n.status)}</span></div>
          <div class="cartao-rodape">${esc(n.id)} · ${esc(n.autor)} · ${esc(n.data)} · ${esc(n.rev)}</div>
        </div>
      </li>`,
          )
          .join("")
      : lista.length
        ? `<li class="vazio-texto">Nenhuma nota com esse filtro.</li>`
        : "";
  }

  function renderizarDetalhe() {
    const n = lista.find((x) => x.id === aberta);
    if (!n) return fecharDetalhe();
    // uma atualização do portal redesenha o detalhe: a resposta em digitação mantém o foco e o cursor
    const ativo = document.activeElement as HTMLTextAreaElement | null;
    const cursor = ativo?.id === "pn-resp-txt" ? [ativo.selectionStart, ativo.selectionEnd] : null;
    $("pn-detalhe").innerHTML = `
      <div class="detalhe-topo">
        <button class="icone" data-acao="voltar">← Notas</button>
        <span class="tag pn-tipo-${esc(n.tipo)}">${esc(n.tipoNome)}</span>
      </div>
      <div class="pn-titulo">${esc(n.titulo)}</div>
      <div class="info-autor">${esc(n.id)} · ${esc(n.autor)} · ${esc(n.data)} · revisão ${esc(n.rev)}</div>
      <div class="pn-status-linha">${n.suaVez ? `<span class="pn-vez">Sua vez</span> ` : ""}${esc(n.status)}${n.prazo ? ` · prazo ${esc(n.prazo)}` : ""}</div>
      ${imgOk(n.foto) ? `<img class="captura" src="${imgOk(n.foto)}" alt="Fotografia da vista da nota" data-acao="ampliar" />` : ""}
      <div class="acoes-nota">
        <button class="primario pequeno" data-acao="ir" ${n.vista || n.guids.length ? "" : "disabled"}>Ir para a vista</button>
        <button class="pequeno" data-acao="isolar" ${n.guids.length ? "" : "disabled"}>Isolar elementos</button>
        <button class="pequeno" data-acao="mostrar">Mostrar tudo</button>
      </div>
      <div class="info-elementos">${n.elemento ? esc(n.elemento) : n.guids.length ? `${n.guids.length} elemento(s) vinculado(s).` : "Nenhum elemento vinculado — a nota vale para a vista."}</div>
      ${n.obs ? `<p class="pn-obs">${esc(n.obs)}</p>` : ""}
      ${
        n.respostas.length
          ? `<div class="titulo-secao">Respostas (${n.respostas.length})</div><ul class="comentarios">${n.respostas
              .map((r) => `<li class="comentario"><div class="comentario-cab"><span>${esc(r.autor)}${r.voce ? " (você)" : ""} · ${esc(r.data)}</span></div><p>${esc(r.texto)}</p></li>`)
              .join("")}</ul>`
          : ""
      }
      ${acoesHTML(n)}`;
    const txt = document.getElementById("pn-resp-txt") as HTMLTextAreaElement | null;
    if (txt) txt.value = rascunho;
    if (txt && cursor) {
      txt.focus();
      txt.setSelectionRange(cursor[0], cursor[1]);
    }
  }

  // ---------------------------------------------------------------- responder, atender, encerrar, comparar
  // O leitor só mostra o que o portal permitiu (n.acoes) e pede; o portal confere de novo e grava.
  const alvoComparacao = (n: NotaPortal) => (perm.rev && perm.rev !== n.rev ? perm.rev : n.atendidaEm || "");
  function acoesHTML(n: NotaPortal) {
    const a = n.acoes;
    if (!a || !(a.responder || a.atender || a.encerrar || a.comparar)) return "";
    const resp = respondendo === n.id && a.responder;
    const dis = ocupado ? "disabled" : "";
    return `<div class="titulo-secao">Ações</div>
      <div class="acoes-nota pn-acoes">
        ${a.responder && !resp ? `<button class="primario pequeno" data-acao="responder" ${dis}>Responder</button>` : ""}
        ${a.atender && !resp ? `<button class="pequeno" data-acao="atender" ${dis}>Atender na próxima revisão</button>` : ""}
        ${a.encerrar ? `<button class="pequeno" data-acao="encerrar" ${dis}>Encerrar nota</button>` : ""}
        ${a.comparar && alvoComparacao(n) ? `<button class="pequeno" data-acao="comparar" ${dis}>Comparar ${esc(n.rev)} × ${esc(alvoComparacao(n))}</button>` : ""}
      </div>
      ${
        resp
          ? `<form id="pn-resp" class="form-nota pn-resp">
        <label for="pn-resp-txt">${perm.limeira ? "Resposta da Limeira" : "Sua resposta"}</label>
        <textarea id="pn-resp-txt" rows="3" maxlength="4000"></textarea>
        <p id="pn-resp-erro" class="pn-erro" hidden>Escreva a resposta.</p>
        <div class="botoes">
          <button type="button" data-acao="cancelar-resposta">Cancelar</button>
          ${a.atender ? `<button type="button" data-acao="atender" ${dis}>Atender na próxima revisão</button>` : ""}
          <button type="submit" class="primario" ${dis}>${perm.limeira ? "Enviar ao cliente" : "Enviar resposta"}</button>
        </div>
      </form>`
          : ""
      }`;
  }

  function iniciarResposta(id: string) {
    const n = lista.find((x) => x.id === id);
    if (!n?.acoes?.responder) {
      if (n) ui.avisar("Esta nota não aguarda uma resposta sua agora.");
      return;
    }
    if (respondendo !== id) rascunho = "";
    respondendo = id;
    renderizarDetalhe();
    window.focus();
    document.getElementById("pn-resp-txt")?.focus();
  }

  async function acaoNota(n: NotaPortal, acao: string, texto = "") {
    if (ocupado) return;
    ocupado = true;
    renderizarDetalhe();
    try {
      const r = await pedir("acao-nota", { id: n.id, acao, texto });
      ui.avisar(r.mensagem, !r.ok);
      if (r.ok && (acao === "responder" || acao === "atender")) {
        respondendo = null;
        rascunho = "";
      }
    } finally {
      ocupado = false;
      if (aberta === n.id) renderizarDetalhe();
    }
  }

  /** Antes × agora: a fotografia da nota e a mesma vista, fotografada agora no modelo aberto. */
  async function comparar(n: NotaPortal) {
    const alvoRev = perm.rev && perm.rev !== n.rev ? perm.rev : "";
    if (!alvoRev) {
      // o modelo aberto é o da própria nota: o portal reabre o leitor na revisão que a atendeu
      if (!n.atendidaEm) return;
      ui.avisar(`Abrindo a revisão ${n.atendidaEm} para comparar…`);
      enviar("abrir-revisao", { cod: n.atendidaEm, irPara: n.id, comparar: true });
      return;
    }
    document.querySelector(".pn-cmp")?.remove();
    const a = n.acoes || { responder: false, atender: false, encerrar: false, comparar: false };
    const ultima = n.respostas[n.respostas.length - 1];
    const caixa = document.createElement("div");
    caixa.className = "pn-cmp";
    caixa.setAttribute("role", "dialog");
    caixa.setAttribute("aria-modal", "true");
    caixa.setAttribute("aria-label", `Comparar a nota ${n.id}`);
    caixa.innerHTML = `<div class="pn-cmp-caixa">
      <div class="pn-cmp-cab"><b>${esc(n.id)} — ${esc(n.rev)} × ${esc(alvoRev)}</b><button class="icone" data-cmp="fechar" aria-label="Fechar">✕</button></div>
      <p class="pn-cmp-tit">${esc(n.titulo)}</p>
      <div class="pn-cmp-fig">
        <figure>${imgOk(n.foto) ? `<img src="${imgOk(n.foto)}" alt="Vista da nota na revisão ${esc(n.rev)}" />` : `<div class="pn-cmp-ger">Sem imagem</div>`}
          <figcaption><b>Revisão ${esc(n.rev)}</b> — quando a nota foi feita (${esc(n.data)})</figcaption></figure>
        <figure><div class="pn-cmp-ger" id="pn-cmp-dep">Gerando a mesma vista…</div>
          <figcaption><b>Revisão ${esc(alvoRev)}</b> — ${alvoRev === n.atendidaEm ? "atendida" : "aberta agora"}</figcaption></figure>
      </div>
      ${ultima ? `<div class="comentario"><div class="comentario-cab"><span>${esc(ultima.autor)} · ${esc(ultima.data)}</span></div><p>${esc(ultima.texto)}</p></div>` : ""}
      <div class="botoes">
        ${a.responder ? `<button data-cmp="responder">Responder</button>` : ""}
        ${a.encerrar ? `<button data-cmp="encerrar">Encerrar nota</button>` : ""}
        <button class="primario" data-cmp="fechar">Voltar ao modelo</button>
      </div></div>`;
    caixa.addEventListener("click", async (e) => {
      const b = (e.target as HTMLElement).closest<HTMLElement>("[data-cmp]");
      if (!b && e.target !== caixa) return;
      caixa.remove();
      const op = b?.dataset.cmp;
      if (op === "responder") iniciarResposta(n.id);
      if (op === "encerrar") await acaoNota(n, "encerrar");
    });
    document.body.appendChild(caixa);
    (caixa.querySelector('[data-cmp="fechar"]') as HTMLElement | null)?.focus();
    void pedir("acao-nota", { id: n.id, acao: "comparou" });
    let img: string | null = null;
    try {
      await irPara(n);
      await v.estabilizar();
      img = await v.capturaDoQuadro(1280, "image/png");
    } catch (erro) {
      console.error(erro);
    }
    const dep = document.getElementById("pn-cmp-dep");
    if (dep) dep.outerHTML = img ? `<img src="${img}" alt="Mesma vista na revisão ${esc(alvoRev)}" />` : `<div class="pn-cmp-ger">Não foi possível gerar a vista.</div>`;
  }

  /** Lista de notas à vista: no tablet em pé (gaveta) abre a gaveta das notas. */
  function mostrarPainelNotas() {
    if (!matchMedia("(max-width: 900px)").matches) return;
    document.body.classList.add("ver-dir");
    document.body.classList.remove("ver-esq");
    document.getElementById("bt-painel-dir")?.setAttribute("aria-pressed", "true");
    document.getElementById("bt-painel-esq")?.setAttribute("aria-pressed", "false");
  }

  function fecharDetalhe() {
    aberta = null;
    respondendo = null;
    rascunho = "";
    $("pn-detalhe").hidden = true;
    $("pn-lista-area").hidden = false;
    renderizarLista();
  }

  /** Visibilidade e transparência de cada modelo (disciplina) como na nota; sem informação, tudo opaco e visível. */
  let camadasAtivas: Record<string, number> = {};
  async function aplicarCamadas(camadas: Record<string, number>) {
    camadasAtivas = camadas;
    for (const [id, m] of v.fragments.list) {
      const rotulo = (m.object.userData.rotulo as string) ?? id;
      const valor = camadas[rotulo] ?? 100;
      await v.definirVisibilidadeModelo(id, valor > 0);
      await v.definirOpacidadeModelo(id, valor > 0 ? valor / 100 : 1);
      const chk = document.querySelector<HTMLInputElement>(`#lista-modelos li[data-id="${CSS.escape(id)}"] input[data-acao="visivel"]`);
      if (chk) chk.checked = valor > 0;
    }
  }
  // o Highlighter devolve a opacidade original ao trocar a seleção: a transparência da nota volta logo depois
  async function reaplicarTransparencia() {
    for (const [id, m] of v.fragments.list) {
      const valor = camadasAtivas[(m.object.userData.rotulo as string) ?? id] ?? 100;
      if (valor > 0 && valor < 100) await v.definirOpacidadeModelo(id, valor / 100);
    }
  }
  const depoisDaSelecao = () => {
    if (Object.values(camadasAtivas).some((x) => x > 0 && x < 100)) setTimeout(reaplicarTransparencia, 0);
  };
  v.highlighter.events.select.onHighlight.add(depoisDaSelecao);
  v.highlighter.events.select.onClear.add(depoisDaSelecao);

  /** Camadas atuais para gravar na nota: os modelos ocultos (0); os visíveis não entram. */
  function camadasAtuais() {
    const out: Record<string, number> = {};
    for (const li of document.querySelectorAll<HTMLElement>("#lista-modelos li")) {
      const chk = li.querySelector<HTMLInputElement>('input[data-acao="visivel"]');
      const m = v.fragments.list.get(li.dataset.id || "");
      if (m && chk && !chk.checked) out[(m.object.userData.rotulo as string) ?? m.modelId] = 0;
    }
    return out;
  }

  async function irPara(n: NotaPortal) {
    let achados = 0;
    let mapa = {};
    if (n.guids.length) {
      mapa = await v.selecionarGuids(n.guids);
      for (const ids of Object.values(mapa)) achados += (ids as Set<number>).size;
    }
    v.aplicarCorte(n.corte || null);
    if (n.vista) await v.irParaVista(n.vista);
    else if (achados) await v.enquadrar(mapa);
    // depois da seleção e da câmera: as camadas (a troca de seleção desfaz a transparência)
    await v.estabilizar();
    await aplicarCamadas(n.camadas || {});
    if (n.guids.length && achados < n.guids.length) {
      ui.avisar(achados ? `${achados} de ${n.guids.length} elementos da nota estão nesta revisão.` : "Os elementos da nota não estão nos modelos abertos — a vista foi aplicada.");
    }
  }

  async function abrirDetalhe(id: string, irParaVista: boolean) {
    const n = lista.find((x) => x.id === id);
    if (!n) return;
    aberta = id;
    $("pn-form").hidden = true;
    $("pn-lista-area").hidden = true;
    $("pn-detalhe").hidden = false;
    renderizarDetalhe();
    if (irParaVista && (n.vista || n.guids.length)) await irPara(n);
  }

  $("pn-lista").addEventListener("click", (e) => {
    const li = (e.target as HTMLElement).closest<HTMLElement>(".cartao-nota");
    if (li?.dataset.id) abrirDetalhe(li.dataset.id, true);
  });
  $("pn-lista").addEventListener("keydown", (e) => {
    const k = (e as KeyboardEvent).key;
    if (k !== "Enter" && k !== " ") return;
    const li = (e.target as HTMLElement).closest<HTMLElement>(".cartao-nota");
    if (li) e.preventDefault();
    if (li?.dataset.id) abrirDetalhe(li.dataset.id, true);
  });
  $("pn-filtro").addEventListener("change", (e) => {
    filtro = (e.target as HTMLSelectElement).value;
    renderizarLista();
  });
  $("pn-busca").addEventListener("input", (e) => {
    busca = (e.target as HTMLInputElement).value;
    renderizarLista();
  });
  $("pn-detalhe").addEventListener("input", (e) => {
    const t = e.target as HTMLElement;
    if (t.id !== "pn-resp-txt") return;
    rascunho = (t as HTMLTextAreaElement).value;
    if (rascunho.trim()) $("pn-resp-erro").hidden = true;
  });
  $("pn-detalhe").addEventListener("submit", async (e) => {
    e.preventDefault();
    const n = lista.find((x) => x.id === aberta);
    if (!n || (e.target as HTMLElement).id !== "pn-resp") return;
    const texto = rascunho.trim();
    if (!texto) {
      $("pn-resp-erro").hidden = false;
      $("pn-resp-txt").focus();
      return;
    }
    await acaoNota(n, "responder", texto);
  });
  $("pn-detalhe").addEventListener("click", async (e) => {
    const alvo = (e.target as HTMLElement).closest<HTMLElement>("[data-acao]");
    const n = lista.find((x) => x.id === aberta);
    if (!alvo || !n) return;
    switch (alvo.dataset.acao) {
      case "voltar":
        fecharDetalhe();
        break;
      case "responder":
        iniciarResposta(n.id);
        break;
      case "cancelar-resposta":
        respondendo = null;
        rascunho = "";
        renderizarDetalhe();
        break;
      case "atender":
        await acaoNota(n, "atender", respondendo === n.id ? rascunho.trim() : "");
        break;
      case "encerrar":
        await acaoNota(n, "encerrar");
        break;
      case "comparar":
        await comparar(n);
        break;
      case "ir":
        await irPara(n);
        break;
      case "isolar": {
        const mapa = await v.selecionarGuids(n.guids);
        await v.isolar(mapa);
        break;
      }
      case "mostrar":
        await aplicarCamadas({});
        await v.mostrarTudo();
        break;
      case "ampliar": {
        const camada = document.createElement("div");
        camada.className = "ampliada";
        camada.innerHTML = `<img src="${(alvo as HTMLImageElement).src}" alt="" />`;
        camada.addEventListener("click", () => camada.remove());
        document.body.appendChild(camada);
        break;
      }
    }
  });

  // ---------------------------------------------------------------- nova nota
  $("pn-nova").addEventListener("click", () => {
    if (!perm.pode) {
      ui.avisar(perm.motivo, true);
      return;
    }
    const form = $<HTMLFormElement>("pn-form");
    if (!form.hidden) {
      form.hidden = true;
      return;
    }
    fecharDetalhe();
    form.reset();
    aplicarPermissao();
    vincularTexto(qtdSelecao);
    $<HTMLInputElement>("pn-vincular").checked = qtdSelecao > 0;
    form.hidden = false;
    $("pn-titulo").focus();
  });
  $("pn-cancelar").addEventListener("click", () => ($("pn-form").hidden = true));

  $<HTMLFormElement>("pn-form").addEventListener("submit", async (e) => {
    e.preventDefault();
    const titulo = $<HTMLInputElement>("pn-titulo").value.trim();
    if (!titulo) {
      $("pn-titulo").focus();
      return;
    }
    const botao = $<HTMLButtonElement>("pn-salvar");
    botao.disabled = true;
    try {
      const vincular = $<HTMLInputElement>("pn-vincular").checked;
      const guids = vincular ? await v.guidsSelecionados() : [];
      let rotulo = "";
      if (guids.length) {
        try {
          const [el] = await v.lerPropriedades(v.selecaoAtual(), 1);
          if (el) rotulo = `${el.nome}${el.categoria && !el.nome.includes(el.categoria) ? ` (${el.categoria})` : ""}${guids.length > 1 ? ` e mais ${guids.length - 1}` : ""}`;
        } catch {
          /* sem propriedades: vai só o GUID */
        }
      }
      const tipo = document.querySelector<HTMLInputElement>('input[name="pn-tipo"]:checked')?.value || perm.padrao;
      const r = await pedir("criar-nota", {
        titulo,
        obs: $<HTMLTextAreaElement>("pn-obs").value.trim(),
        tipoNota: tipo,
        // JPEG (~10× menor que PNG): no servidor, a fotografia vira arquivo e a nota guarda só o link
        foto: await v.capturaDoQuadro(1280, "image/jpeg"),
        vista: v.vistaAtual(),
        guids,
        rotulo,
        camadas: camadasAtuais(),
        corte: v.corteAtual(),
      });
      ui.avisar(r.mensagem, !r.ok);
      if (r.ok) $("pn-form").hidden = true;
    } catch (erro) {
      console.error(erro);
      ui.avisar("Não foi possível preparar a nota.", true);
    } finally {
      botao.disabled = false;
    }
  });

  // ---------------------------------------------------------------- cabeçalho
  $("pt-fechar")?.addEventListener("click", () => window.close());
  async function irParaJanela() {
    enviar("janela-propria", { vista: v.fragments.list.size ? v.vistaAtual() : null, guids: await v.guidsSelecionados() });
  }
  window.addEventListener("keydown", (e) => {
    if (e.key !== "Escape" || !emMoldura) return;
    const alvo = e.target as HTMLElement;
    const cmp = document.querySelector(".pn-cmp");
    if (cmp) {
      cmp.remove();
      return;
    }
    if (alvo.closest("input, textarea, select") || document.querySelector(".ampliada")) return;
    if (!$("pn-form").hidden) {
      $("pn-form").hidden = true;
      return;
    }
    enviar("fechar");
  });
  // ao voltar para o leitor (outra janela, outro monitor), traz as notas e a permissão atualizadas
  window.addEventListener("focus", () => enviar("atualizar"));

  // ---------------------------------------------------------------- mensagens do portal
  async function abrirModelos(d: Abrir) {
    $("pt-usuario").textContent = d.usuario || "";
    const sub = document.querySelector(".marca-texto small");
    if (sub) {
      sub.textContent = d.subtitulo || "Limeira Engenharia";
      (sub as HTMLElement).title = d.subtitulo || "";
    }
    const tit = document.querySelector(".marca-texto strong");
    if (tit) tit.textContent = d.titulo || "Leitor IFC";
    perm = d.nota;
    lista = d.notas || [];
    aplicarPermissao();
    fecharDetalhe();

    if (v.fragments.list.size) await v.fecharTodos();
    const total = d.arquivos.length;
    if (!total) {
      $("vazio").innerHTML = `<div><strong>Sem modelo para esta revisão</strong><span>O portal não encontrou o IFC desta revisão.</span></div>`;
      return;
    }
    let n = 0;
    try {
      for (const a of d.arquivos) {
        n++;
        const nome = a.rotulo || a.nome;
        let bytes: BlobPart;
        if (a.dados) {
          bytes = a.dados;
        } else if (a.url && URL_ARQUIVO.test(a.url)) {
          ui.progresso(`Baixando ${nome}`, 0, `${n} de ${total}`);
          bytes = await baixarArquivo(a.url, (p) => ui.progresso(`Baixando ${nome}`, p, `${n} de ${total}`));
        } else {
          throw new Error(`${nome}: o portal não enviou o arquivo`);
        }
        const arquivo = new File([bytes], a.nome);
        const mb = (arquivo.size / 1048576).toFixed(1);
        // O .frag já vem convertido pelo servidor: abre direto, sem ler o IFC aqui.
        const model = /\.frag$/i.test(a.nome)
          ? await v.carregarFrag(arquivo)
          : await v.carregarIfc(arquivo, (p) => ui.progresso(`Convertendo ${nome}`, p, `${n} de ${total} · ${mb} MB`));
        if (a.rotulo) model.object.userData.rotulo = a.rotulo;
      }
    } catch (erro) {
      console.error(erro);
      ui.avisar(`Erro ao abrir o modelo: ${(erro as Error).message ?? erro}`, true);
    } finally {
      ui.progresso(null);
      ui.renderizarModelos();
    }
    if (d.tarefa) return fazerTarefa(d.tarefa);
    if (d.vista) await v.irParaVista(d.vista, false);
    else await v.enquadrar();
    if (d.guids?.length) await v.selecionarGuids(d.guids);
    if (d.foco === "notas" || d.irPara) mostrarPainelNotas();
    if (d.irPara) await abrirDetalhe(d.irPara, true);
    const alvo = d.irPara ? lista.find((x) => x.id === d.irPara) : undefined;
    if (alvo && d.acao === "responder") iniciarResposta(alvo.id);
    else if (alvo && d.comparar && alvo.acoes?.comparar) await comparar(alvo);
  }

  /** Imagens pedidas pelo portal: a da revisão e as das vistas das notas, sempre no modelo real aberto aqui. */
  async function fazerTarefa(t: Tarefa) {
    const resultado: { miniatura: string | null; fotos: Record<string, string> } = { miniatura: null, fotos: {} };
    try {
      if (v.fragments.list.size) {
        v.clipper.visible = false;
        if (t.miniatura) {
          v.aplicarCorte(null);
          await aplicarCamadas({});
          await v.selecionar({});
          await v.irParaVista({ pos: [1, 0.75, 1], alvo: [0, 0, 0] }, false);
          await v.enquadrar();
          await v.estabilizar();
          resultado.miniatura = await v.capturaDoQuadro(640, "image/jpeg");
        }
        for (const n of t.vistas || []) {
          v.aplicarCorte(n.corte || null);
          const mapa = n.guids.length ? await v.selecionarGuids(n.guids) : (await v.selecionar({}), {});
          if (n.vista) await v.irParaVista(n.vista, false);
          else if (Object.keys(mapa).length) await v.enquadrar(mapa);
          else continue;
          // o Fragments carrega as peças conforme a câmera: as camadas (transparência) entram depois de tudo carregado
          await v.estabilizar();
          await aplicarCamadas(n.camadas || {});
          await reaplicarTransparencia();
          await v.estabilizar();
          resultado.fotos[n.id] = await v.capturaDoQuadro(1280, "image/jpeg");
        }
      }
    } catch (erro) {
      console.error(erro);
    }
    enviar("tarefa-feita", resultado);
  }

  window.addEventListener("message", async (e) => {
    if (e.source !== host || e.origin !== origemHost) return;
    const d = e.data;
    if (!d || d.cde !== "leitor") return;
    switch (d.tipo) {
      case "abrir":
        await abrirModelos(d as Abrir);
        break;
      case "notas":
        perm = d.nota;
        lista = d.notas || [];
        aplicarPermissao();
        if (respondendo && !lista.find((n) => n.id === respondendo)?.acoes?.responder) {
          respondendo = null;
          rascunho = "";
        }
        renderizarLista();
        if (aberta && lista.some((n) => n.id === aberta)) renderizarDetalhe();
        else fecharDetalhe();
        break;
      case "vista?":
        await irParaJanela();
        break;
      case "resposta": {
        const f = pendentes.get(d.pedido);
        pendentes.delete(d.pedido);
        f?.({ ok: !!d.ok, mensagem: String(d.mensagem || "") });
        break;
      }
    }
  });

  aplicarPermissao();
  vincularTexto(0);
  if (!host) {
    $("vazio").innerHTML = `<div><strong>Abra o leitor pelo projeto, no portal</strong><span>Este endereço é a parte do leitor que funciona dentro da Área do cliente e da área interna.</span></div>`;
    return;
  }
  enviar("pronto");
}
