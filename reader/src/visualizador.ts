// Núcleo 3D: cena, carregamento de IFC/.frag, federação, seleção, propriedades e corte.
import * as THREE from "three";
import * as OBC from "@thatopen/components";
import * as OBF from "@thatopen/components-front";
import workerUrl from "@thatopen/fragments/worker?url";
import { LineMaterial } from "three/examples/jsm/lines/LineMaterial.js";

export const COR_FUNDO = "#e6eaee";
export const COR_SELECAO = "#ff8a00";
export const COR_PREENCHIMENTO_SECAO = "#4b5563";
export const COR_CONTORNO_SECAO = "#111111";

export interface Propriedade {
  nome: string;
  valor: string;
}

export interface GrupoPropriedades {
  titulo: string;
  itens: Propriedade[];
}

export interface DadosElemento {
  modelo: string;
  localId: number;
  categoria: string;
  nome: string;
  guid: string;
  grupos: GrupoPropriedades[];
}

export type Visualizador = Awaited<ReturnType<typeof criarVisualizador>>;

export async function criarVisualizador(container: HTMLElement) {
  const components = new OBC.Components();
  const worlds = components.get(OBC.Worlds);

  const world = worlds.create<
    OBC.SimpleScene,
    OBC.OrthoPerspectiveCamera,
    OBF.PostproductionRenderer
  >();

  world.scene = new OBC.SimpleScene(components);
  world.scene.setup();
  // Fundo sólido (não transparente) para as capturas das notas BCF saírem legíveis em outros programas.
  world.scene.three.background = new THREE.Color(COR_FUNDO);

  // preserveDrawingBuffer: as fotografias das notas e as imagens da revisão leem o quadro que está na tela
  // (com a transparência das disciplinas, que um render avulso não reproduz).
  world.renderer = new OBF.PostproductionRenderer(components, container, { preserveDrawingBuffer: true });
  world.camera = new OBC.OrthoPerspectiveCamera(components);
  await world.camera.controls.setLookAt(30, 22, 30, 0, 0, 0);

  components.init();

  // Pós-processamento (contornos) fica desligado. Para experimentar pelo console (F12):
  //   leitor.v.world.renderer.postproduction.enabled = true

  const grid = components.get(OBC.Grids).create(world);
  grid.config.color = new THREE.Color("#b9c1c9");

  // --- Fragments (formato interno da That Open) ---
  const fragments = components.get(OBC.FragmentsManager);
  fragments.init(workerUrl);

  world.camera.controls.addEventListener("update", () => fragments.core.update());
  world.onCameraChanged.add((camera) => {
    for (const [, model] of fragments.list) model.useCamera(camera.three);
    fragments.core.update(true);
  });
  fragments.list.onItemSet.add(({ value: model }) => {
    model.useCamera(world.camera.three);
    world.scene.three.add(model.object);
    // Informa ao worker quais planos de corte estão ativos (ele deixa de processar o que foi cortado).
    model.getClippingPlanesEvent = () => Array.from(world.renderer!.three.clippingPlanes) || [];
    fragments.core.update(true);
  });
  // Evita z-fighting entre faces coincidentes de modelos diferentes,
  // e liga cada material aos planos de corte (corte local, por material).
  fragments.core.models.materials.list.onItemSet.add(({ value: material }) => {
    if (!("isLodMaterial" in material && material.isLodMaterial)) {
      material.polygonOffset = true;
      material.polygonOffsetUnits = 1;
      material.polygonOffsetFactor = Math.random();
      material.clippingPlanes = world.renderer!.three.clippingPlanes || [];
    }
  });

  // --- Carregador de IFC (web-ifc em WebAssembly, servido localmente em /wasm/) ---
  const ifcLoader = components.get(OBC.IfcLoader);
  await ifcLoader.setup({
    autoSetWasm: false,
    wasm: { path: `${import.meta.env.BASE_URL}wasm/`, absolute: true },
  });

  // --- Seleção ---
  components.get(OBC.Raycasters).get(world);
  const highlighter = components.get(OBF.Highlighter);
  highlighter.setup({
    world,
    selectMaterialDefinition: {
      color: new THREE.Color(COR_SELECAO),
      opacity: 1,
      transparent: false,
      renderedFaces: 0,
    },
  });
  highlighter.multiple = "ctrlKey";
  highlighter.zoomToSelection = false;

  const hider = components.get(OBC.Hider);

  // --- Corte (planos de seção) ---
  const clipper = components.get(OBC.Clipper);
  clipper.enabled = false;
  // Corte por material: a seção preenchida fica exatamente no plano, em qualquer ângulo de câmera.
  // Precisa ser definido antes de criar qualquer plano.
  clipper.localClippingPlanes = true;
  let modoCorte = false;

  // Preenchimento e contorno da seção. Sem isto, o corte só "apaga" metade do modelo
  // e as peças ficam ocas (o IFC chega como superfícies, não como sólidos).
  const clipStyler = components.get(OBF.ClipStyler);
  clipStyler.world = world;
  clipStyler.styles.set("Secao", {
    linesMaterial: new LineMaterial({ color: COR_CONTORNO_SECAO, linewidth: 2 }),
    fillsMaterial: new THREE.MeshBasicMaterial({ color: COR_PREENCHIMENTO_SECAO, side: THREE.DoubleSide }),
  });
  clipper.list.onItemSet.add(({ key }) => {
    clipStyler.createFromClipping(key, { items: { Todos: { style: "Secao" } } });
  });

  let tipoPonteiro = "mouse";
  let ultimoToque = 0;
  let toqueX = 0;
  let toqueY = 0;
  container.addEventListener("pointerdown", (e) => (tipoPonteiro = e.pointerType));
  container.addEventListener("dblclick", () => {
    if (modoCorte && tipoPonteiro !== "touch") clipper.create(world);
  });
  // no tablet: dois toques rápidos no mesmo ponto criam o plano
  container.addEventListener("pointerup", (e) => {
    if (e.pointerType !== "touch" || !modoCorte) return;
    const agora = performance.now();
    if (agora - ultimoToque < 350 && Math.hypot(e.clientX - toqueX, e.clientY - toqueY) < 25) {
      clipper.create(world);
      ultimoToque = 0;
      return;
    }
    ultimoToque = agora;
    toqueX = e.clientX;
    toqueY = e.clientY;
  });
  window.addEventListener("keydown", (e) => {
    const alvo = e.target as HTMLElement;
    if (alvo.closest("input, textarea, select")) return;
    if (modoCorte && (e.code === "Delete" || e.code === "Backspace")) {
      clipper.delete(world);
    }
  });

  // --- Funções públicas ---

  /** Gera um id de modelo único dentro do FragmentsManager. */
  function idUnico(base: string) {
    const limpo = base.replace(/\.(ifc|frag)$/i, "").trim() || "modelo";
    let id = limpo;
    let n = 2;
    while (fragments.list.has(id)) id = `${limpo} (${n++})`;
    return id;
  }

  async function ajustarVista() {
    if (fragments.list.size === 0) return;
    await world.camera.fitToItems();
  }

  async function carregarIfc(arquivo: File, aoProgredir?: (p: number) => void) {
    const dados = new Uint8Array(await arquivo.arrayBuffer());
    const id = idUnico(arquivo.name);
    const primeiro = fragments.list.size === 0;
    // coordinate = true: usa as coordenadas compartilhadas do IFC, para modelos federados alinharem.
    const model = await ifcLoader.load(dados, true, id, {
      processData: {
        progressCallback: (p) => aoProgredir?.(p),
      },
    });
    model.object.userData.origem = "ifc";
    model.object.userData.arquivo = arquivo.name;
    if (primeiro) await ajustarVista();
    return model;
  }

  async function carregarFrag(arquivo: File) {
    const dados = new Uint8Array(await arquivo.arrayBuffer());
    const id = idUnico(arquivo.name);
    const primeiro = fragments.list.size === 0;
    const model = await fragments.core.load(dados, {
      modelId: id,
      camera: world.camera.three,
    });
    model.object.userData.origem = "frag";
    model.object.userData.arquivo = arquivo.name;
    if (primeiro) await ajustarVista();
    return model;
  }

  async function exportarFrag(modelId: string) {
    const model = fragments.list.get(modelId);
    if (!model) return;
    const buffer = await model.getBuffer(false);
    baixar(new Blob([buffer]), `${modelId}.frag`);
  }

  async function removerModelo(modelId: string) {
    await highlighter.clear("select");
    await fragments.core.disposeModel(modelId);
    fragments.core.update(true);
  }

  async function definirVisibilidadeModelo(modelId: string, visivel: boolean) {
    const model = fragments.list.get(modelId);
    if (!model) return;
    await model.setVisible(undefined, visivel);
    await fragments.core.update(true);
  }

  function alternarCorte(ativo?: boolean) {
    modoCorte = ativo ?? !modoCorte;
    clipper.enabled = modoCorte;
    clipper.visible = modoCorte;
    return modoCorte;
  }

  function limparCortes() {
    clipper.deleteAll();
  }

  async function mostrarTudo() {
    await hider.set(true);
  }

  async function isolar(mapa: OBC.ModelIdMap) {
    if (OBC.ModelIdMapUtils.isEmpty(mapa)) return;
    await hider.isolate(mapa);
  }

  function selecaoAtual(): OBC.ModelIdMap {
    return highlighter.selection.select ?? {};
  }

  async function selecionar(mapa: OBC.ModelIdMap) {
    await highlighter.clear("select");
    if (OBC.ModelIdMapUtils.isEmpty(mapa)) return;
    await highlighter.highlightByID("select", mapa, true, false);
  }

  /** Lê atributos e conjuntos de propriedades (Psets/quantidades) dos elementos. */
  async function lerPropriedades(mapa: OBC.ModelIdMap, limite = 20): Promise<DadosElemento[]> {
    const saida: DadosElemento[] = [];
    for (const [modelId, ids] of Object.entries(mapa)) {
      const model = fragments.list.get(modelId);
      if (!model) continue;
      if (saida.length >= limite) break;
      const lista = [...ids].slice(0, limite - saida.length);
      if (lista.length === 0) continue;
      const dados = await model.getItemsData(lista, {
        attributesDefault: true,
        relations: {
          IsDefinedBy: { attributes: true, relations: true },
          DefinesOccurrence: { attributes: false, relations: false },
        },
      });
      dados.forEach((item, i) => {
        saida.push(converterItem(modelId, lista[i], item as Record<string, unknown>));
      });
    }
    return saida;
  }

  // --- Vista e captura (usadas pelas notas do portal) ---
  // As coordenadas trocadas com o portal são as do IFC com Y para cima (a mesma convenção das notas BCF:
  // a câmera volta à base de coordenadas do primeiro modelo, como a That Open faz ao exportar um viewpoint).

  /** Câmera atual: posição, alvo, vetor "para cima" e abertura, nas coordenadas do projeto. */
  function vistaAtual() {
    const cam = world.camera.three;
    const inversa = fragments.baseCoordinationMatrix.clone().invert();
    const pos = cam.getWorldPosition(new THREE.Vector3()).applyMatrix4(inversa);
    const alvo = world.camera.controls.getTarget(new THREE.Vector3()).applyMatrix4(inversa);
    const fov = cam instanceof THREE.PerspectiveCamera ? cam.fov : 45;
    return { pos: pos.toArray(), alvo: alvo.toArray(), up: [0, 1, 0], fov };
  }

  /** Leva a câmera a uma vista gravada (coordenadas do projeto). */
  async function irParaVista(vista: { pos: number[]; alvo: number[]; fov?: number }, transicao = true) {
    const cam = world.camera.three;
    if (vista.fov && cam instanceof THREE.PerspectiveCamera && Math.abs(cam.fov - vista.fov) > 0.01) {
      cam.fov = vista.fov;
      cam.updateProjectionMatrix();
    }
    const base = fragments.baseCoordinationMatrix;
    const p = new THREE.Vector3().fromArray(vista.pos).applyMatrix4(base);
    const a = new THREE.Vector3().fromArray(vista.alvo).applyMatrix4(base);
    await world.camera.controls.setLookAt(p.x, p.y, p.z, a.x, a.y, a.z, transicao);
  }

  /**
   * Fotografia da tela (data URL), reduzida à largura máxima indicada. PNG para as notas (BCF), JPEG para miniaturas.
   * Lê o quadro logo depois de o próprio renderizador desenhá-lo: assim sai igual à tela (transparência das disciplinas
   * inclusive, que um render avulso não mostra). Se o quadro não vier, desenha um avulso.
   */
  function capturaDoQuadro(larguraMax = 1280, formato: "image/png" | "image/jpeg" = "image/png") {
    const r = world.renderer!;
    return new Promise<string>((resolve) => {
      let feito = false;
      const ler = () => {
        if (feito) return;
        feito = true;
        r.onAfterUpdate.remove(ouvinte);
        resolve(reduzir(r.three.domElement, larguraMax, formato));
      };
      // o quadro desenhado pelo próprio renderizador (todas as passagens) fica no buffer: lê no tique seguinte
      const ouvinte = () => setTimeout(ler, 30);
      r.onAfterUpdate.add(ouvinte);
      r.needsUpdate = true;
      setTimeout(ler, 2500);
    });
  }

  function captura(larguraMax = 1280, formato: "image/png" | "image/jpeg" = "image/png") {
    const canvas = world.renderer!.three.domElement;
    world.renderer!.three.render(world.scene.three, world.camera.three);
    return reduzir(canvas, larguraMax, formato);
  }

  function reduzir(canvas: HTMLCanvasElement, larguraMax: number, formato: "image/png" | "image/jpeg") {
    if (canvas.width <= larguraMax && formato === "image/png") return canvas.toDataURL(formato);
    const k = Math.min(1, larguraMax / canvas.width);
    const reduzido = document.createElement("canvas");
    reduzido.width = Math.round(canvas.width * k);
    reduzido.height = Math.round(canvas.height * k);
    const ctx = reduzido.getContext("2d")!;
    ctx.fillStyle = COR_FUNDO;
    ctx.fillRect(0, 0, reduzido.width, reduzido.height);
    ctx.drawImage(canvas, 0, 0, reduzido.width, reduzido.height);
    return reduzido.toDataURL(formato, 0.85);
  }

  /** Espera o worker do Fragments terminar de atualizar a vista (antes de fotografar). */
  async function estabilizar() {
    // numa moldura fora da tela o navegador pode segurar os quadros: o tempo-limite garante que segue
    const quadro = () =>
      new Promise<void>((r) => {
        requestAnimationFrame(() => r());
        setTimeout(r, 100);
      });
    await fragments.core.update(true);
    await quadro();
    await quadro();
    await fragments.core.update(true);
    await new Promise((r) => setTimeout(r, 150));
  }

  // --- Corte das notas: plano { n, c } nas coordenadas do projeto (n·x + c ≥ 0 fica visível, como no three.js e no BCF) ---
  function matrizNormal(m: THREE.Matrix4) {
    return new THREE.Matrix3().getNormalMatrix(m);
  }
  /** Aplica o corte de uma nota (substitui os cortes atuais); null tira todos. */
  function aplicarCorte(corte: { n: number[]; c: number } | null) {
    clipper.deleteAll();
    if (!corte) return;
    const base = fragments.baseCoordinationMatrix;
    const n = new THREE.Vector3().fromArray(corte.n).normalize();
    const ponto = n.clone().multiplyScalar(-corte.c).applyMatrix4(base);
    const normal = n.applyMatrix3(matrizNormal(base)).normalize();
    clipper.createFromNormalAndCoplanarPoint(world, normal, ponto);
    clipper.visible = modoCorte;
  }
  /** Primeiro plano de corte ativo, nas coordenadas do projeto (ou null). */
  function corteAtual(): { n: number[]; c: number } | null {
    const plano = [...clipper.list.values()][0];
    if (!plano) return null;
    const inversa = fragments.baseCoordinationMatrix.clone().invert();
    const p3 = plano.three as THREE.Plane;
    const ponto = p3.normal.clone().multiplyScalar(-p3.constant).applyMatrix4(inversa);
    const n = p3.normal.clone().applyMatrix3(matrizNormal(inversa)).normalize();
    return { n: n.toArray(), c: -n.dot(ponto) };
  }

  /** GUIDs IFC dos elementos selecionados. */
  async function guidsSelecionados(): Promise<string[]> {
    const mapa = selecaoAtual();
    if (OBC.ModelIdMapUtils.isEmpty(mapa)) return [];
    return (await fragments.modelIdMapToGuids(mapa)).filter(Boolean);
  }

  /** Seleciona os elementos pelos GUIDs IFC; devolve o mapa do que foi achado nos modelos abertos. */
  async function selecionarGuids(guids: string[]) {
    const achado = guids.length ? await fragments.guidsToModelIdMap(guids) : {};
    // só os modelos onde algum elemento foi achado (os outros vêm como conjuntos vazios)
    const mapa: OBC.ModelIdMap = {};
    for (const [id, ids] of Object.entries(achado)) if (ids.size) mapa[id] = ids;
    await selecionar(mapa);
    return mapa;
  }

  /**
   * Transparência de um modelo inteiro (1 = opaco). Atenção: o Highlighter, ao trocar a seleção, devolve a opacidade
   * original dos modelos — quem usa transparência a reaplica depois de selecionar (ver portal.ts).
   */
  const transparentes = new Set<string>();
  async function definirOpacidadeModelo(modelId: string, opacidade: number) {
    const model = fragments.list.get(modelId);
    if (!model) return;
    if (opacidade >= 1) {
      if (!transparentes.delete(modelId)) return;
      await model.resetOpacity(undefined);
    } else {
      transparentes.add(modelId);
      await model.setOpacity(undefined, Math.max(0.05, opacidade));
    }
    await fragments.core.update(true);
  }
  fragments.list.onItemDeleted.add((id) => transparentes.delete(String(id)));

  /** Enquadra os elementos indicados (ou todos os modelos, sem mapa). */
  async function enquadrar(mapa?: OBC.ModelIdMap) {
    if (fragments.list.size === 0) return;
    if (mapa && !OBC.ModelIdMapUtils.isEmpty(mapa)) await world.camera.fitToItems(mapa);
    else await world.camera.fitToItems();
  }

  /** Fecha todos os modelos abertos. */
  async function fecharTodos() {
    await highlighter.clear("select");
    await hider.set(true);
    clipper.deleteAll();
    for (const id of [...fragments.list.keys()]) await fragments.core.disposeModel(id);
    fragments.core.update(true);
  }

  return {
    components,
    world,
    fragments,
    highlighter,
    hider,
    clipper,
    vistaAtual,
    irParaVista,
    captura,
    capturaDoQuadro,
    estabilizar,
    aplicarCorte,
    corteAtual,
    guidsSelecionados,
    selecionarGuids,
    definirOpacidadeModelo,
    enquadrar,
    fecharTodos,
    carregarIfc,
    carregarFrag,
    exportarFrag,
    removerModelo,
    definirVisibilidadeModelo,
    ajustarVista,
    alternarCorte,
    limparCortes,
    mostrarTudo,
    isolar,
    selecaoAtual,
    selecionar,
    lerPropriedades,
    get modoCorte() {
      return modoCorte;
    },
  };
}

