// Notas BCF: tópicos, viewpoints (câmera + elementos + captura), comentários,
// importação/exportação .bcf e gravação automática no navegador (IndexedDB).
import * as OBC from "@thatopen/components";
import { baixar, type Visualizador } from "./visualizador";

export const TIPOS = ["Coordenação", "Interferência", "Dúvida", "Informação", "Pendência", "Erro de modelagem"];
export const STATUS = ["Aberta", "Em andamento", "Resolvida", "Fechada"];
export const PRIORIDADES = ["Baixa", "Normal", "Alta", "Crítica"];
export const DISCIPLINAS = ["Arquitetura", "Estrutura", "Hidrossanitário", "Pluvial", "Elétrica"];
export const FASES = ["Estudo preliminar", "Anteprojeto", "Projeto legal", "Projeto executivo", "Obra"];

const CHAVE_AUTOR = "leitor-ifc.autor";

export interface NovaNota {
  titulo: string;
  descricao: string;
  tipo: string;
  prioridade: string;
  status: string;
  responsavel?: string;
  prazo?: Date;
  fase?: string;
  disciplinas: string[];
  vincularSelecao: boolean;
}

export type Notas = ReturnType<typeof criarNotas>;

export function criarNotas(v: Visualizador) {
  const { components, world, fragments } = v;
  const bcf = components.get(OBC.BCFTopics);
  const viewpoints = components.get(OBC.Viewpoints);
  viewpoints.world = world;

  const autorSalvo = localStorage.getItem(CHAVE_AUTOR) ?? "";

  bcf.setup({
    author: autorSalvo || "sem.autor@limeira.eng.br",
    version: "3",
    types: new Set(TIPOS),
    statuses: new Set(STATUS),
    priorities: new Set(PRIORIDADES),
    labels: new Set(DISCIPLINAS),
    stages: new Set(FASES),
    users: new Set(autorSalvo ? [autorSalvo] : []),
  });

  OBC.Topic.default = { title: "Sem título", type: "Coordenação", status: "Aberta", priority: "Normal" };

  const ouvintes = new Set<() => void>();
  function avisar() {
    for (const f of ouvintes) f();
    agendarGravacao();
  }

  // ---------- autor ----------
  function definirAutor(email: string) {
    const valor = email.trim();
    localStorage.setItem(CHAVE_AUTOR, valor);
    bcf.config.author = valor || "sem.autor@limeira.eng.br";
    if (valor) bcf.config.users.add(valor);
  }

  // ---------- leitura ----------
  function listar() {
    return [...bcf.list.values()].sort((a, b) => b.creationDate.getTime() - a.creationDate.getTime());
  }

  function viewpointDe(topic: OBC.Topic) {
    for (const guid of topic.viewpoints) {
      const vp = viewpoints.list.get(guid);
      if (vp) return vp;
    }
    return undefined;
  }

  const urlsCaptura = new Map<string, string>();
  function capturaDe(topic: OBC.Topic): string | null {
    const vp = viewpointDe(topic);
    if (!vp) return null;
    const dados = viewpoints.snapshots.get(vp.snapshot);
    if (!dados) return null;
    const chave = `${vp.guid}:${dados.byteLength}`;
    const existente = urlsCaptura.get(chave);
    if (existente) return existente;
    const ext = viewpoints.getSnapshotExtension(vp.snapshot);
    const url = URL.createObjectURL(new Blob([dados as BlobPart], { type: `image/${ext}` }));
    urlsCaptura.set(chave, url);
    return url;
  }

  function elementosDe(topic: OBC.Topic): string[] {
    const vp = viewpointDe(topic);
    return vp ? [...vp.selectionComponents] : [];
  }

  // ---------- criação / edição ----------
  async function criar(dados: NovaNota) {
    const vp = viewpoints.create();
    vp.world = world;
    // Sem vp.title: o arquivo .bcfv no zip fica nomeado pelo GUID (acentos/barras no nome quebram outros leitores).

    if (dados.vincularSelecao) {
      const selecao = v.selecaoAtual();
      if (!OBC.ModelIdMapUtils.isEmpty(selecao)) {
        const guids = await fragments.modelIdMapToGuids(selecao);
        if (guids.length) vp.selectionComponents.add(...guids);
      }
    }
    vp.updateClippingPlanes();
    await vp.updateCamera(); // também tira a captura (snapshot) da tela atual

    const topic = bcf.create({
      title: dados.titulo || "Sem título",
      description: dados.descricao || undefined,
      type: dados.tipo,
      status: dados.status,
      priority: dados.prioridade,
      assignedTo: dados.responsavel || undefined,
      dueDate: dados.prazo,
      stage: dados.fase || undefined,
      labels: new Set(dados.disciplinas),
    });
    topic.viewpoints.add(vp.guid);
    if (dados.responsavel) bcf.config.users.add(dados.responsavel);
    avisar();
    return topic;
  }

  function atualizar(topic: OBC.Topic, dados: Partial<OBC.BCFTopic>) {
    topic.set({ ...dados, modifiedAuthor: bcf.config.author, modifiedDate: new Date() });
    avisar();
  }

  function comentar(topic: OBC.Topic, textoComentario: string) {
    const t = textoComentario.trim();
    if (!t) return;
    const vp = viewpointDe(topic);
    topic.createComment(t, vp?.guid);
    avisar();
  }

  function excluirComentario(topic: OBC.Topic, guid: string) {
    topic.comments.delete(guid);
    avisar();
  }

  /** Regrava câmera, elementos e captura do viewpoint da nota com o estado atual da tela. */
  async function atualizarVista(topic: OBC.Topic, incluirSelecao: boolean) {
    let vp = viewpointDe(topic);
    if (!vp) {
      vp = viewpoints.create();
      topic.viewpoints.add(vp.guid);
    }
    vp.world = world;
    if (incluirSelecao) {
      const selecao = v.selecaoAtual();
      if (!OBC.ModelIdMapUtils.isEmpty(selecao)) {
        vp.selectionComponents.clear();
        const guids = await fragments.modelIdMapToGuids(selecao);
        if (guids.length) vp.selectionComponents.add(...guids);
      }
    }
    vp.updateClippingPlanes();
    await vp.updateCamera();
    atualizar(topic, {});
  }

  function excluir(topic: OBC.Topic) {
    for (const guid of topic.viewpoints) {
      viewpoints.snapshots.delete(guid);
      viewpoints.list.delete(guid);
    }
    bcf.list.delete(topic.guid);
    avisar();
  }

  // ---------- navegação ----------
  /** Leva a câmera à vista da nota e seleciona os elementos vinculados. Retorna quantos foram achados. */
  async function irPara(topic: OBC.Topic) {
    const vp = viewpointDe(topic);
    if (!vp) return { achados: 0, total: 0 };
    vp.world = world;
    await vp.go({ transition: true, applyVisibility: false });
    const mapa = await vp.getSelectionMap();
    await v.selecionar(mapa);
    let achados = 0;
    for (const ids of Object.values(mapa)) achados += ids.size;
    return { achados, total: vp.selectionComponents.size };
  }

  async function isolarElementos(topic: OBC.Topic) {
    const vp = viewpointDe(topic);
    if (!vp) return;
    const mapa = await vp.getSelectionMap();
    await v.isolar(mapa);
  }

  // ---------- .bcf ----------
  async function exportar() {
    const blob = await bcf.export();
    const hoje = new Date().toISOString().slice(0, 10);
    baixar(blob, `notas-${hoje}.bcf`);
  }

  async function importar(arquivo: File) {
    const dados = new Uint8Array(await arquivo.arrayBuffer());
    const { topics, viewpoints: vps } = await bcf.load(dados);
    for (const vp of vps) vp.world = world;
    avisar();
    return topics.length;
  }

  // ---------- gravação automática (IndexedDB) ----------
  let temporizador: number | undefined;
  let carregando = false;
  function agendarGravacao() {
    if (carregando) return;
    window.clearTimeout(temporizador);
    temporizador = window.setTimeout(gravar, 600);
  }

  async function gravar() {
    try {
      if (bcf.list.size === 0) {
        await bancoApagar("notas");
        return;
      }
      const blob = await bcf.export();
      await bancoGravar("notas", await blob.arrayBuffer());
    } catch (erro) {
      console.warn("Não foi possível gravar as notas no navegador:", erro);
    }
  }

  async function restaurar() {
    const dados = await bancoLer("notas");
    if (!dados) return 0;
    carregando = true;
    try {
      const { topics, viewpoints: vps } = await bcf.load(new Uint8Array(dados));
      for (const vp of vps) vp.world = world;
      return topics.length;
    } finally {
      carregando = false;
      for (const f of ouvintes) f();
    }
  }

  return {
    bcf,
    viewpoints,
    get autor() {
      return localStorage.getItem(CHAVE_AUTOR) ?? "";
    },
    definirAutor,
    listar,
    capturaDe,
    elementosDe,
    viewpointDe,
    criar,
    atualizar,
    comentar,
    excluirComentario,
    atualizarVista,
    excluir,
    irPara,
    isolarElementos,
    exportar,
    importar,
    restaurar,
    aoMudar(f: () => void) {
      ouvintes.add(f);
    },
  };
}

// ---------- IndexedDB mínimo ----------
const NOME_BANCO = "leitor-ifc-limeira";

function abrirBanco(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const req = indexedDB.open(NOME_BANCO, 1);
    req.onupgradeneeded = () => req.result.createObjectStore("dados");
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
}

async function bancoOperar<T>(modo: IDBTransactionMode, f: (s: IDBObjectStore) => IDBRequest): Promise<T> {
  const db = await abrirBanco();
  return new Promise<T>((resolve, reject) => {
    const tx = db.transaction("dados", modo);
    const req = f(tx.objectStore("dados"));
    req.onsuccess = () => resolve(req.result as T);
    req.onerror = () => reject(req.error);
    tx.oncomplete = () => db.close();
  });
}

const bancoGravar = (chave: string, valor: ArrayBuffer) =>
  bancoOperar<void>("readwrite", (s) => s.put(valor, chave));
const bancoLer = (chave: string) => bancoOperar<ArrayBuffer | undefined>("readonly", (s) => s.get(chave));
const bancoApagar = (chave: string) => bancoOperar<void>("readwrite", (s) => s.delete(chave));
