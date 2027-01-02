// Acervo local: arquivos importados e vínculos ficam no navegador, separados do acervo remoto.
const AnestPrivate = (() => {
  const DB="medhub-anestesio-private-v1";
  const stores=["questions","materials","images"];
  function open() {
    return new Promise((resolve,reject)=>{
      const req=indexedDB.open(DB,1);
      req.onupgradeneeded=()=>stores.forEach(name=>req.result.createObjectStore(name,{keyPath:"id"}));
      req.onsuccess=()=>resolve(req.result); req.onerror=()=>reject(req.error);
    });
  }
  async function read(store) {
    const db=await open();
    return new Promise((resolve,reject)=>{
      const trans=db.transaction(store,"readonly"), req=trans.objectStore(store).getAll();
      req.onsuccess=()=>resolve(req.result); req.onerror=()=>reject(req.error);
      trans.oncomplete=()=>db.close();
    });
  }
  async function write(group) {
    const db=await open();
    return new Promise((resolve,reject)=>{
      const tx=db.transaction(stores,"readwrite");
      for(const s of stores) for(const val of group[s]||[]) tx.objectStore(s).put(val);
      tx.oncomplete=()=>{db.close();resolve();}; tx.onabort=tx.onerror=()=>{db.close();reject(tx.error||Error("Falha ao salvar"));};
    });
  }
  // ZIP central directory: only ordinary unencrypted ZIP files, with per-file limits.
  async function entries(file) {
    const tail=await file.slice(Math.max(0,file.size-65557)).arrayBuffer();
    const view=new DataView(tail);
    let end=tail.byteLength-22;
    while(end>=0 && (view.getUint32(end,true)!==0x06054b50||end+22+view.getUint16(end+20,true)!==tail.byteLength)) end--;
    if(end<0) throw Error("ZIP inválido/incompleto");
    if(view.getUint16(end+4,true)||view.getUint16(end+6,true)) throw Error("ZIP dividido não suportado");
    const count=view.getUint16(end+10,true), length=view.getUint32(end+12,true), offset=view.getUint32(end+16,true);
    if(count>15000||length>20000000||offset+length>file.size) throw Error("ZIP muito grande ou inválido");
    const bytes=await file.slice(offset,offset+length).arrayBuffer(), dv=new DataView(bytes), decoder=new TextDecoder("utf-8");
    const result=[]; let p=0;
    for(let i=0;i<count;i++){
      if(p+46>bytes.byteLength||dv.getUint32(p,true)!==0x02014b50) throw Error("Diretório ZIP inválido");
      const flags=dv.getUint16(p+8,true),method=dv.getUint16(p+10,true),compressed=dv.getUint32(p+20,true),size=dv.getUint32(p+24,true);
      const n=dv.getUint16(p+28,true),x=dv.getUint16(p+30,true),c=dv.getUint16(p+32,true),start=dv.getUint32(p+42,true);
      if(p+46+n+x+c>bytes.byteLength) throw Error("Nome ZIP inválido");
      const name=decoder.decode(new Uint8Array(bytes,p+46,n)).replace(/\\/g,"/");
      p+=46+n+x+c;
      if(name.endsWith("/")||name.includes("__MACOSX/")) continue;
      if((flags&1)||size>250*1024*1024||start+30>file.size) throw Error("Arquivo protegido ou maior que 250 MB: "+name);
      result.push({name,size,async blob(limit=size){
        const header=new DataView(await file.slice(start,start+30).arrayBuffer());
        if(header.getUint32(0,true)!==0x04034b50) throw Error("Entrada ZIP inválida");
        const from=start+30+header.getUint16(26,true)+header.getUint16(28,true);
        if(from+compressed>file.size) throw Error("Entrada ZIP incompleta");
        const part=file.slice(from,from+compressed);
        let output;
        if(method===0) output=part;
        else if(method===8) {
          let extracted=0;
          const cap=new TransformStream({transform(chunk,controller){
            extracted+=chunk.byteLength;
            if(extracted>Math.min(size,limit)) throw Error("Tamanho ZIP incorreto: "+name);
            controller.enqueue(chunk);
          }});
          output=await new Response(part.stream().pipeThrough(new DecompressionStream("deflate-raw")).pipeThrough(cap)).blob();
        }
        else throw Error("Compressão ZIP não suportada");
        if(output.size!==size) throw Error("Tamanho ZIP incorreto: "+name);
        return output;
      }});
    }
    return result;
  }
  const areaRE=/(?:^|[^a-z0-9])(ME[123]|R[123]|TEA|TSA)(?:[^a-z0-9]|$)/i;
  function areaOf(name, fallback){
    const match=name.match(areaRE)|| fallback.match(areaRE);
    return match ? match[1].toLowerCase().replace("me","r") : "all";
  }
  const me1Point = name => Number(/^P(0?[1-9]|1[0-9])\.pdf$/i.exec(name)?.[1]);
  function metadata(name,archive,blob,handle=null,entry=null,me1=false){
    if(me1){
      const point=me1Point(name);
      return {
        id:"questoes-pdf:me1:"+point, title:"Questões do Ponto "+point,
        year:"r1", exam:"residencia", topic:"ponto-"+String(point).padStart(2,"0"),
        kind:"PDF", questionPdf:true, summary:name,
        ...(handle?{handle}:{blob:blob.slice(0,blob.size,"application/pdf")})
      };
    }
    const label=name.split("/").pop(), area=areaOf(name,archive);
    const pointMatch=name.match(/\b(?:P(?:ONTO)?[\s_-]*)(\d{1,2})\b/i);
    const p=pointMatch?Number(pointMatch[1]):null;
    const topic=area==="tea" ? (p ? (p<=19?"tea-me1":p<=36?"tea-me2":"tea-me3") : null) : area==="tsa" ? "tsa-avancado" : p>=1&&p<=54?"ponto-"+String(p).padStart(2,"0"):null;
    const kind=/\.pdf$/i.test(name)?"PDF":"Planilha";
    return {id:"arquivo:"+area+":"+label+":"+blob.size,title:label,year:["r1","r2","r3"].includes(area)?area:"all",exam:["tea","tsa"].includes(area)?area:area==="all"?"ambos":"residencia",topic,kind,summary:(p?"Ponto "+p+" · ":"")+archive,...(handle?{handle,entry}:{blob:blob.slice(0,blob.size,kind==="PDF"?"application/pdf":"application/vnd.openxmlformats-officedocument.spreadsheetml.sheet")})};
  }
  function convertQuestions(data){
    if(!Array.isArray(data.questoes)) throw Error("JSON não reconhecido: falta a lista questoes");
    if(data.questoes.length>30000) throw Error("Banco de questões excede o limite");
    return data.questoes.map(q=>{
      const year=String(q.nivel||"").toLowerCase().replace("me","r");
      if(!["r1","r2","r3","tea","tsa"].includes(year)||!q.id||typeof q.enunciado!=="string"||!Array.isArray(q.alternativas)) throw Error("Questão inválida: "+String(q.id));
      const noKey=q.gabarito===null&&q.habilitada_para_simulado===false;
      if(q.alternativas.length<2||q.alternativas.some(a=>typeof a?.texto!=="string")) throw Error("Alternativas inválidas: "+q.id);
      const answer=q.gabarito==null?-1:q.alternativas.findIndex(a=>a.id===q.gabarito);
      if(!noKey&&answer<0) throw Error("Gabarito inválido: "+q.id);
      const p=Number(q.ponto), examYear=q.origem?.ano_prova;
      const figures=q.imagens||[];
      const references=Array.isArray(q.referencias)?q.referencias:Array.isArray(q.referencias_complementares)?
        q.referencias_complementares.map(ref=>({title:ref?.titulo,url:ref?.url})):[];
      return {id:String(q.id),year:["tea","tsa"].includes(year)?"all":year,exam:["tea","tsa"].includes(year)?year:"residencia",topic:p>=1&&p<=54?"ponto-"+String(p).padStart(2,"0"):null,theme:q.tema,examYear,label:q.origem?.identificacao_prova,stem:q.enunciado,choices:q.alternativas.map(a=>a.texto),answer,
        hint:q.como_pensar,comment:q.comentario_geral,choiceComments:q.alternativas.map(a=>a.comentario),references,reviewNote:q.revisao_editorial?.pendencia,
        enabled:q.habilitada_para_simulado===true,figureRefs:figures.filter(i=>i.posicao==="enunciado").map(i=>({path:i.arquivo,description:i.descricao})),choiceFigureRefs:q.alternativas.map(a=>{
          const figure=figures.find(i=>i.posicao==="alternativa"&&i.alternativa_id===a.id);
          const path=a.imagem||figure?.arquivo;
          return path?{path,description:figure?.descricao||"Figura da alternativa "+a.id}:null;
        }),source:[q.origem?.arquivo_pdf,q.origem?.pagina_pdf?"página "+q.origem.pagina_pdf:"",q.origem?.gabarito].filter(Boolean).join(" · ")};
    });
  }
  async function importFiles(files, report, me1=false){
    let questions=0,materials=0,images=0,errors=[];
    for(const file of files){
      try{
        report("Lendo "+file.name+"…");
        if(me1){
          if(!me1Point(file.name)) throw Error("Selecione um PDF de P1 a P19");
          if(await file.slice(0,5).text()!=="%PDF-") throw Error("PDF inválido");
          await write({materials:[metadata(file.name,file.name,file,null,null,true)]});
          materials++;
          continue;
        }
        const es=/\.zip$/i.test(file.name)?await entries(file):[{name:file.name,blob:async()=>file}];
        let qs=[], ims=new Map();
        for(const e of es){
          if(/(?:^|\/)(?:ME[123]|TEA|TSA)\.json$/i.test(e.name)||(!/\.zip$/i.test(file.name)&&/\.json$/i.test(e.name))){
            qs.push(...convertQuestions(JSON.parse(await (await e.blob()).text())));
          }
        }
        if(qs.length){
          const paths=new Set(qs.flatMap(q=>[...q.figureRefs,...q.choiceFigureRefs.filter(Boolean)].map(i=>i.path)));
          for(const e of es){
            const normalized=e.name.replace(/^\.\//,"");
            const path=[...paths].find(p=>normalized===p||normalized.endsWith("/"+p));
            if(path&&/\.(png|jpe?g|webp)$/i.test(path)){
              const b=await e.blob(),type=/\.png$/i.test(path)?"image/png":/\.webp$/i.test(path)?"image/webp":"image/jpeg";
              ims.set(path,{id:path,blob:b.slice(0,b.size,type)});
            }
          }
          for(const q of qs){
            if([...q.figureRefs,...q.choiceFigureRefs.filter(Boolean)].some(i=>!ims.has(i.path))) q.enabled=false;
          }
          await write({questions:qs,images:[...ims.values()]}); questions+=qs.length;images+=ims.size;
        }
        const documents=es.filter(e=>/\.(pdf|xlsx)$/i.test(e.name));
        for(let i=0;i<documents.length;i++){
          const e=documents[i];
          report(file.name+" · arquivo "+(i+1)+"/"+documents.length);
          const b=await e.blob();
          if(/\.pdf$/i.test(e.name)&& !(await b.slice(0,5).text()).startsWith("%PDF-")) throw Error("PDF inválido: "+e.name);
          await write({materials:[metadata(e.name,file.name,b)]}); materials++;
        }
        if(!qs.length&&!documents.length) errors.push(file.name+": nenhum PDF, planilha ou banco reconhecido.");
      }catch(e){errors.push(file.name+": "+(e.message||e.name||"armazenamento indisponível")+". Use Vincular arquivos grandes se o espaço for insuficiente.");}
    }
    return {questions,materials,images,errors};
  }
  // Para acervos grandes: só indexa nomes e permissões, lê cada PDF do ZIP quando aberto.
  async function linkFiles(report, me1=false){
    const accept=me1?{"application/pdf":[".pdf"]}:{"application/zip":[".zip"],"application/pdf":[".pdf"],"application/vnd.openxmlformats-officedocument.spreadsheetml.sheet":[".xlsx"],"application/json":[".json"]};
    const handles=await window.showOpenFilePicker({multiple:true,types:[{description:"Acervo de estudo",accept}]});
    let questions=0,images=0,materials=0,errors=[];
    for(const handle of handles){
      try{
        const file=await handle.getFile();
        report("Indexando "+file.name+"…");
        if(me1){
          if(!me1Point(file.name)) throw Error("Selecione um PDF de P1 a P19");
          if(await file.slice(0,5).text()!=="%PDF-") throw Error("PDF inválido");
          await write({materials:[metadata(file.name,file.name,file,handle,null,true)]});
          materials++;
          continue;
        }
        const isZip=/\.zip$/i.test(file.name);
        const es=isZip?await entries(file):[{name:file.name,size:file.size}];
        if(es.some(e=>/(?:^|\/)(?:ME[123]|TEA|TSA)\.json$/i.test(e.name))||/\.json$/i.test(file.name)){
          const result=await importFiles([file],report);
          questions+=result.questions;images+=result.images;materials+=result.materials;errors.push(...result.errors);
          continue;
        }
        const docs=es.filter(e=>/\.(pdf|xlsx)$/i.test(e.name));
        if(!docs.length){errors.push(file.name+": nenhum PDF ou planilha reconhecido.");continue;}
        const rows=docs.map(e=>metadata(e.name,file.name,{size:e.size},handle,isZip?e.name:null));
        await write({materials:rows});materials+=rows.length;
      }catch(e){errors.push(handle.name+": "+(e.message||e.name||"falha de indexação"));}
    }
    return {questions,images,materials,errors};
  }
  async function openDocument(item){
    if(item.remote) return AnestRemote.document(item);
    if(item.blob)return item.blob;
    if(!item.handle)throw Error("Arquivo indisponível");
    const handle=item.handle;
    if(await handle.queryPermission({mode:"read"})!=="granted"){
      if(await handle.requestPermission({mode:"read"})!=="granted")throw Error("Autorize a leitura do arquivo vinculado.");
    }
    const file=await handle.getFile();
    let blob=file;
    if(item.entry){
      const entry=(await entries(file)).find(e=>e.name===item.entry);
      if(!entry)throw Error("O PDF não está mais no ZIP selecionado. Vincule o arquivo novamente.");
      blob=await entry.blob();
    }
    if(item.kind==="PDF"&&!(await blob.slice(0,5).text()).startsWith("%PDF-"))throw Error("PDF inválido ou alterado");
    return blob.slice(0,blob.size,item.kind==="PDF"?"application/pdf":"application/vnd.openxmlformats-officedocument.spreadsheetml.sheet");
  }
  return {loadMaterials:()=>read("materials"),importFiles,linkFiles,openDocument,entries,convertQuestions};
})();
const AnestRemote = (() => {
  let bank=null, card, status, retry, phase="loading";
  const loopback=["localhost","127.0.0.1","[::1]"].includes(location.hostname);
  async function request(body) {
    const response=await fetch("/api/acervo",{method:"POST",cache:"no-store",credentials:"same-origin",
      headers:{"Content-Type":"application/json"},body:JSON.stringify(body)});
    if(!response.ok) {
      const e=Error(response.status===401?"Acesso privado necessário":response.status===404?"Arquivo ainda não disponível":"Falha no acervo remoto ("+response.status+")");
      e.status=response.status;throw e;
    }
    return response;
  }
  async function fromLink() {
    const token=new URLSearchParams(location.hash.slice(1)).get("access");
    if(token) {
      history.replaceState(null,"",location.pathname+location.search);
      // Links antigos só autenticam os arquivos legados; não bloqueiam o quiz.
      await request({action:"login",token}).catch(()=>{});
    }
  }
  async function get(name) {return (await request({name})).blob();}
  async function optional(name) {
    try { return await get(name); }
    catch (err) { if(err.status!==404) throw err; return null; }
  }
  const imagePack = "me1-tematico-v1";
  async function readQuestions(zip,urls,{remoteFigures=false}={}) {
    if(!zip)return {questions:[],holds:{},superseded:[]};
    const es=await AnestPrivate.entries(zip);
    const main=es.find(e=>/(^|\/)ME1\.json$/.test(e.name));
    if(!main)throw Error("Banco ME1 não encontrado");
    const data=JSON.parse(await(await main.blob()).text());
    const qs=AnestPrivate.convertQuestions(data);
    if(remoteFigures) {
      const aliases=data.ids_publicados||{};
      const adapted=new Set(data.questoes.filter(q=>q.revisao_editorial?.tipo==="adaptacao_revisao_418").map(q=>q.id));
      for(const q of qs) {
        q.adapted=adapted.has(q.id);
        const aliased=Object.hasOwn(aliases,q.id);
        if(aliased) q.id=aliases[q.id];
        if(q.adapted||aliased) q.progressId=q.id+":revisao-418";
      }
    }
    const paths=new Set(qs.flatMap(q=>[...q.figureRefs,...q.choiceFigureRefs.filter(Boolean)].map(i=>i.path)));
    const pics=new Map();
    if(remoteFigures) {
      for(const path of paths) {
        if(!/^imagens\/p(0[1-9]|1[0-9])\/me1_ponto_\1_\d{3}(?:_rec|_rev)?_\d{2}\.png$/.test(path)) {
          throw Error("Imagem inválida no banco temático");
        }
        pics.set(path,"/api/acervo?figura="+encodeURIComponent(imagePack+"/"+path));
      }
    } else for(const e of es)if(paths.has(e.name)){
      const b=await e.blob(),type=/\.png$/i.test(e.name)?"image/png":/\.webp$/i.test(e.name)?"image/webp":"image/jpeg";
      const url=URL.createObjectURL(b.slice(0,b.size,type));urls.push(url);pics.set(e.name,url);
    }
    const pic=ref=>ref&&pics.has(ref.path)?{url:pics.get(ref.path),description:ref.description}:null;
    const questions=qs.map(q=>({...q,enabled:q.enabled&&[...q.figureRefs,...q.choiceFigureRefs.filter(Boolean)].every(i=>pics.has(i.path)),figures:q.figureRefs.map(pic).filter(Boolean),choiceFigures:q.choiceFigureRefs.map(pic)}));
    return {questions,holds:remoteFigures?data.bloqueios_de_pontuacao||{}:{},superseded:remoteFigures?data.originais_substituidos||[]:[]};
  }
  async function load() {
    if(bank)return bank;
    await fromLink();
    const loadCatalog=async()=>{
      try {
        const file=await optional("catalogo.json");
        return file?JSON.parse(await file.text()):{};
      } catch (_) { return {}; }
    };
    const [catalog,legacy,revised,thematicZip]=await Promise.all([
      loadCatalog(),optional("me1-questoes.zip"),optional("me1-ponto-01-revisado-v2.zip"),
      optional("me1-tematico-v2.zip").then(zip=>zip||optional("me1-tematico-v1.zip"))
    ]);
    const urls=[];
    let questions;
    try {
      const base=await readQuestions(legacy,urls), additions=await readQuestions(revised,urls);
      const points=await readQuestions(thematicZip,urls,{remoteFigures:true});
      const superseded=new Set(points.superseded);
      const existing=[...base.questions,...additions.questions].filter(q=>!superseded.has(q.id)).map(q=>Object.hasOwn(points.holds,q.id)?
        {...q,enabled:false,reviewNote:points.holds[q.id]}:q);
      questions=[...new Map([...existing,...points.questions].map(q=>[q.id,q])).values()];
    } catch (err) {
      urls.forEach(URL.revokeObjectURL);
      throw err;
    }
    bank={questions,materials:catalog.materials||[],exams:catalog.exams||[]};
    if(status)status.textContent=questions.length?"":"Ainda não há questões publicadas do ME1.";
    phase="ready";
    return bank;
  }
  let lastZip=null,lastEntries=null;
  async function document(item) {
    let b;
    if(item.remote.endsWith(".zip")) {
      if(lastZip!==item.remote){lastEntries=await AnestPrivate.entries(await get(item.remote));lastZip=item.remote;}
      const e=lastEntries.find(x=>x.name===item.entry);if(!e)throw Error("Documento não encontrado");b=await e.blob();
    } else b=await get(item.remote);
    return b.slice(0,b.size,item.kind==="Planilha"?"application/vnd.openxmlformats-officedocument.spreadsheetml.sheet":"application/pdf");
  }
  function install(refresh) {
    card=window.document.createElement("article");
    card.className="quiz-status";
    card.innerHTML='<p class="muted" role="status">Carregando questões do ME1…</p><button type="button" class="btn btn-ghost" data-me1-retry hidden>Tentar novamente</button>';
    if(loopback) {
      const online=window.document.createElement("a");
      online.href="https://medhub-anestesio.vercel.app/app?acervo=me1";
      online.textContent="Abrir o acervo no site publicado";
      const line=window.document.createElement("p");
      line.className="muted";
      line.append(online);
      card.append(line);
    }
    status=card.querySelector("[role=status]");
    retry=card.querySelector("[data-me1-retry]");
    function report() {
      phase="error";
      status.textContent="Não foi possível carregar as questões do ME1.";
      anestRender();
    }
    async function reload() {
      phase="loading";
      status.textContent="Carregando questões do ME1…";
      anestRender();
      await refresh().catch(report);
    }
    retry.onclick=reload;
    place();
    return report;
  }
  function place() {
    const home=anestState.panel==="hoje"&&anestShowsMe1();
    const slot=window.document.getElementById(home?"home-acervo":"questions-acervo");
    if(card.parentElement!==slot) slot.append(card);
    card.hidden=!anestShowsMe1() || (phase==="ready"&&(!loopback||!!bank?.questions.length));
    retry.hidden=phase!=="error";
  }
  return {install,load,document,place,phase:()=>phase};
})();

const ANEST_FILTER_KEY = "medhub-anestesio-filters-v1";

const ANEST_CAST = {
  r1: {
    mood: "primeiro plantão",
    joke: "Capacete novo, olho arregalado e a via aérea pedindo licença.",
    cta: "Entrar no R1"
  },
  r2: {
    mood: "sala especial",
    joke: "Agora a sala ganhou bebê, gestante e bloqueio no mesmo plantão.",
    cta: "Entrar no R2"
  },
  r3: {
    mood: "quase chefia",
    joke: "Café na mão, UTI no radar e cara de quem já viu o capnógrafo piscar.",
    cta: "Entrar no R3"
  },
  tea: {
    mood: "hora do crachá",
    joke: "A prova de título chegou sorrindo. Você também pode.",
    cta: "Entrar no TEA"
  },
  tsa: {
    mood: "modo chefão",
    joke: "Jaleco de gala, tema avançado e zero pose de sofrimento.",
    cta: "Entrar no TSA"
  }
};

const anestState = {
  panel: "entrada",
  year: "all",
  exam: "all",
  topic: "all",
  examArea: "all",
  curriculum: null,
  study: {points:new Set(),active:false},
  pointView: null,
  questions: { items: [] },
  materials: { items: [] },
  exams: { items: [] }
};

function anestLoadFilters() {
  try {
    const saved = JSON.parse(localStorage.getItem(ANEST_FILTER_KEY) || "{}");
    if (saved.year) anestState.year = saved.year;
    if (saved.exam) anestState.exam = saved.exam;
  } catch (e) {}
}

function anestSaveFilters() {
  localStorage.setItem(ANEST_FILTER_KEY, JSON.stringify({
    year: anestState.year,
    exam: anestState.exam
  }));
}

function anestFilters() {
  return {
    year: anestState.year,
    exam: anestState.exam,
    topic: anestState.topic
  };
}

function anestMatches(item, filters) {
  return (filters.year==="all"||item.year===filters.year) &&
    (filters.exam==="all"||item.exam===filters.exam||item.exam==="ambos") &&
    (filters.topic==="all"||item.topic===filters.topic);
}

function anestShowsMe1() {
  return anestState.exam==="all" && (anestState.year==="r1" || anestState.year==="all");
}

function anestCurrentArea() {
  if (anestState.exam === "tea" || anestState.exam === "tsa") return anestState.exam;
  if (["r1", "r2", "r3"].includes(anestState.year)) return anestState.year;
  return "all";
}

function anestAreaLabel(area) {
  if (area === "all") return "Toda a residência";
  const track = (anestState.curriculum?.tracks || []).find((item) => item.id === area);
  return track ? `${track.label} · ${track.title}` : area.toUpperCase();
}

function anestCloseSidebar() {
  document.body.classList.remove("sidebar-open");
  const toggle = document.getElementById("sidebar-toggle");
  const backdrop = document.getElementById("sidebar-backdrop");
  if (toggle) toggle.setAttribute("aria-expanded", "false");
  if (backdrop) backdrop.hidden = true;
}

function anestOpenSidebar() {
  document.body.classList.add("sidebar-open");
  const toggle = document.getElementById("sidebar-toggle");
  const backdrop = document.getElementById("sidebar-backdrop");
  if (toggle) toggle.setAttribute("aria-expanded", "true");
  if (backdrop) backdrop.hidden = false;
}

function anestSetPanel(panel, point=null, mode=null, backToPoint=null, custom=false) {
  if(anestState.panel==="provas"&&panel!=="provas") AnestExams.exit();
  anestState.panel = panel;
  if (panel === "questoes") {
    anestState.topic = "all";
    anestState.study = {points:new Set(point?[point]:[]),active:!!point&&!custom,mode,backToPoint,
      custom,skipTimed:custom,resumeTimed:mode==="timed"};
  }
  document.querySelectorAll("[data-panel]").forEach((btn) => {
    btn.classList.toggle("active", btn.getAttribute("data-panel") === (panel==="ponto"?anestState.pointView?.back:panel));
  });
  document.querySelectorAll("[data-panel-view]").forEach((view) => {
    view.classList.toggle("hidden", view.getAttribute("data-panel-view") !== panel);
  });
  anestRender();
  anestCloseSidebar();
}

function anestSetArea(area, panel) {
  if (["r1", "r2", "r3"].includes(area)) {
    anestState.year = area;
    anestState.exam = "all";
  } else if (area === "tea" || area === "tsa") {
    anestState.year = "all";
    anestState.exam = area;
  } else {
    anestState.year = "all";
    anestState.exam = "all";
  }
  anestState.topic = "all";
  anestSaveFilters();
  anestSetPanel(panel || "hoje");
}

function anestOpenFolder(topicId) {
  if(topicId&&topicId!=="all") anestOpenPoint(topicId,"materiais");
  else {
    anestState.topic="all";
    anestSetPanel("materiais");
  }
}

function anestOpenPoint(id,back="hoje") {
  const topic=anestVisibleTopics().find(item=>item.id===id);
  if(!topic) return;
  anestState.pointView={topic,back};
  anestSetPanel("ponto");
  document.getElementById("point-title").focus();
}

function anestRenderPoint() {
  if(anestState.panel!=="ponto"||!anestState.pointView) return;
  const {topic,back}=anestState.pointView;
  document.getElementById("point-title").textContent=topic.point?`Ponto ${topic.point} · ${topic.title}`:topic.title;
  const button=document.getElementById("point-back");
  button.textContent=back==="materiais"?"Voltar aos materiais":"Voltar aos pontos";
  button.onclick=()=>{
    anestSetPanel(back);
    if(back==="hoje") {
      [...document.querySelectorAll("#home-topics [data-topic]")].find(btn=>btn.dataset.topic===topic.id)?.focus();
    }
  };
  const filters={...anestFilters(),topic:topic.id};
  AnestMaterials.mount(document.getElementById("point-materials"),anestState.materials,filters,[topic],anestOpenFolder,{inline:true});
  const modes=document.getElementById("point-modes"), status=AnestQuestions.attemptState();
  const returnToPoint=()=>anestOpenPoint(topic.id,back);
  const items=(anestState.questions.items||[]).filter(item=>anestMatches(item,filters));
  if(!items.length&&anestShowsMe1()&&AnestRemote.phase()!=="ready") {
    modes.innerHTML='<p class="muted" role="status">'+(AnestRemote.phase()==="loading"?"Carregando questões…":"As questões não carregaram.")+'</p>';
    if(AnestRemote.phase()!=="loading") {
      const retry=document.createElement("button");
      retry.className="btn btn-ghost";
      retry.textContent="Abrir banco de questões";
      retry.onclick=()=>anestSetPanel("questoes",topic.id);
      modes.append(retry);
    }
    return;
  }
  AnestQuestions.mountModes(modes,items,(mode,minutes)=>{
    const next=mode==="timed"&&!AnestQuestions.startTimed(items,minutes)?null:mode;
    anestSetPanel("questoes",topic.id,next,returnToPoint);
    document.querySelector("#questions-root [data-question-stem]")?.focus();
  });
  if(items.some(AnestQuestions.isGradable)) {
    const custom=document.createElement("button");
    custom.type="button";
    custom.className="btn btn-ghost point-resume";
    custom.textContent="Montar treino ou simulado por quantidade";
    custom.onclick=()=>{
      anestSetPanel("questoes",topic.id,null,returnToPoint,true);
      document.querySelector("#questions-root .study-picker legend")?.focus();
    };
    modes.append(custom);
  }
  if(status) {
    const resume=document.createElement("button");
    resume.type="button";
    resume.className="btn btn-ghost point-resume";
    resume.textContent=status==="result"?"Ver resultado do simulado":"Retomar simulado em andamento";
    resume.onclick=()=>anestSetPanel("questoes",topic.id,null,returnToPoint);
    modes.append(resume);
  }
}

function anestVisibleTopics() {
  return anestVisibleTracks().flatMap((track) =>
    (track.topics || []).map((topic) => ({ ...topic, track: track.label, year: track.id }))
  );
}

function anestCastPortrait(id) {
  const labels = {
    r1: "Caricatura do R1 no primeiro plantão",
    r2: "Caricatura do R2 na sala especial",
    r3: "Caricatura do R3 quase na chefia",
    tea: "Caricatura do TEA na hora do crachá",
    tsa: "Caricatura do TSA em modo chefão"
  };
  return `<img class="cast-face" src="/assets/cast-${id}.jpg?v=c5" alt="${labels[id] || "Caricatura MedHub-Anestesio"}" width="320" height="320">`;
}

function anestRenderChrome() {
  const area = anestCurrentArea();
  const titles = {
    entrada: ["Entrada", "Escolha a sala e entre no estudo"],
    hoje: ["Painel de hoje", "Pontos da sala escolhida"],
    ponto: ["Estudo do ponto", "Material e questões"],
    questoes: ["Questões", "Estudo por pontos"],
    provas: ["Provas na íntegra", "ME1, ME2, ME3, TEA e TSA"],
    materiais: ["Materiais", "Apoio da sala escolhida"],
    estudo: ["Estudo", "Áreas da residência e das provas"]
  };
  const [title, sub] = titles[anestState.panel] || titles.entrada;
  const titleEl = document.getElementById("workspace-title");
  const subEl = document.getElementById("workspace-sub");
  const areaEl = document.getElementById("workspace-area");
  if (titleEl) titleEl.textContent = title;
  if (subEl) subEl.textContent = sub;
  if (areaEl) areaEl.textContent = anestAreaLabel(area);

  document.querySelectorAll("[data-area]").forEach((btn) => {
    btn.classList.toggle("active", btn.getAttribute("data-area") === area);
  });

  const homeLead = document.getElementById("home-lead");
  if (homeLead) {
    const cast = ANEST_CAST[area];
    homeLead.textContent = cast
      ? `${cast.joke} Os pontos abaixo já estão nas pastinhas desta sala.`
      : "O estudo segue o programa teórico: pontos 1 a 19 no R1, 20 a 36 no R2 e 37 a 54 no R3.";
  }
}

function anestVisibleTracks() {
  const tracks = anestState.curriculum?.tracks || [];
  return tracks.filter((track) => {
    const isYear = ["r1", "r2", "r3"].includes(track.id);
    const isExam = ["tea", "tsa"].includes(track.id);

    if (isYear) {
      if (anestState.year !== "all" && track.id !== anestState.year) return false;
      if (anestState.exam !== "all" && anestState.year === "all") return false;
      return true;
    }

    if (isExam) {
      if (anestState.exam !== "all" && track.id !== anestState.exam) return false;
      if (anestState.year !== "all" && anestState.exam === "all") return false;
      return true;
    }

    return true;
  });
}

function anestRenderEntry() {
  const root = document.getElementById("entry-grid");
  if (!root) return;
  const tracks = anestState.curriculum?.tracks || [];
  root.innerHTML = tracks.map((track) => {
    const cast = ANEST_CAST[track.id] || { mood: track.title, joke: track.summary, cta: `Entrar no ${track.label}` };
    return `
      <button type="button" class="entry-card entry-card--${track.id}" data-area="${track.id}">
        <span class="entry-card-art">${anestCastPortrait(track.id)}</span>
        <em>${track.label}</em>
        <strong>${cast.mood}</strong>
        <span>${cast.joke}</span>
        <b>${cast.cta}</b>
      </button>
    `;
  }).join("");

  root.querySelectorAll("[data-area]").forEach((btn) => {
    btn.addEventListener("click", () => anestSetArea(btn.getAttribute("data-area"), "hoje"));
  });
}

function anestRenderHome() {
  const filters = {...anestFilters(), topic:"all"};
  const allQuestions = anestState.questions.items || [];
  const questions = allQuestions.filter(item=>anestMatches(item,filters));
  const materials = (anestState.materials.items || []).filter(item=>anestMatches(item,filters));
  const performance = AnestQuestions.overallScore(allQuestions,questions);
  const chart = AnestQuestions.scoreMarkup(performance,"Desempenho geral");
  document.getElementById("home-performance").innerHTML=chart;
  document.getElementById("exam-performance").innerHTML=chart;
  const pending = !questions.length && anestShowsMe1() && AnestRemote.phase()!=="ready";
  document.getElementById("home-simulados").hidden=!anestShowsMe1();
  const counts = new Map();
  for(const item of questions) counts.set(item.topic,(counts.get(item.topic)||0)+1);

  document.getElementById("stat-questions").textContent = pending?"—":String(questions.length);
  document.getElementById("stat-materials").textContent = String(materials.length);
  document.getElementById("stat-answered").textContent = pending?"—":String(performance.answeredInScope);
  const topics = anestVisibleTopics();
  document.getElementById("stat-tracks").textContent = String(topics.length);
  const statLabel = document.querySelector("#stat-tracks")?.previousElementSibling;
  if (statLabel) statLabel.textContent = "Pontos";

  const list = document.getElementById("home-topics");
  list.innerHTML = topics.map((topic) => {
    const count = counts.get(topic.id)||0;
    return `<button type="button" class="topic-item topic-folder" data-topic="${topic.id}">
      <div>
        <strong>${topic.point ? `Ponto ${topic.point} · ` : ""}${topic.title}</strong>
        <div class="muted">${count ? `${count} ${count===1?"questão disponível":"questões disponíveis"}` : "Consultar material e questões"}</div>
      </div>
      <span class="badge">${topic.track} <span aria-hidden="true">›</span></span>
    </button>`;
  }).join("");

  list.querySelectorAll("[data-topic]").forEach((btn) => {
    btn.addEventListener("click", () => anestOpenPoint(btn.dataset.topic));
  });
}

function anestRenderTracks() {
  const root = document.getElementById("tracks-grid");
  root.innerHTML = anestVisibleTracks().map((track) => `
    <button type="button" class="track-card track-card--pick" data-area="${track.id}">
      <em>${track.label}</em>
      <strong>${track.title}</strong>
      <span>${track.summary}</span>
    </button>
  `).join("");

  root.querySelectorAll("[data-area]").forEach((btn) => {
    btn.addEventListener("click", () => anestSetArea(btn.getAttribute("data-area"), "hoje"));
  });
}

function anestRenderExamFilters() {
  document.querySelectorAll("[data-exam-area]").forEach((btn) => {
    btn.setAttribute("aria-pressed", btn.getAttribute("data-exam-area") === anestState.examArea ? "true" : "false");
  });
}

function anestRender() {
  anestRenderChrome();
  anestRenderEntry();
  anestRenderHome();
  anestRenderPoint();
  anestRenderTracks();
  anestRenderExamFilters();
  AnestRemote.place();
  const f=anestFilters(), qRoot=document.getElementById("questions-root");
  const interactive=(anestState.questions.items||[]).some(item=>anestMatches(item,f));
  qRoot.hidden=!interactive&&anestShowsMe1()&&AnestRemote.phase()!=="ready";
  if(anestState.panel==="questoes"&&!qRoot.hidden) AnestQuestions.mountStudy(qRoot,anestState.questions,f,anestState.study);
  AnestExams.mount(document.getElementById("exams-root"), anestState.exams, anestState.examArea);
  AnestMaterials.mount(
    document.getElementById("materials-root"),
    anestState.materials,
    anestFilters(),
    anestVisibleTopics(),
    anestOpenFolder
  );
}

async function anestBootApp() {
  anestLoadFilters();
  if(["localhost","127.0.0.1","[::1]"].includes(location.hostname)) {
    document.querySelectorAll("[data-online-simulados]").forEach(link=>{
      link.href="https://medhub-anestesio.vercel.app/app?acervo=simulados";
    });
    document.getElementById("exam-online-link").hidden=false;
  }

  const [curriculum, questions, materials, exams] = await Promise.all([
    fetch("data/curriculum.json").then((r) => r.json()),
    fetch("data/questions.json").then((r) => r.json()),
    fetch("data/materials.json").then((r) => r.json()),
    fetch("data/exams.json").then((r) => r.json())
  ]);

  anestState.curriculum = curriculum;
  let localMaterials = [];
  let remote = { questions: [], materials: [], exams: [] };
  const merge = (base, ...groups) => ({
    ...base,
    items: [...new Map([...(base.items || []), ...groups.flat()].map(
      item => [item.id ?? item, item]
    )).values()]
  });
  const assignBanks = () => {
    anestState.questions = merge(questions, remote.questions);
    const allMaterials = merge(materials, remote.materials, localMaterials);
    anestState.materials = {...allMaterials,items:allMaterials.items.filter(item=>!item.questionPdf&&!(item.kind==="PDF"&&String(item.summary).includes("Questões por tema")))};
    anestState.exams = merge(exams, remote.exams);
  };
  const refreshLocal = async () => {
    localMaterials = await AnestPrivate.loadMaterials();
    assignBanks();
    anestRender();
  };
  const refreshRemote = async () => {
    remote = await AnestRemote.load();
    assignBanks();
    anestRender();
  };
  const reportRemote = AnestRemote.install(refreshRemote);
  AnestExams.install(document.getElementById("exams-root"),()=>anestState.exams,()=>anestState.examArea);

  document.querySelectorAll("[data-exam-area]").forEach((btn) => {
    btn.addEventListener("click", () => {
      anestState.examArea = btn.getAttribute("data-exam-area") || "all";
      anestRender();
    });
  });

  document.querySelectorAll("[data-panel]").forEach((btn) => {
    btn.addEventListener("click", () => anestSetPanel(btn.getAttribute("data-panel")));
  });

  document.querySelectorAll(".sidebar-nav [data-area]").forEach((btn) => {
    btn.addEventListener("click", () => anestSetArea(btn.getAttribute("data-area"), "hoje"));
  });

  document.getElementById("sidebar-toggle")?.addEventListener("click", () => {
    if (document.body.classList.contains("sidebar-open")) anestCloseSidebar();
    else anestOpenSidebar();
  });
  document.getElementById("sidebar-backdrop")?.addEventListener("click", anestCloseSidebar);

  assignBanks();
  const collection=new URLSearchParams(location.search).get("acervo");
  if(collection==="simulados") {
    anestState.examArea="me1";
    anestSetPanel("provas");
  } else if (collection === "me1") {
    anestSetArea("r1", "questoes");
  } else {
    anestSetPanel("entrada");
  }
  refreshLocal().catch(()=>{});
  refreshRemote().catch(reportRemote);
}

document.addEventListener("DOMContentLoaded", () => {
  if (document.body.classList.contains("app-body")) {
    anestBootApp().catch(() => {
      document.getElementById("questions-root").innerHTML = `
        <div class="empty-state">
          <h3>Não foi possível carregar o conteúdo</h3>
          <p class="muted">Atualize a página. Se o problema continuar, o banco ainda pode estar vazio.</p>
        </div>
      `;
    });
  }

  if ("serviceWorker" in navigator) {
    navigator.serviceWorker.register("/sw.js").catch(() => {});
  }
});
