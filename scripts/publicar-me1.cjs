const fs = require("node:fs");
const path = require("node:path");
const { get, list, put } = require("@vercel/blob");

const [folder, action] = process.argv.slice(2);
if (!folder || ![undefined, "--upload"].includes(action)) {
  throw Error("Uso: node scripts/publicar-me1.cjs <pasta P1 a P19> [--upload]");
}

const files = Array.from({ length: 19 }, (_, i) => {
  const point = i + 1;
  const number = String(point).padStart(2, "0");
  const source = path.resolve(folder, `P${point}.pdf`);
  const header = Buffer.alloc(5);
  const fd = fs.openSync(source, "r");
  let size;
  try {
    size = fs.fstatSync(fd).size;
    if (fs.readSync(fd, header, 0, header.length, 0) !== header.length || header.toString() !== "%PDF-") {
      throw Error(`PDF inválido: P${point}.pdf`);
    }
  } finally { fs.closeSync(fd); }
  return {
    source, size,
    item: {
      id: `questoes-pdf:me1:${point}`, title: `Questões do Ponto ${point}`,
      year: "r1", exam: "residencia", topic: `ponto-${number}`,
      kind: "PDF", questionPdf: true, summary: `P${point}.pdf`, remote: `me1-p${number}.pdf`
    }
  };
});

console.log(`${files.length} PDFs, ${files.reduce((sum, file) => sum + file.size, 0)} bytes.`);
if (action !== "--upload") process.exit(0);

const storeId = process.env.ME1_STORE_ID;
if (!storeId || !process.env.VERCEL_OIDC_TOKEN) {
  throw Error("Execute pelo ambiente do projeto MedHub-Anestesio, com o Blob privado conectado.");
}
const options = { access: "private", storeId };

async function publish() {
  const { blobs } = await list({ storeId, prefix: "me1-" });
  const existing = new Set(blobs.map(blob => blob.pathname));
  async function upload(name, data, contentType) {
    if (existing.has(name)) {
      const current = await get(name, { ...options, useCache: false });
      if (!current?.stream || !data.equals(Buffer.from(await new Response(current.stream).arrayBuffer()))) {
        throw Error(`${name} já existe com outro conteúdo.`);
      }
    } else {
      await put(name, data, { ...options, contentType });
    }
    console.log(`Verificado: ${name}`);
  }
  for (const { source, item } of files) {
    await upload(item.remote, fs.readFileSync(source), "application/pdf");
  }
  const catalog = Buffer.from(JSON.stringify({ materials: files.map(({ item }) => item) }));
  await upload("me1-catalogo.json", catalog, "application/json");
}
publish().catch(err => { console.error(err.message); process.exitCode = 1; });
