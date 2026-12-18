// Interface do leitor: liga os botões e painéis ao visualizador e às notas BCF.
import * as OBC from "@thatopen/components";
import { criarVisualizador, type DadosElemento } from "./visualizador";
import { criarNotas, DISCIPLINAS, FASES, STATUS, type Notas } from "./notas";
import { iniciarPortal, MODO_PORTAL } from "./portal";

const $ = <T extends HTMLElement = HTMLElement>(id: string) => document.getElementById(id) as T;

function esc(v: unknown): string {
  return String(v ?? "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

function dataHora(d?: Date) {
  if (!d || isNaN(d.getTime())) return "";
  return d.toLocaleString("pt-BR", { dateStyle: "short", timeStyle: "short" });
}

function dataInput(d?: Date) {
  if (!d || isNaN(d.getTime())) return "";
  return d.toISOString().slice(0, 10);
}

function lerData(valor: string): Date | undefined {
  if (!valor) return undefined;
  const d = new Date(`${valor}T12:00:00`);
  return isNaN(d.getTime()) ? undefined : d;
}

function opcoes(valores: Iterable<string>, atual?: string, vazio?: string) {
  const lista = [...new Set(valores)];
  if (atual && !lista.includes(atual)) lista.push(atual);
  const inicio = vazio !== undefined ? `<option value="">${esc(vazio)}</option>` : "";
  return inicio + lista.map((v) => `<option value="${esc(v)}" ${v === atual ? "selected" : ""}>${esc(v)}</option>`).join("");
}

// ---------- avisos e progresso ----------
function avisar(msg: string, erro = false) {
  const el = document.createElement("div");
  el.className = `aviso${erro ? " erro" : ""}`;
  el.textContent = msg;
  $("avisos").appendChild(el);
  setTimeout(() => el.remove(), erro ? 7000 : 3500);
}

function progresso(titulo: string | null, fracao = 0, detalhe = "") {
  const caixa = $("carregando");
  if (titulo === null) {
    caixa.hidden = true;
    return;
  }
  caixa.hidden = false;
  $("carregando-titulo").textContent = titulo;
  $("carregando-barra").style.width = `${Math.round(Math.min(1, Math.max(0, fracao)) * 100)}%`;
  $("carregando-detalhe").textContent = detalhe;
}

// ---------- inicialização ----------
const container = $("container");
const v = await criarVisualizador(container);
// No modo portal as notas são as do portal (portal.ts): nada de notas locais no navegador.
const notas: Notas | null = MODO_PORTAL ? null : criarNotas(v);
const ouvintesSelecao: ((qtd: number) => void)[] = [];
// ================= MODELOS =================
function renderizarModelos() {
  const lista = $("lista-modelos");
  const modelos = [...v.fragments.list.values()];
  $("qtd-modelos").textContent = String(modelos.length);
  $("sem-modelos").hidden = modelos.length > 0;
  $("vazio").hidden = modelos.length > 0;
  lista.innerHTML = modelos
    .map((m) => {
      const origem = (m.object.userData.origem as string) ?? "frag";
      const rotulo = (m.object.userData.rotulo as string) ?? m.modelId;
      return `
      <li data-id="${esc(m.modelId)}">
        <input type="checkbox" checked data-acao="visivel" title="Mostrar/ocultar" />
        <span class="nome" title="${esc(m.object.userData.arquivo ?? m.modelId)}">${esc(rotulo)}</span>
        <span class="etiqueta">${esc(origem)}</span>
        <button class="icone" data-acao="frag" title="Baixar como .frag (abre bem mais rápido da próxima vez)">⤓</button>
        <button class="icone" data-acao="remover" title="Fechar modelo">✕</button>
      </li>`;
    })
    .join("");
}

$("lista-modelos").addEventListener("click", async (e) => {
  const alvo = e.target as HTMLElement;
  const li = alvo.closest("li");
  const acao = alvo.dataset.acao;
  if (!li || !acao) return;
  const id = li.dataset.id!;
  if (acao === "frag") {
    await v.exportarFrag(id);
  } else if (acao === "remover") {
    await v.removerModelo(id);
    renderizarModelos();
    await renderizarPropriedades({});
  }
});

$("lista-modelos").addEventListener("change", async (e) => {
  const alvo = e.target as HTMLInputElement;
  if (alvo.dataset.acao !== "visivel") return;
  const id = alvo.closest("li")!.dataset.id!;
  await v.definirVisibilidadeModelo(id, alvo.checked);
});

v.fragments.list.onItemSet.add(() => renderizarModelos());
v.fragments.list.onItemDeleted.add(() => renderizarModelos());

async function abrirArquivos(arquivos: File[]) {
  const ifcs = arquivos.filter((f) => /\.ifc$/i.test(f.name));
  const frags = arquivos.filter((f) => /\.frag$/i.test(f.name));
  const bcfs = arquivos.filter((f) => /\.bcf(zip)?$/i.test(f.name));
  const outros = arquivos.length - ifcs.length - frags.length - bcfs.length;
  if (outros > 0) avisar(`${outros} arquivo(s) ignorado(s): use .ifc, .frag ou .bcf`, true);

  const total = ifcs.length + frags.length;
  let n = 0;
  try {
    for (const f of frags) {
      n++;
      progresso(`Abrindo ${f.name}`, 0.5, `${n} de ${total}`);
      await v.carregarFrag(f);
    }
    // Um IFC por vez: o web-ifc processa um arquivo de cada vez.
    for (const f of ifcs) {
      n++;
      const mb = (f.size / 1048576).toFixed(1);
      progresso(`Convertendo ${f.name}`, 0, `${n} de ${total} · ${mb} MB`);
      await v.carregarIfc(f, (p) => progresso(`Convertendo ${f.name}`, p, `${n} de ${total} · ${mb} MB`));
    }
  } catch (erro) {
    console.error(erro);
    avisar(`Erro ao abrir modelo: ${(erro as Error).message ?? erro}`, true);
  } finally {
    progresso(null);
    renderizarModelos(); // atualiza a etiqueta IFC/FRAG, definida depois que o modelo entra na lista
  }
  if (total > 1) await v.ajustarVista();

  if (!notas) return;
  for (const f of bcfs) {
    try {
      const qtd = await notas.importar(f);
      avisar(`${qtd} nota(s) importada(s) de ${f.name}`);
    } catch (erro) {
      console.error(erro);
      avisar(`Não foi possível importar ${f.name}`, true);
    }
  }
}

function escolherArquivos(input: HTMLInputElement) {
  input.value = "";
  input.click();
}
$("bt-abrir").addEventListener("click", () => escolherArquivos($("arq-ifc")));
$("bt-abrir-frag").addEventListener("click", () => escolherArquivos($("arq-frag")));
$("bt-importar-bcf").addEventListener("click", () => escolherArquivos($("arq-bcf")));
for (const id of ["arq-ifc", "arq-frag", "arq-bcf"]) {
  $<HTMLInputElement>(id).addEventListener("change", (e) => {
    const arquivos = [...((e.target as HTMLInputElement).files ?? [])];
    if (arquivos.length) abrirArquivos(arquivos);
  });
}

// arrastar e soltar (fora do modo portal: lá o modelo é o da revisão, entregue pelo portal)
let contadorArraste = 0;
if (!MODO_PORTAL) container.addEventListener("dragenter", (e) => {
  e.preventDefault();
  contadorArraste++;
  container.classList.add("arrastando");
});
if (!MODO_PORTAL) container.addEventListener("dragover", (e) => e.preventDefault());
if (!MODO_PORTAL) container.addEventListener("dragleave", () => {
  contadorArraste = Math.max(0, contadorArraste - 1);
  if (contadorArraste === 0) container.classList.remove("arrastando");
});
if (!MODO_PORTAL) container.addEventListener("drop", (e) => {
  e.preventDefault();
  contadorArraste = 0;
  container.classList.remove("arrastando");
  const arquivos = [...(e.dataTransfer?.files ?? [])];
  if (arquivos.length) abrirArquivos(arquivos);
});

// barra de ferramentas
$("bt-ajustar").addEventListener("click", () => v.ajustarVista());
$("bt-mostrar").addEventListener("click", () => v.mostrarTudo());
$("bt-limpar-cortes").addEventListener("click", () => v.limparCortes());
// gavetas de painéis (tablet e telas estreitas)
for (const [id, classe] of [["bt-painel-esq", "ver-esq"], ["bt-painel-dir", "ver-dir"]] as const) {
  $(id).addEventListener("click", () => $(id).setAttribute("aria-pressed", String(document.body.classList.toggle(classe))));
}
if (matchMedia("(pointer: coarse)").matches) {
  $("dica-corte").textContent = "Modo corte: toque duas vezes numa face para criar o plano · arraste a seta para mover · “Limpar cortes” apaga";
}
$("bt-corte").addEventListener("click", () => {
  const ativo = v.alternarCorte();
  $("bt-corte").setAttribute("aria-pressed", String(ativo));
  $("dica-corte").hidden = !ativo;
});

// ================= PROPRIEDADES =================
let pedidoProps = 0;
async function renderizarPropriedades(mapa: OBC.ModelIdMap) {
  const pedido = ++pedidoProps;
  const alvo = $("props");
  let qtd = 0;
  for (const ids of Object.values(mapa)) qtd += ids.size;
  $("qtd-selecao").textContent = String(qtd);
  $("qtd-selecao-bt").textContent = String(qtd);
  for (const f of ouvintesSelecao) f(qtd);

  if (qtd === 0) {
    alvo.innerHTML = `<p class="vazio-texto">Clique num elemento do modelo para ver seus dados. Ctrl + clique seleciona vários.</p>`;
    return;
  }
  alvo.innerHTML = `<p class="vazio-texto">Lendo propriedades…</p>`;
  let elementos: DadosElemento[] = [];
  try {
    elementos = await v.lerPropriedades(mapa, 15);
  } catch (erro) {
    console.error(erro);
  }
  if (pedido !== pedidoProps) return; // seleção mudou enquanto lia
  const extra = qtd > elementos.length ? `<p class="vazio-texto">Mostrando ${elementos.length} de ${qtd} elementos selecionados.</p>` : "";
  alvo.innerHTML =
    extra +
    elementos
      .map(
        (el, i) => `
    <div class="elemento">
      <div class="elemento-cab">
        <div class="cat">${esc(el.categoria)} · ${esc(el.modelo)}</div>
        <div class="nome-el">${esc(el.nome)}</div>
        ${el.guid ? `<div class="guid" data-guid="${esc(el.guid)}" title="Clique para copiar o GUID">${esc(el.guid)}</div>` : ""}
      </div>
      ${el.grupos
        .filter((g) => g.itens.length)
        .map(
          (g, j) => `
        <details ${i === 0 && j === 0 ? "open" : ""}>
          <summary>${esc(g.titulo)}</summary>
          <table class="tabela-props">
            ${g.itens.map((p) => `<tr><td>${esc(p.nome)}</td><td>${esc(p.valor)}</td></tr>`).join("")}
          </table>
        </details>`,
        )
        .join("")}
    </div>`,
      )
      .join("");
}

$("props").addEventListener("click", async (e) => {
  const guid = (e.target as HTMLElement).dataset.guid;
  if (!guid) return;
  try {
    await navigator.clipboard.writeText(guid);
    avisar("GUID copiado");
  } catch {
    /* sem permissão de área de transferência */
  }
});

v.highlighter.events.select.onHighlight.add((mapa) => renderizarPropriedades(mapa));
v.highlighter.events.select.onClear.add(() => renderizarPropriedades({}));

// ================= NOTAS BCF (leitor avulso) =================
async function iniciarNotasLocais(notas: Notas) {
  ouvintesSelecao.push((qtd) => atualizarTextoVincular(qtd));
  const inAutor = $<HTMLInputElement>("in-autor");
  inAutor.value = notas.autor;
  inAutor.addEventListener("change", () => {
    notas.definirAutor(inAutor.value);
    avisar(inAutor.value.trim() ? `Autor das novas notas: ${inAutor.value.trim()}` : "Autor removido");
  });

  function exigirAutor() {
    if (notas.autor) return true;
    avisar("Informe o seu e-mail em “Autor das notas”, no topo, antes de criar notas.", true);
    inAutor.focus();
    return false;
  }

  let notaAberta: string | null = null;
  let filtroStatus = "";
  let filtroTexto = "";

  function atualizarUsuarios() {
    $("lista-usuarios").innerHTML = [...notas.bcf.config.users].map((u) => `<option value="${esc(u)}"></option>`).join("");
  }

  function atualizarTextoVincular(qtd: number) {
    const chk = $<HTMLInputElement>("nf-vincular");
    $("nf-vincular-texto").textContent =
      qtd > 0 ? `Vincular ${qtd} elemento(s) selecionado(s)` : "Nenhum elemento selecionado (só a vista será gravada)";
    chk.disabled = qtd === 0;
  }

  // --- formulário ---
  function prepararFormulario() {
    $("nf-tipo").innerHTML = opcoes(notas.bcf.config.types, "Coordenação");
    $("nf-prioridade").innerHTML = opcoes(notas.bcf.config.priorities, "Normal");
    $("nf-status").innerHTML = opcoes(notas.bcf.config.statuses, "Aberta");
    $("nf-fase").innerHTML = opcoes(FASES, "", "—");
    $("nf-disciplinas").innerHTML = DISCIPLINAS.map(
      (d) => `<label class="chip-check"><input type="checkbox" value="${esc(d)}" /><span>${esc(d)}</span></label>`,
    ).join("");
    atualizarUsuarios();
  }

  function abrirFormulario() {
    if (!exigirAutor()) return;
    fecharDetalhe();
    const form = $<HTMLFormElement>("form-nota");
    form.reset();
    prepararFormulario();
    let qtd = 0;
    for (const ids of Object.values(v.selecaoAtual())) qtd += ids.size;
    atualizarTextoVincular(qtd);
    $<HTMLInputElement>("nf-vincular").checked = qtd > 0;
    form.hidden = false;
    $("nf-titulo").focus();
  }

  $("bt-nova-nota").addEventListener("click", () => {
    const form = $("form-nota");
    if (!form.hidden) form.hidden = true;
    else abrirFormulario();
  });
  $("nf-cancelar").addEventListener("click", () => ($("form-nota").hidden = true));

  $<HTMLFormElement>("form-nota").addEventListener("submit", async (e) => {
    e.preventDefault();
    if (!exigirAutor()) return;
    const botao = (e.target as HTMLFormElement).querySelector<HTMLButtonElement>("button[type=submit]")!;
    botao.disabled = true;
    try {
      const disciplinas = [...$("nf-disciplinas").querySelectorAll<HTMLInputElement>("input:checked")].map((i) => i.value);
      const topic = await notas.criar({
        titulo: $<HTMLInputElement>("nf-titulo").value.trim(),
        descricao: $<HTMLTextAreaElement>("nf-descricao").value.trim(),
        tipo: $<HTMLSelectElement>("nf-tipo").value,
        prioridade: $<HTMLSelectElement>("nf-prioridade").value,
        status: $<HTMLSelectElement>("nf-status").value,
        fase: $<HTMLSelectElement>("nf-fase").value,
        responsavel: $<HTMLInputElement>("nf-responsavel").value.trim(),
        prazo: lerData($<HTMLInputElement>("nf-prazo").value),
        disciplinas,
        vincularSelecao: $<HTMLInputElement>("nf-vincular").checked,
      });
      $("form-nota").hidden = true;
      avisar(`Nota criada: ${topic.title}`);
    } catch (erro) {
      console.error(erro);
      avisar("Não foi possível criar a nota.", true);
    } finally {
      botao.disabled = false;
    }
  });

  // --- lista ---
  function renderizarFiltro() {
    const usados = new Set([...STATUS, ...notas.bcf.usedStatuses]);
    $("filtro-status").innerHTML = opcoes(usados, filtroStatus, "Todos os status");
  }

  function renderizarLista() {
    const todas = notas.listar();
    $("qtd-notas").textContent = String(todas.length);
    const termo = filtroTexto.toLowerCase();
    const visiveis = todas.filter((t) => {
      if (filtroStatus && t.status !== filtroStatus) return false;
      if (!termo) return true;
      const alvo = [t.title, t.description, t.type, t.assignedTo, t.creationAuthor, ...t.labels, ...[...t.comments.values()].map((c) => c.comment)]
        .join(" ")
        .toLowerCase();
      return alvo.includes(termo);
    });
    $("sem-notas").hidden = todas.length > 0;
    $("lista-notas").innerHTML = visiveis
      .map((t) => {
        const img = notas.capturaDe(t);
        const elems = notas.elementosDe(t).length;
        const prio = t.priority ? `<span class="tag prio-${esc(t.priority)}">${esc(t.priority)}</span>` : "";
        return `
        <li class="cartao-nota" tabindex="0" data-guid="${esc(t.guid)}">
          ${img ? `<img class="miniatura" src="${img}" alt="" />` : `<div class="miniatura sem">sem vista</div>`}
          <div class="cartao-corpo">
            <div class="cartao-titulo" title="${esc(t.title)}">${esc(t.title)}</div>
            <div class="cartao-meta">
              <span class="status" data-s="${esc(t.status)}">${esc(t.status)}</span>
              <span class="tag">${esc(t.type)}</span>${prio}
            </div>
            <div class="cartao-rodape">${esc(t.creationAuthor)} · ${dataHora(t.creationDate)} · ${t.comments.size} coment. · ${elems} elem.</div>
          </div>
        </li>`;
      })
      .join("");
    if (todas.length > 0 && visiveis.length === 0) {
      $("lista-notas").innerHTML = `<li class="vazio-texto">Nenhuma nota com esse filtro.</li>`;
    }
  }

  $("filtro-status").addEventListener("change", (e) => {
    filtroStatus = (e.target as HTMLSelectElement).value;
    renderizarLista();
  });
  $("filtro-texto").addEventListener("input", (e) => {
    filtroTexto = (e.target as HTMLInputElement).value;
    renderizarLista();
  });

  function abrirDaLista(e: Event) {
    const li = (e.target as HTMLElement).closest<HTMLElement>(".cartao-nota");
    if (li?.dataset.guid) abrirDetalhe(li.dataset.guid, true);
  }
  $("lista-notas").addEventListener("click", abrirDaLista);
  $("lista-notas").addEventListener("keydown", (e) => {
    if ((e as KeyboardEvent).key === "Enter") abrirDaLista(e);
  });

  // --- detalhe ---
  async function abrirDetalhe(guid: string, irParaVista: boolean) {
    const topic = notas.bcf.list.get(guid);
    if (!topic) return;
    notaAberta = guid;
    $("form-nota").hidden = true;
    $("area-lista").hidden = true;
    $("detalhe-nota").hidden = false;
    renderizarDetalhe();
    if (irParaVista) await irParaNota(topic);
  }

  function fecharDetalhe() {
    notaAberta = null;
    $("detalhe-nota").hidden = true;
    $("area-lista").hidden = false;
    renderizarLista();
  }

  async function irParaNota(topic: OBC.Topic) {
    const { achados, total } = await notas.irPara(topic);
    const info = $("detalhe-nota").querySelector(".info-elementos");
    if (info && total > 0) {
      info.textContent =
        achados >= total
          ? `${total} elemento(s) vinculado(s) — destacados no modelo.`
          : `${total} elemento(s) vinculado(s), ${achados} encontrado(s) nos modelos abertos. Abra os outros modelos do projeto para ver o restante.`;
    }
  }

  function renderizarDetalhe() {
    const el = $("detalhe-nota");
    const topic = notaAberta ? notas.bcf.list.get(notaAberta) : undefined;
    if (!topic) {
      fecharDetalhe();
      return;
    }
    const img = notas.capturaDe(topic);
    const elems = notas.elementosDe(topic).length;
    const cfg = notas.bcf.config;
    const comentarios = [...topic.comments.values()].sort((a, b) => a.date.getTime() - b.date.getTime());

    el.innerHTML = `
      <div class="detalhe-topo">
        <button class="icone" data-acao="voltar">← Notas</button>
        <span class="status" data-s="${esc(topic.status)}">${esc(topic.status)}</span>
      </div>
      <input class="titulo-edit" data-campo="title" value="${esc(topic.title)}" maxlength="140" />
      <div class="info-autor">Criada por ${esc(topic.creationAuthor)} em ${dataHora(topic.creationDate)}${
        topic.modifiedDate ? ` · alterada por ${esc(topic.modifiedAuthor ?? "")} em ${dataHora(topic.modifiedDate)}` : ""
      }</div>
      ${img ? `<img class="captura" src="${img}" alt="Captura da vista da nota" data-acao="ampliar" />` : ""}
      <div class="acoes-nota">
        <button class="primario pequeno" data-acao="ir">Ir para a vista</button>
        <button class="pequeno" data-acao="isolar" ${elems ? "" : "disabled"}>Isolar elementos</button>
        <button class="pequeno" data-acao="mostrar">Mostrar tudo</button>
        <button class="pequeno" data-acao="regravar" title="Grava a câmera atual, a seleção atual e uma nova captura nesta nota">Regravar vista</button>
      </div>
      <div class="info-elementos">${elems ? `${elems} elemento(s) vinculado(s).` : "Nenhum elemento vinculado — só a vista."}</div>
      <div class="grade-campos">
        <label>Status <select data-campo="status">${opcoes(cfg.statuses, topic.status)}</select></label>
        <label>Prioridade <select data-campo="priority">${opcoes(cfg.priorities, topic.priority, "—")}</select></label>
        <label>Tipo <select data-campo="type">${opcoes(cfg.types, topic.type)}</select></label>
        <label>Fase <select data-campo="stage">${opcoes(FASES, topic.stage, "—")}</select></label>
        <label>Responsável <input data-campo="assignedTo" type="email" list="lista-usuarios" value="${esc(topic.assignedTo ?? "")}" /></label>
        <label>Prazo <input data-campo="dueDate" type="date" value="${dataInput(topic.dueDate)}" /></label>
      </div>
      <div>
        <div class="titulo-secao">Disciplinas</div>
        <div class="chips">${[...new Set([...DISCIPLINAS, ...topic.labels])]
          .map(
            (d) =>
              `<label class="chip-check"><input type="checkbox" data-campo="labels" value="${esc(d)}" ${topic.labels.has(d) ? "checked" : ""} /><span>${esc(d)}</span></label>`,
          )
          .join("")}</div>
      </div>
      <label class="grade-campos" style="grid-template-columns:1fr">
        <span class="titulo-secao" style="margin:0">Descrição</span>
        <textarea data-campo="description" rows="3">${esc(topic.description ?? "")}</textarea>
      </label>
      <div class="titulo-secao">Comentários (${comentarios.length})</div>
      <ul class="comentarios">
        ${comentarios
          .map(
            (c) => `
          <li class="comentario">
            <div class="comentario-cab"><span>${esc(c.author)} · ${dataHora(c.date)}</span>
              <button class="icone" data-acao="apagar-comentario" data-guid="${esc(c.guid)}" title="Apagar comentário">✕</button></div>
            <p>${esc(c.comment)}</p>
          </li>`,
          )
          .join("")}
      </ul>
      <div class="novo-comentario">
        <textarea id="txt-comentario" rows="2" placeholder="Escreva um comentário… (Ctrl+Enter envia)"></textarea>
        <div class="botoes">
          <button class="perigo pequeno" data-acao="excluir">Excluir nota</button>
          <span style="flex:1"></span>
          <button class="primario pequeno" data-acao="comentar">Comentar</button>
        </div>
      </div>`;
  }

  $("detalhe-nota").addEventListener("click", async (e) => {
    const alvo = (e.target as HTMLElement).closest<HTMLElement>("[data-acao]");
    const topic = notaAberta ? notas.bcf.list.get(notaAberta) : undefined;
    if (!alvo || !topic) return;
    switch (alvo.dataset.acao) {
      case "voltar":
        fecharDetalhe();
        break;
      case "ir":
        await irParaNota(topic);
        break;
      case "isolar":
        await notas.isolarElementos(topic);
        break;
      case "mostrar":
        await v.mostrarTudo();
        break;
      case "regravar":
        await notas.atualizarVista(topic, true);
        avisar("Vista da nota regravada");
        break;
      case "ampliar": {
        const camada = document.createElement("div");
        camada.className = "ampliada";
        camada.innerHTML = `<img src="${(alvo as HTMLImageElement).src}" alt="" />`;
        camada.addEventListener("click", () => camada.remove());
        document.body.appendChild(camada);
        break;
      }
      case "comentar": {
        const txt = $<HTMLTextAreaElement>("txt-comentario");
        if (!txt.value.trim()) return;
        if (!exigirAutor()) return;
        const texto = txt.value;
        txt.value = "";
        notas.comentar(topic, texto);
        break;
      }
      case "apagar-comentario":
        if (confirm("Apagar este comentário?")) notas.excluirComentario(topic, alvo.dataset.guid!);
        break;
      case "excluir":
        if (confirm(`Excluir a nota “${topic.title}”? Isso não pode ser desfeito.`)) {
          notas.excluir(topic);
          fecharDetalhe();
        }
        break;
    }
  });

  $("detalhe-nota").addEventListener("keydown", (e) => {
    const ev = e as KeyboardEvent;
    if ((ev.target as HTMLElement).id === "txt-comentario" && ev.key === "Enter" && (ev.ctrlKey || ev.metaKey)) {
      ev.preventDefault();
      $("detalhe-nota").querySelector<HTMLButtonElement>("[data-acao=comentar]")?.click();
    }
  });

  $("detalhe-nota").addEventListener("change", (e) => {
    const alvo = e.target as HTMLInputElement;
    const campo = alvo.dataset.campo;
    const topic = notaAberta ? notas.bcf.list.get(notaAberta) : undefined;
    if (!campo || !topic) return;
    if (!notas.autor && !exigirAutor()) return;
    switch (campo) {
      case "title":
        notas.atualizar(topic, { title: alvo.value.trim() || "Sem título" });
        break;
      case "dueDate":
        notas.atualizar(topic, { dueDate: lerData(alvo.value) });
        break;
      case "labels": {
        const marcadas = [...$("detalhe-nota").querySelectorAll<HTMLInputElement>("input[data-campo=labels]:checked")].map((i) => i.value);
        notas.atualizar(topic, { labels: new Set(marcadas) });
        break;
      }
      case "assignedTo": {
        const valor = alvo.value.trim();
        if (valor) notas.bcf.config.users.add(valor);
        notas.atualizar(topic, { assignedTo: valor || undefined });
        break;
      }
      default:
        notas.atualizar(topic, { [campo]: alvo.value || undefined });
    }
  });

  // --- exportar ---
  $("bt-exportar-bcf").addEventListener("click", async () => {
    if (notas.bcf.list.size === 0) {
      avisar("Não há notas para exportar.", true);
      return;
    }
    try {
      await notas.exportar();
    } catch (erro) {
      console.error(erro);
      avisar("Falha ao exportar o .bcf", true);
    }
  });

  // --- reação a mudanças ---
  notas.aoMudar(() => {
    renderizarFiltro();
    atualizarUsuarios();
    if (notaAberta) {
      // Mantém o texto que a pessoa estava digitando num comentário novo.
      const rascunho = document.querySelector<HTMLTextAreaElement>("#txt-comentario")?.value ?? "";
      renderizarDetalhe();
      const novo = document.querySelector<HTMLTextAreaElement>("#txt-comentario");
      if (novo) novo.value = rascunho;
    } else {
      renderizarLista();
    }
  });

  // ---------- partida ----------
  prepararFormulario();
  renderizarFiltro();
  renderizarLista();
  try {
    const qtd = await notas.restaurar();
    if (qtd > 0) avisar(`${qtd} nota(s) recuperada(s) deste navegador`);
  } catch (erro) {
    console.warn("Notas salvas não puderam ser lidas:", erro);
  }
}

// ================= PARTIDA =================
renderizarModelos();
if (notas) {
  await iniciarNotasLocais(notas);
} else {
  iniciarPortal(v, {
    avisar,
    progresso,
    aoMudarSelecao: (f) => ouvintesSelecao.push(f),
    renderizarModelos,
  });
}

// Acesso pelo console do navegador (F12), útil para depuração.
Object.assign(window, { leitor: { v, notas, OBC } });
