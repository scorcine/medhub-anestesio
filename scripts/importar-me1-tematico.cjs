// Audita o ZIP sem publicar o arquivo original. Use --publicar com `vercel env run -e production`.
const assert = require("node:assert/strict");
const { readFile } = require("node:fs/promises");
const { resolve } = require("node:path");
const { unzipSync, zipSync, strFromU8, strToU8 } = require("fflate");
const { get, list, put } = require("@vercel/blob");
const { tracks } = require("../data/curriculum.json");

const PREFIX = "me1-tematico-v1";
const text = value => typeof value === "string" && !!value.trim();
const pad = n => String(n).padStart(2, "0");
const imagePattern = /^imagens\/p(0[1-9]|1[0-9])\/(me1_ponto_\d{2}_\d{3}(?:_rec|_rev)?_\d{2}\.png)$/;
const limit = 4_000_000;
const pngSignature = Buffer.from([137,80,78,71,13,10,26,10]);

function openZip(bytes) {
  const names = new Set();
  return unzipSync(bytes, {filter({name, originalSize}) {
    assert(!names.has(name), `Arquivo repetido: ${name}`);
    names.add(name);
    assert(originalSize < 32_000_000, `Entrada grande demais: ${name}`);
    return true;
  }});
}

function prepare(filename, bytes) {
  const contents = openZip(bytes);
  const json = name => JSON.parse(strFromU8(contents[name]));
  const bank = json("ME1.json");
  const revision = json("REVISAO.json");
  const { questoes } = bank;
  assert.equal(bank.versao_schema, "1.0");
  assert(Array.isArray(questoes) && questoes.length === bank.total_questoes);
  const reviewById = new Map(revision.itens.map(item => [item.id, item]));
  assert.equal(reviewById.size, questoes.length, "Relatório de revisão não corresponde ao banco");
  const points = new Map(tracks.find(track => track.id === "r1").topics.map(topic => [topic.point,{total:0, pontuaveis:0}]));
  const ids = new Set(), pictures = new Map();
  let illustrated = 0, gradable = 0;
  for (const q of questoes) {
    const check = (condition, field) => assert(condition, `${q.id}: ${field}`);
    const point = points.get(q.ponto);
    const n = q.origem?.numero_questao;
    check(q.nivel === "ME1" && point && Number.isInteger(n) && n > 0 && n <= 999 &&
      q.id === `me1-ponto-${pad(q.ponto)}-${String(n).padStart(3,"0")}` && !ids.has(q.id), "ID ou vínculo com o ponto inválido");
    ids.add(q.id);
    check(q.tipo === "multipla_escolha" && text(q.tema) && text(q.enunciado) &&
      text(q.comentario_geral), "enunciado, tema ou comentário ausente");
    check(q.origem.ano_prova === null || (Number.isInteger(q.origem.ano_prova) &&
      q.origem.ano_prova >= 1900 && q.origem.ano_prova <= new Date().getFullYear()), "ano inválido");
    check(Array.isArray(q.alternativas) && [4,5].includes(q.alternativas.length) &&
      q.alternativas.every((a,i) => a.id === "ABCDE"[i] && text(a.texto) && text(a.comentario)), "alternativas ou comentários inválidos");
    check(q.alternativas.some(a => a.id === q.gabarito), "gabarito sem alternativa correspondente");
    const editable = reviewById.get(q.id);
    check(editable?.ponto === q.ponto && editable.numero === n && editable.gabarito_versao_atual === q.gabarito &&
      editable.habilitada === q.habilitada_para_simulado && typeof q.habilitada_para_simulado === "boolean" &&
      q.habilitada_para_simulado === (q.alerta_revisao === null), "gabarito ou situação diverge do relatório de revisão");
    check(q.habilitada_para_simulado || text(q.revisao_editorial?.pendencia), "item sinalizado sem descrição da pendência");
    check(Array.isArray(q.imagens), "lista de imagens inválida");
    for (const img of q.imagens) {
      const match = imagePattern.exec(img.arquivo);
      const b = contents[img.arquivo] && Buffer.from(contents[img.arquivo]);
      check(match?.[1] === pad(q.ponto) && match[2].startsWith(q.id.replaceAll("-","_") + "_") &&
        !pictures.has(img.arquivo) && b?.subarray(0,8).equals(pngSignature) && b.length < limit &&
        b.toString("ascii",12,16) === "IHDR" && b.readUInt32BE(16) > 0 && b.readUInt32BE(20) > 0 &&
        b.subarray(-8,-4).toString("ascii") === "IEND", `imagem ausente, fora do ponto ou inválida: ${img.arquivo}`);
      check(img.posicao === "enunciado" || (img.posicao === "alternativa" &&
        q.alternativas.some(a => a.id === img.alternativa_id && (!a.imagem || a.imagem === img.arquivo))), "posição da imagem inválida");
      pictures.set(img.arquivo, b);
    }
    for (const a of q.alternativas) {
      const assigned = q.imagens.filter(img => img.posicao === "alternativa" && img.alternativa_id === a.id);
      check(assigned.length <= 1 && (a.imagem == null || assigned[0]?.arquivo === a.imagem), `figura não vinculada em ${a.id}`);
    }
    assert.deepEqual([...editable.imagens].map(i => typeof i === "string" ? i : i.arquivo).sort(),
      q.imagens.map(i => i.arquivo).sort(), `${q.id}: figuras divergem do relatório`);
    if (q.imagens.length) illustrated++;
    point.total++;
    if (q.habilitada_para_simulado) { gradable++; point.pontuaveis++; }
  }
  for (const [point,counts] of points) assert(counts.pontuaveis > 0, `Ponto ${point} sem questões pontuáveis`);
  assert.equal(pictures.size, Object.keys(contents).filter(name => /\.png$/i.test(name)).length, "Há PNGs não vinculados");
  const summary = revision.resumo;
  assert.deepEqual([questoes.length, questoes.length, gradable, questoes.length - gradable, pictures.size, illustrated],
    [summary.total, summary.comentadas, summary.habilitadas, summary.desabilitadas, summary.figuras, summary.questoes_com_figura]);
  console.log(JSON.stringify({ arquivo: filename, pontos: Object.fromEntries(points),
    total: questoes.length, pontuaveis: gradable, revisao: questoes.length - gradable, figuras: pictures.size }, null, 2));
  return { bank, pictures };
}