// ---------- auxiliares ----------

export function baixar(blob: Blob, nome: string) {
  const a = document.createElement("a");
  a.href = URL.createObjectURL(blob);
  a.download = nome;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(a.href), 2000);
}

type Bruto = Record<string, unknown>;

function ehAtributo(v: unknown): v is { value: unknown; type?: string } {
  return typeof v === "object" && v !== null && !Array.isArray(v) && "value" in v;
}

function texto(v: unknown): string {
  if (v === null || v === undefined) return "";
  if (typeof v === "number") {
    return Number.isInteger(v) ? String(v) : v.toLocaleString("pt-BR", { maximumFractionDigits: 4 });
  }
  if (typeof v === "boolean") return v ? "Sim" : "Não";
  return String(v);
}

function valorDe(obj: Bruto, chave: string): string {
  const v = obj[chave];
  return ehAtributo(v) ? texto(v.value) : "";
}

/** Valor de uma propriedade IFC: NominalValue (Pset) ou *Value (quantidades). */
function valorPropriedade(p: Bruto): string {
  if (ehAtributo(p.NominalValue)) return texto(p.NominalValue.value);
  for (const [k, v] of Object.entries(p)) {
    if (/Value$/.test(k) && ehAtributo(v)) return texto(v.value);
  }
  if (Array.isArray(p.ListValues)) {
    return (p.ListValues as unknown[]).map((x) => (ehAtributo(x) ? texto(x.value) : "")).join(", ");
  }
  return "";
}

