// Faz o papel do portal para testar o leitor sem o front novo: abre o leitor numa moldura
// (?portal=1), espera o "pronto" e manda "abrir" com o modelo por dados ou por URL.
// Fica fora do build de produção: copie esta pasta para <READER_DIST>/teste-portal/ só para testar.
const moldura = document.getElementById("moldura");
const log = document.getElementById("log");
const campoArquivo = document.getElementById("arquivo");
const origem = location.origin;
const UUID_PADRAO = "00000000-0000-4000-8000-000000000000";

const estado = { mensagens: [], erro: null };
window.__teste = estado;
let aoFicarPronto = null;

function anotar(texto) {
  log.textContent += `${new Date().toLocaleTimeString()}  ${texto}\n`;
  log.scrollTop = log.scrollHeight;
}

async function bytesDe(nome) {
  const resposta = await fetch(nome);
  if (!resposta.ok) throw new Error(`${nome}: ${resposta.status}`);
  return resposta.arrayBuffer();
}

async function arquivosDe(modo) {
  const id = campoArquivo.value.trim() || UUID_PADRAO;
  switch (modo) {
    case "dados-ifc":
      return [{ nome: "modelo.ifc", rotulo: "ARQ", dados: await bytesDe("modelo.ifc") }];
    case "dados-frag":
      return [{ nome: "modelo.frag", rotulo: "ARQ", dados: await bytesDe("modelo.frag") }];
    case "url-frag":
      return [{ nome: "modelo.frag", rotulo: "ARQ", url: `/api/v1/files/${id}/fragments` }];
    case "url-ifc":
      return [{ nome: "modelo.ifc", rotulo: "ARQ", url: `/api/v1/files/${id}?ver=1` }];
    default:
      throw new Error(`modo desconhecido: ${modo}`);
  }
}

function abrir(arquivos) {
  const mensagem = {
    cde: "leitor",
    tipo: "abrir",
    titulo: "Projeto de teste",
    subtitulo: "Portal simulado",
    usuario: "Teste",
    arquivos,
    nota: { pode: true, motivo: "", ajuda: "", tipos: [{ id: "comment", nome: "Comentário" }], padrao: "comment", limeira: true, rev: "P01" },
    notas: [],
    janela: false,
  };
  moldura.contentWindow.postMessage(mensagem, origem);
  anotar(`portal → leitor: abrir (${arquivos.map((a) => (a.dados ? "dados" : "url")).join(", ")})`);
}

window.addEventListener("message", (e) => {
  if (e.origin !== origem || e.source !== moldura.contentWindow) return;
  if (!e.data || e.data.cde !== "leitor") return;
  estado.mensagens.push(e.data.tipo);
  anotar(`leitor → portal: ${e.data.tipo}`);
  if (e.data.tipo === "pronto" && aoFicarPronto) {
    const seguir = aoFicarPronto;
    aoFicarPronto = null;
    seguir();
  }
});

async function iniciar(modo) {
  estado.mensagens = [];
  estado.erro = null;
  try {
    const arquivos = await arquivosDe(modo);
    aoFicarPronto = () => abrir(arquivos);
    moldura.src = `../index.html?portal=1&origem=${encodeURIComponent(origem)}&t=${Date.now()}`;
  } catch (erro) {
    estado.erro = String(erro);
    anotar(`erro: ${erro}`);
  }
}

for (const botao of document.querySelectorAll("button[data-modo]")) {
  botao.addEventListener("click", () => iniciar(botao.dataset.modo));
}
const modoInicial = new URLSearchParams(location.search).get("modo");
if (modoInicial) iniciar(modoInicial);