const normalize = s => s.normalize("NFC").toLocaleLowerCase("pt-BR").replace(/\s+/g," ").trim();
const signature = q => JSON.stringify([q.ponto,normalize(q.enunciado),q.alternativas.map(a=>normalize(a.texto)).sort()]);
const keyText = q => normalize(q.alternativas.find(a => a.id === q.gabarito)?.texto || "");

function withoutDuplicates(bank, previous) {
  const known = new Map();
  for (const q of previous) {
    const sig = signature(q);
    known.set(sig,[...(known.get(sig)||[]),q]);
  }
  const existing = new Set(previous.map(q => q.id));
  const blocked = new Map();
  const newBlocks = new Set();
  let omitted = 0;
  const conflicts = [];
  const questoes = bank.questoes.filter(q => {
    const sig = signature(q);
    // Figuras diferentes podem transformar enunciados idênticos em questões diferentes.
    const matches = q.imagens.length ? [] : (known.get(sig)||[]).filter(item=>!item.imagens?.length);
    if (matches.length) {
      for (const match of matches) {
        if (match.gabarito && keyText(match) !== keyText(q)) conflicts.push(`${q.id} × ${match.id}`);
        if (!q.habilitada_para_simulado && match.habilitada_para_simulado) {
          if (existing.has(match.id)) blocked.set(match.id,q.revisao_editorial.pendencia);
          else newBlocks.add(match.id);
        }
      }
      // Um gabarito histórico no ZIP não resolve automaticamente a ambiguidade já registrada no site.
      console.log(`Duplicata exata no mesmo ponto: ${q.id} → ${matches.map(item=>item.id).join(", ")} (IDs preservados)`);
      omitted++;
      return false;
    }
    known.set(sig,[...(known.get(sig)||[]),q]);
    return true;
  });
  assert(!conflicts.length, "Duplicatas com gabaritos divergentes: " + conflicts.join(", "));
  return {...bank, questoes:questoes.map(q=>newBlocks.has(q.id)?{...q,habilitada_para_simulado:false}:q),
    total_questoes:questoes.length, duplicatas_omitidas:omitted, bloqueios_de_pontuacao:Object.fromEntries(blocked)};
}