const IGNORAR = new Set(["_category", "_localId", "_guid", "IsDefinedBy", "DefinesOccurrence"]);

function converterItem(modelo: string, localId: number, item: Bruto): DadosElemento {
  const categoria = valorDe(item, "_category");
  const guid = valorDe(item, "_guid") || valorDe(item, "GlobalId");
  const nome = valorDe(item, "Name") || valorDe(item, "ObjectType") || categoria;

  const atributos: Propriedade[] = [];
  for (const [k, v] of Object.entries(item)) {
    if (IGNORAR.has(k) || k.startsWith("_")) continue;
    if (ehAtributo(v)) {
      const t = texto(v.value);
      if (t !== "") atributos.push({ nome: k, valor: t });
    }
  }

  const grupos: GrupoPropriedades[] = [{ titulo: "Atributos", itens: atributos }];

  const definicoes = Array.isArray(item.IsDefinedBy) ? (item.IsDefinedBy as Bruto[]) : [];
  for (const def of definicoes) {
    const titulo = valorDe(def, "Name") || valorDe(def, "_category") || "Propriedades";
    const filhos = (Array.isArray(def.HasProperties) ? def.HasProperties : def.Quantities) as Bruto[] | undefined;
    if (!Array.isArray(filhos)) continue;
    const itens = filhos
      .map((p) => ({ nome: valorDe(p, "Name"), valor: valorPropriedade(p) }))
      .filter((p) => p.nome);
    if (itens.length) grupos.push({ titulo, itens });
  }

  return { modelo, localId, categoria, nome, guid, grupos };
}
