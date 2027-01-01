const { readFile } = require("node:fs/promises");
const { unzipSync, zipSync } = require("fflate");

const catalogName = "me1-simulados-v1.json";
const partSize = 4_000_000;
const text = value => typeof value === "string" && value.trim();
const imagePath = /^imagens\/(?:[a-z0-9_-]+\/)*[a-z0-9_-]+\.(png|jpe?g|webp)$/i;

async function build(filename) {
  const zip = unzipSync(await readFile(filename));
  const source = JSON.parse(Buffer.from(zip["ME1.json"]));
  const revision = JSON.parse(Buffer.from(zip["REVISAO.json"]));
  if (!Array.isArray(source.questoes) || !source.questoes.length || source.total_questoes!==source.questoes.length) {
    throw Error("Total de questões incompatível com o JSON.");
  }
  const groups = new Map(), ids = new Set(), flagged = new Set();
  for (const q of source.questoes) {
    const origin=q.origem, title=origin?.identificacao_prova?.trim(), year=origin?.ano_prova, num=origin?.numero_questao;
    if(q.nivel!=="ME1" || !text(q.id) || ids.has(q.id) || !title || !Number.isInteger(year) || !Number.isInteger(num) || num<1 ||
       !text(q.enunciado) || !text(q.comentario_geral) || typeof q.habilitada_para_simulado!=="boolean" ||
       !Array.isArray(q.alternativas) || q.alternativas.length!==4 ||
       q.alternativas.some((a,i)=>a?.id!=="ABCD"[i]||!text(a.texto)||!text(a.comentario)) ||
       !q.alternativas.some(a=>a.id===q.gabarito)) throw Error("Questão inválida: "+q.id);
    ids.add(q.id);
    if(!q.habilitada_para_simulado) flagged.add(q.id);
    const groupId = "simulado:"+JSON.stringify(["me1",year,title]);
    if(!groups.has(groupId)) groups.set(groupId,{title,year,questions:[],images:new Map()});
    const group=groups.get(groupId);
    for (const path of [...(q.imagens||[]).map(i=>i.arquivo), ...q.alternativas.map(a=>a.imagem).filter(Boolean)]) {
      if(!imagePath.test(path) || !zip[path]?.length) throw Error("Figura referenciada inválida: "+q.id);
      group.images.set(path,zip[path]);
    }
    group.questions.push({
      id:q.id,nivel:q.nivel,tema:q.tema,enunciado:q.enunciado,alternativas:q.alternativas,
      gabarito:q.gabarito,como_pensar:q.como_pensar,comentario_geral:q.comentario_geral,
      imagens:q.imagens,alerta_revisao:q.alerta_revisao,habilitada_para_simulado:q.habilitada_para_simulado,
      referencias_complementares:q.referencias_complementares,
      origem:{identificacao_prova:title,ano_prova:year,numero_questao:num}
    });
  }
  const reviewIds=new Set(revision.questoes_para_revisao?.map(q=>q.id));
  if (revision.total!==ids.size || revision.habilitadas!==ids.size-flagged.size || revision.simulados!==groups.size ||
      flagged.size!==reviewIds.size || [...flagged].some(id=>!reviewIds.has(id))) {
    throw Error("As marcações não conferem com REVISAO.json.");
  }
  const assets = new Map(), exams = [];
  for(const [id,group] of [...groups].sort((a,b)=>a[1].year-b[1].year || a[1].title.localeCompare(b[1].title,"pt-BR",{numeric:true}))) {
    group.questions.sort((a,b)=>a.origem.numero_questao-b.origem.numero_questao);
    if(group.questions.some((q,i)=>q.origem.numero_questao!==i+1)) throw Error("Numeração incompleta em "+group.title);
    const data=Buffer.from(JSON.stringify({total_questoes:group.questions.length,questoes:group.questions}));
    const zipBytes=Buffer.from(zipSync({
      "ME1.json": data,
      ...Object.fromEntries([...group.images].map(([path,bytes])=>[path,[bytes,{level:0}]]))
    },{mtime:new Date(2026,0,1)}));
    const parts=[];
    const examNumber=String(exams.length+1).padStart(3,"0");
    for(let i=0;i<zipBytes.length;i+=partSize) {
      const name=`me1-simulados-v1-${examNumber}-${String(parts.length+1).padStart(2,"0")}.bin`;
      const part=zipBytes.subarray(i,i+partSize);
      assets.set(name,part);
      parts.push({name,bytes:part.length});
    }
    exams.push({id,title:group.title,year:group.year,area:"me1",questions:group.questions.length,
      gradable:group.questions.filter(q=>q.habilitada_para_simulado).length,parts});
  }
  assets.set(catalogName,Buffer.from(JSON.stringify({version:1,exams})));
  console.log(`${exams.length} simulados, ${ids.size} questões, ${ids.size-flagged.size} pontuáveis; ${assets.size-1} partes e 1 catálogo.`);
  return assets;
}

async function main() {
  const [action, source] = process.argv.slice(2);
  if (!["--check","--upload"].includes(action) || !source) {
    throw Error("Uso: node scripts/publicar-simulados-me1.cjs --check|--upload <arquivo.zip>");
  }
  const assets=await build(source);
  if(action==="--check") return;
  const storeId=process.env.ME1_STORE_ID;
  if(!storeId||!process.env.VERCEL_OIDC_TOKEN) throw Error("Execute com o ambiente Vercel do acervo ME1.");
  const { get, put }=require("@vercel/blob");
  const options={access:"private",storeId};
  async function upload(name,data) {
    const read=()=>get(name,{...options,useCache:false});
    let remote=await read();
    if(!remote) {
      await put(name,data,{...options,contentType:name===catalogName?"application/json":"application/octet-stream"});
      remote=await read();
    }
    if(!remote?.stream||!data.equals(Buffer.from(await new Response(remote.stream).arrayBuffer()))) {
      throw Error("Arquivo remoto divergente: "+name);
    }
  }
  const parts=[...assets].filter(([name])=>name!==catalogName);
  for(let i=0;i<parts.length;i+=4) await Promise.all(parts.slice(i,i+4).map(([name,data])=>upload(name,data)));
  await upload(catalogName,assets.get(catalogName));
  console.log("Partes conferidas e catálogo publicado.");
}
main().catch(err=>{console.error(err.message);process.exitCode=1;});