async function main() {
  const [filename, action] = process.argv.slice(2);
  assert(filename && [undefined, "--comparar", "--publicar"].includes(action),
    "Uso: node scripts/importar-me1-tematico.cjs <arquivo.zip> [--comparar|--publicar]");
  const {bank, pictures} = prepare(filename, await readFile(resolve(filename)));
  if (!action) { withoutDuplicates(bank, []); return; }
  const storeId = process.env.ME1_STORE_ID;
  assert(storeId && process.env.VERCEL_OIDC_TOKEN, "Execute com o ambiente Vercel do projeto.");
  const options = {storeId, access:"private"};
  const previous = [];
  for (const name of ["me1-questoes.zip","me1-ponto-01-revisado-v2.zip"]) {
    const old = await get(name, options);
    assert(old, `Banco anterior não encontrado: ${name}`);
    const data = openZip(new Uint8Array(await new Response(old.stream).arrayBuffer()));
    previous.push(...JSON.parse(strFromU8(data["ME1.json"])).questoes);
  }
  const names = new Set(previous.map(q=>q.id));
  assert(bank.questoes.every(q=>!names.has(q.id)), "ID reutilizado do banco publicado");
  const published = withoutDuplicates(bank, previous);
  console.log(`Banco temático a integrar: ${published.total_questoes} novas, sendo ${published.questoes.filter(q=>q.habilitada_para_simulado).length} pontuáveis. ${published.duplicatas_omitidas} duplicatas omitidas.`);
  for (const id of Object.keys(published.bloqueios_de_pontuacao)) console.log(`Questão já publicada destinada à revisão: ${id}`);
  if (action !== "--publicar") return;
  const files = new Map(published.questoes.flatMap(q => q.imagens.map(i => [
    `${PREFIX}/${i.arquivo}`, {data:pictures.get(i.arquivo), type:"image/png"}
  ])));
  const packed = zipSync({"ME1.json":strToU8(JSON.stringify(published))});
  assert(packed.length < limit, "O índice de questões excede o limite do endpoint");
  const listed = await list({storeId, prefix:PREFIX, limit:1000});
  assert(!listed.hasMore, "Resultado incompleto ao verificar arquivos publicados");
  const existing = new Map(listed.blobs.map(blob=>[blob.pathname,blob]));
  async function upload([name,{data,type}]) {
    if (!existing.has(name)) await put(name,data,{...options,contentType:type,addRandomSuffix:false,allowOverwrite:false});
    const stored = await get(name,{...options,useCache:false});
    assert(stored, `Não foi possível reler ${name}`);
    assert(Buffer.from(await new Response(stored.stream).arrayBuffer()).equals(Buffer.from(data)),
      `Arquivo publicado diverge de ${name}; use uma nova versão do pacote.`);
  }
  const entries = [...files];
  for (let i=0; i<entries.length; i+=8) await Promise.all(entries.slice(i,i+8).map(upload));
  // O índice passa a existir só quando todas as imagens já foram verificadas.
  await upload([`${PREFIX}.zip`,{data:packed,type:"application/zip"}]);
  console.log(`Upload verificado: ${published.total_questoes} questões e ${files.size} imagens.`);
}

main().catch(err=>{console.error(err.message); process.exitCode=1;});
