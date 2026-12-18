// Copia os binários WebAssembly do web-ifc para public/wasm/,
// para o leitor funcionar sem depender do unpkg (auto-hospedado).
import { copyFileSync, mkdirSync, readdirSync } from "node:fs";
import { join } from "node:path";

const origem = join("node_modules", "web-ifc");
const destino = join("public", "wasm");
mkdirSync(destino, { recursive: true });

for (const arquivo of readdirSync(origem)) {
  if (arquivo.endsWith(".wasm") && !arquivo.includes("node")) {
    copyFileSync(join(origem, arquivo), join(destino, arquivo));
    console.log(`wasm copiado: ${arquivo}`);
  }
}
