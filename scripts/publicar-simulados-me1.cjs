const { readFile } = require("node:fs/promises");
const { unzipSync, zipSync } = require("fflate");

const partSize = 4_000_000;
const text = value => typeof value === "string" && value.trim();
const imagePath = /^imagens\/(?:[a-z0-9_-]+\/)*[a-z0-9_-]+\.(png|jpe?g|webp)$/i;
const pointName = "me1-ponto-01-revisado-v2.zip";
const pngSignature = Buffer.from([137,80,78,71,13,10,26,10]);

function validImage(path,bytes) {
  if(!imagePath.test(path)||!bytes?.length||bytes.length>8*1024*1024) return false;
  const b=Buffer.from(bytes.buffer,bytes.byteOffset,bytes.byteLength);
  if(/\.png$/i.test(path)) return b.length>24&&b.subarray(0,8).equals(pngSignature)&&b.toString("ascii",12,16)==="IHDR";
  if(/\.jpe?g$/i.test(path)) return b[0]===255&&b[1]===216&&b[2]===255;
  return b.toString("ascii",0,4)==="RIFF"&&b.toString("ascii",8,12)==="WEBP";
}

async function build(filename) {
  const zip = unzipSync(await readFile(filename));
  const source = JSON.parse(Buffer.from(zip["ME1.json"]));
  const revision = JSON.parse(Buffer.from(zip["REVISAO.json"]));
  const reviewed=Array.isArray(revision.historico_alteracoes);
  const version=reviewed?2:1, prefix=`me1-simulados-v${version}`, catalogName=prefix+".json";
  const audit=new Map((revision.historico_alteracoes||[]).map(row=>[row.id,row]));
  if (!Array.isArray(source.questoes) || !source.questoes.length || source.total_questoes!==source.questoes.length) {
    throw Error("Total de questões incompatível com o JSON.");
  }
  const groups = new Map(), ids = new Set(), flagged = new Set();
  const pointQuestions=[], pointImages=new Map(), imagesById=new Map(), checkedImages=new Set();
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
    const images=q.imagens||[];
    if(!Array.isArray(images)||images.some(i=>!i||!(i.posicao==="enunciado"||
        (i.posicao==="alternativa"&&q.alternativas.some(a=>a.id===i.alternativa_id))))) {
      throw Error("Posição de figura inválida: "+q.id);
    }
    if(q.alternativas.some(a=>new Set([a.imagem,...images.filter(i=>i.posicao==="alternativa"&&i.alternativa_id===a.id).map(i=>i.arquivo)].filter(Boolean)).size>1)) {
      throw Error("Mais de uma figura para a mesma alternativa: "+q.id);
    }
    const paths=new Set([...images.map(i=>i.arquivo), ...q.alternativas.map(a=>a.imagem).filter(Boolean)]);
    if(paths.size) imagesById.set(q.id,paths);
    for (const path of paths) {
      if(!checkedImages.has(path)&&!validImage(path,zip[path])) throw Error("Figura referenciada inválida: "+q.id);
      checkedImages.add(path);
      group.images.set(path,zip[path]);
    }
    const entry=audit.get(q.id);
    if(entry&&entry.gabarito_versao_revista!==q.gabarito) throw Error("Gabarito diverge do histórico: "+q.id);
    const item={
      id:q.id,nivel:q.nivel,tema:q.tema,enunciado:q.enunciado,alternativas:q.alternativas,
      gabarito:q.gabarito,como_pensar:q.como_pensar,comentario_geral:q.comentario_geral,
      imagens:q.imagens,alerta_revisao:q.alerta_revisao,habilitada_para_simulado:q.habilitada_para_simulado,
      referencias_complementares:q.referencias_complementares,
      ...(entry&&["reformulada","gabarito_corrigido"].includes(entry.tipo)?{versao_resposta:2}:{}),
      origem:{identificacao_prova:title,ano_prova:year,numero_questao:num}
    };
    group.questions.push(item);
    if(reviewed&&q.ponto===1) {
      pointQuestions.push({...item,ponto:q.ponto});
      for(const path of paths) pointImages.set(path,zip[path]);
    }
  }
  const reviewIds=new Set(revision.questoes_para_revisao?.map(q=>q.id));
  if (revision.total!==ids.size || revision.habilitadas!==ids.size-flagged.size || revision.simulados!==groups.size ||
      (!reviewed&&(flagged.size!==reviewIds.size||[...flagged].some(id=>!reviewIds.has(id))))) {
    throw Error("As marcações não conferem com REVISAO.json.");
  }
  if(reviewed) {
    const imageAudit=new Map((revision.auditoria_das_imagens||[]).map(row=>[row.id,row.arquivos]));
    if(flagged.size||!pointQuestions.length||audit.size!==revision.historico_alteracoes.length||
        [...audit.keys()].some(id=>!ids.has(id))||checkedImages.size!==revision.figuras||
        imageAudit.size!==imagesById.size||imagesById.size!==revision.questoes_com_figuras||
        [...imagesById].some(([id,paths])=>{
          const listed=imageAudit.get(id);
          return !Array.isArray(listed)||listed.length!==paths.size||new Set(listed).size!==paths.size||
            listed.some(path=>!paths.has(path));
        })) throw Error("A auditoria revisada não confere com as questões e figuras.");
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
      const name=`${prefix}-${examNumber}-${String(parts.length+1).padStart(2,"0")}.bin`;
      const part=zipBytes.subarray(i,i+partSize);
      assets.set(name,part);
      parts.push({name,bytes:part.length});
    }
    exams.push({id,title:group.title,year:group.year,area:"me1",questions:group.questions.length,
      gradable:group.questions.filter(q=>q.habilitada_para_simulado).length,parts});
  }
  console.log(`${exams.length} simulados, ${ids.size} questões, ${ids.size-flagged.size} pontuáveis; ${checkedImages.size} figuras; ${assets.size} partes e 1 catálogo.`);
  if(reviewed) {
    assets.set(pointName,Buffer.from(zipSync({
      "ME1.json":Buffer.from(JSON.stringify({questoes:pointQuestions})),
      ...Object.fromEntries(pointImages)
    },{mtime:new Date(2026,0,1)})));
    console.log(`Ponto 1: ${pointQuestions.length} questões revisadas com gabarito.`);
  }
  assets.set(catalogName,Buffer.from(JSON.stringify({version,exams})));
  return {assets,catalogName};
}

async function main() {
  const [action, source] = process.argv.slice(2);
  if (!["--check","--upload"].includes(action) || !source) {
    throw Error("Uso: node scripts/publicar-simulados-me1.cjs --check|--upload <arquivo.zip>");
  }
  const {assets,catalogName}=await build(source);
  if(action==="--check") return;
  const storeId=process.env.ME1_STORE_ID;
  if(!storeId||!process.env.VERCEL_OIDC_TOKEN) throw Error("Execute com o ambiente Vercel do acervo ME1.");
  const { get, put }=require("@vercel/blob");
  const options={access:"private",storeId};
  async function upload(name,data) {
    const read=()=>get(name,{...options,useCache:false});
    let remote=await read();
    if(!remote) {
      await put(name,data,{...options,contentType:name===catalogName?"application/json":name===pointName?"application/zip":"application/octet-stream"});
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
