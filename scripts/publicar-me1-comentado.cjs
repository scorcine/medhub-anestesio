const { readFile, realpath, writeFile } = require("node:fs/promises");
const { dirname, isAbsolute, join, relative, sep } = require("node:path");
const { zipSync } = require("fflate");

const [action, draftFile, ...reviewFiles] = process.argv.slice(2);
const blobName = "me1-questoes.zip";
const text = value => typeof value === "string" && value.trim().length > 0;
const readJson = async file => JSON.parse(await readFile(file, "utf8"));
const https = value => {
  try { return new URL(value).protocol === "https:"; }
  catch { return false; }
};

async function main() {
  if (!["--build", "--upload"].includes(action) || !draftFile || !reviewFiles.length) {
    throw Error("Uso: node scripts/publicar-me1-comentado.cjs --build|--upload <rascunho.json> <lote.json> [outros lotes.json]");
  }
  const output = dirname(await realpath(draftFile));
  const repo = await realpath(join(__dirname, ".."));
  const location = relative(repo, output);
  if (!isAbsolute(location) && location!==".." && !location.startsWith(".." + sep)) {
    throw Error("Mantenha o rascunho e o pacote fora do repositório.");
  }
  const { questoes: draft } = await readJson(draftFile);
  if (!Array.isArray(draft)) throw Error("Rascunho sem lista de questões.");
  const points = new Set(), ids = new Set(), questoes = [];
  for (const file of reviewFiles) {
    const { ponto, tema, itens, fontes } = await readJson(file);
    if (!Number.isInteger(ponto) || ponto<1 || ponto>19 || !text(tema) || points.has(ponto) || !itens || !fontes) {
      throw Error("Lote inválido ou duplicado.");
    }
    points.add(ponto);
    const source = draft.filter(q => q.ponto === ponto);
    const numbers = new Set(source.map(q => q.origem?.numero_questao));
    if (!source.length || source.length!==numbers.size || source.length!==Object.keys(itens).length) {
      throw Error(`Ponto ${ponto}: revisão incompleta ou numeração duplicada.`);
    }
    for (const q of source) {
      const num = q.origem?.numero_questao;
      const entry = itens[num];
      if (!Array.isArray(entry) || entry.length!==4 || !text(q.id) || ids.has(q.id) || !text(q.enunciado) ||
          !Array.isArray(q.alternativas) || q.alternativas.length<2 ||
          q.alternativas.some(a => !text(a.id) || !text(a.texto)) ||
          new Set(q.alternativas.map(a => a.id)).size!==q.alternativas.length ||
          q.revisao?.formato || q.revisao?.imagem?.length || q.revisao?.referencia_a_figura) {
        throw Error(`Ponto ${ponto}, questão ${num}: confira estrutura, numeração e figuras antes de publicar.`);
      }
      const [gabarito, como_pensar, comentario_geral, refs] = entry;
      if ((gabarito!==null && !q.alternativas.some(a => a.id===gabarito)) ||
          !text(como_pensar) || !text(comentario_geral) || !Array.isArray(refs) || !refs.length) {
        throw Error(`Ponto ${ponto}, questão ${num}: revisão sem resposta válida, comentário ou referência.`);
      }
      const referencias = refs.map(ref => {
        const [title, url] = fontes[ref] || [];
        if (!text(title) || !https(url)) throw Error(`Ponto ${ponto}: referência inválida.`);
        return { title, url };
      });
      ids.add(q.id);
      questoes.push({
        id: q.id, nivel: "ME1", ponto, tema, enunciado: q.enunciado, alternativas: q.alternativas,
        gabarito, como_pensar, comentario_geral, referencias, habilitada_para_simulado: gabarito!==null,
        origem: { identificacao_prova: `ME1 · Ponto ${ponto} · Questão ${num}`, numero_questao: num }
      });
    }
  }
  questoes.sort((a,b) => a.ponto-b.ponto || a.origem.numero_questao-b.origem.numero_questao);
  const json = Buffer.from(JSON.stringify({ questoes }));
  const zip = Buffer.from(zipSync({ "ME1.json": json }, { mtime: new Date(2026, 0, 1) }));
  const graded = questoes.filter(q => q.habilitada_para_simulado).length;
  console.log(`${questoes.length} questões: ${graded} com gabarito, ${questoes.length-graded} para revisão · ZIP de ${zip.length} bytes.`);
  if (action === "--build") {
    await writeFile(join(output, "ME1.json"), json);
    await writeFile(join(output, blobName), zip);
    return;
  }
  const storeId = process.env.ME1_STORE_ID;
  if (!storeId || !process.env.VERCEL_OIDC_TOKEN) throw Error("Execute com o ambiente Vercel do acervo privado.");
  const { get, put } = require("@vercel/blob");
  const options = { access: "private", storeId };
  const getCurrent = () => get(blobName, { ...options, useCache: false });
  const matches = async blob => blob?.stream && zip.equals(Buffer.from(await new Response(blob.stream).arrayBuffer()));
  const current = await getCurrent();
  if (current) {
    if (!(await matches(current))) throw Error("Já existe outro pacote no acervo privado; nenhuma substituição foi feita.");
  } else {
    await put(blobName, zip, { ...options, contentType: "application/zip" });
    if (!(await matches(await getCurrent()))) throw Error("O pacote enviado não pôde ser verificado.");
  }
  console.log("Pacote verificado no acervo privado.");
}

main().catch(err => { console.error(err.message); process.exitCode = 1; });
