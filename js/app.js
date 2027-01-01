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
      result.push({name,size,async blob(){
        const header=new DataView(await file.slice(start,start+30).arrayBuffer());
        if(header.getUint32(0,true)!==0x04034b50) throw Error("Entrada ZIP inválida");
        const from=start+30+header.getUint16(26,true)+header.getUint16(28,true);
        if(from+compressed>file.size) throw Error("Entrada ZIP incompleta");
        const part=file.slice(from,from+compressed);
        let output;
        if(method===0) output=part;
        else if(method===8) output=await new Response(part.stream().pipeThrough(new DecompressionStream("deflate-raw"))).blob();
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
      return {id:String(q.id),year:["tea","tsa"].includes(year)?"all":year,exam:["tea","tsa"].includes(year)?year:"residencia",topic:p>=1&&p<=54?"ponto-"+String(p).padStart(2,"0"):null,theme:q.tema,examYear,label:q.origem?.identificacao_prova,stem:q.enunciado,choices:q.alternativas.map(a=>a.texto),answer,
        hint:q.como_pensar,comment:q.comentario_geral,choiceComments:q.alternativas.map(a=>a.comentario),references:Array.isArray(q.referencias)?q.referencias:[],
        enabled:q.habilitada_para_simulado===true,figureRefs:(q.imagens||[]).filter(i=>i.posicao==="enunciado").map(i=>({path:i.arquivo,description:i.descricao})),choiceFigureRefs:q.alternativas.map(a=>a.imagem?{path:a.imagem,description:"Figura da alternativa "+a.id}:null),source:[q.origem?.arquivo_pdf,q.origem?.pagina_pdf?"página "+q.origem.pagina_pdf:"",q.origem?.gabarito].filter(Boolean).join(" · ")};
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
  let imageUrls=[];
  async function load(){
    const [questions,materials,images]=await Promise.all(stores.map(read));
    imageUrls.forEach(URL.revokeObjectURL); imageUrls=[];
    const map=new Map(images.map(i=>{const url=URL.createObjectURL(i.blob);imageUrls.push(url);return [i.id,url];}));
    const pic=ref=>ref&&map.has(ref.path)?{url:map.get(ref.path),description:ref.description}:null;
    return {questions:questions.map(q=>({...q,figures:(q.figureRefs||[]).map(pic).filter(Boolean),choiceFigures:(q.choiceFigureRefs||[]).map(pic)})),materials};
  }
  function install(onRefresh){
    const panel=document.querySelector('[data-panel-view="questoes"]');
    const card=document.createElement("article");
    card.className="material-card";
    card.innerHTML='<h3>Acervo neste navegador</h3><p class="muted">Os arquivos importados aqui não são enviados ao servidor.</p><input type="file" id="anest-private-files" accept=".zip,.pdf,.json,.xlsx" multiple hidden><button type="button" class="btn btn-primary" id="anest-private-import">Importar arquivos de estudo</button> <button type="button" class="btn btn-ghost" id="anest-private-link">Vincular arquivos do computador</button><p class="muted">Se vincular os arquivos, mantenha os originais na mesma pasta.</p><p class="muted" role="status" id="anest-local-status">Selecione um ou vários arquivos.</p>';
    panel.append(card);
    const input=card.querySelector("input"),btn=card.querySelector("button"),status=card.querySelector("[role=status]");
    const linkBtn=card.querySelector("#anest-private-link");
    if(!("showOpenFilePicker" in window)) linkBtn.hidden=true;
    const summarize=result=>result.questions+" questões, "+result.images+" imagens e "+result.materials+" arquivos processados. "+(result.errors.length?"Avisos: "+result.errors.join(" | "):"Concluído.");
    const busy=value=>{btn.disabled=value;linkBtn.disabled=value;};
    const finish=async result=>{
      await onRefresh();
      status.textContent=summarize(result);
    };
    linkBtn.onclick=async()=>{
      busy(true);
      try{
        const result=await linkFiles(t=>status.textContent=t);
        await finish(result);
      }catch(e){status.textContent=e.name==="AbortError"?"Seleção cancelada.":"Não foi possível vincular: "+(e.message||e.name);}
      finally{busy(false);}
    };
    btn.onclick=()=>input.click();
    input.onchange=async()=>{
      const files=[...input.files];if(!files.length)return;
      busy(true);
      try{
        const result=await importFiles(files,t=>{status.textContent=t;});
        await finish(result);
      }catch(e){status.textContent="Falha: "+(e.message||e.name||"armazenamento indisponível");}
      finally{busy(false);input.value="";}
    };
    const materialsPanel=document.querySelector('[data-panel-view="materiais"]'),link=document.createElement("button");
    link.className="btn btn-primary";link.style.marginBottom="16px";link.textContent="Importar arquivos de estudo";
    link.onclick=()=>{anestSetPanel("questoes");};
    materialsPanel.insertBefore(link,document.getElementById("materials-root"));
    return err=>{status.textContent="Acervo local indisponível: "+(err.message||err.name);};
  }
  return {install,load,importFiles,linkFiles,openDocument,entries,convertQuestions};
})();
const AnestRemote = (() => {
  let imageUrls=[], bank=null, card, status, form, open, retry, phase="loading";
  async function request(body) {
    const response=await fetch("/api/acervo",{method:"POST",cache:"no-store",credentials:"same-origin",
      headers:{"Content-Type":"application/json"},body:JSON.stringify(body)});
    if(!response.ok) {
      const unauthorized=body.action==="login"?"Código de acesso inválido.":"Acesso privado necessário";
      const e=Error(response.status===401?unauthorized:response.status===404?"Arquivo ainda não disponível":"Falha no acervo remoto ("+response.status+")");
      e.status=response.status;throw e;
    }
    return response;
  }
  async function login(token) { await request({action:"login",token});bank=null; }
  async function fromLink() {
    const token=new URLSearchParams(location.hash.slice(1)).get("access");
    if(token) { history.replaceState(null,"",location.pathname+location.search); await login(token); }
  }
  async function get(name) {return (await request({name})).blob();}
  async function optional(name) {
    try { return await get(name); }
    catch (err) { if(err.status!==404) throw err; return null; }
  }
  async function readQuestions(zip) {
    if(!zip)return [];
    const es=await AnestPrivate.entries(zip);
    const main=es.find(e=>/(^|\/)ME1\.json$/.test(e.name));
    if(!main)throw Error("Banco ME1 não encontrado");
    const qs=AnestPrivate.convertQuestions(JSON.parse(await(await main.blob()).text()));
    imageUrls.forEach(URL.revokeObjectURL);imageUrls=[];
    const paths=new Set(qs.flatMap(q=>[...q.figureRefs,...q.choiceFigureRefs.filter(Boolean)].map(i=>i.path)));
    const pics=new Map();
    for(const e of es)if(paths.has(e.name)){
      const b=await e.blob(),type=/\.png$/i.test(e.name)?"image/png":/\.webp$/i.test(e.name)?"image/webp":"image/jpeg";
      const url=URL.createObjectURL(b.slice(0,b.size,type));imageUrls.push(url);pics.set(e.name,url);
    }
    const pic=ref=>ref&&pics.has(ref.path)?{url:pics.get(ref.path),description:ref.description}:null;
    return qs.map(q=>({...q,enabled:q.enabled&&[...q.figureRefs,...q.choiceFigureRefs.filter(Boolean)].every(i=>pics.has(i.path)),figures:q.figureRefs.map(pic).filter(Boolean),choiceFigures:q.choiceFigureRefs.map(pic)}));
  }
  async function load() {
    if(bank)return bank;
    await fromLink();
    const me1File=await optional("me1-questoes.zip");
    let legacyUnavailable=false;
    const legacy=async(name,read,fallback)=>{
      try {
        const file=await optional(name);
        return file?await read(file):fallback;
      } catch(err) {
        if(!me1File||err.status===401) throw err;
        legacyUnavailable=true;
        return fallback;
      }
    };
    const [catalog,questions]=await Promise.all([
      legacy("catalogo.json",async file=>JSON.parse(await file.text()),{}),
      me1File?readQuestions(me1File):legacy("me1-bank.zip",readQuestions,[])
    ]);
    const materials=(catalog.materials||[]).filter(item=>
      !(item.year==="r1"&&item.kind==="PDF"&&(item.questionPdf||String(item.summary).includes("Questões por tema")))
    );
    bank={questions,materials,exams:catalog.exams||[]};
    const details=[
      questions.length?questions.length+" questões interativas":null,
      bank.exams.length?bank.exams.length+" provas":null,
      bank.materials.length?bank.materials.length+" materiais":null
    ].filter(Boolean).join(" · ");
    if(status)status.textContent=(details||"O banco interativo do ME1 está em preparação.")+
      (legacyUnavailable?" O acervo online anterior está indisponível.":"");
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
    const panel=window.document.querySelector('[data-panel-view="questoes"]');
    card=window.document.createElement("article");
    card.className="material-card me1-access";
    card.innerHTML='<h3>Acervo online · Questões do ME1</h3><p class="muted" role="status" id="anest-private-status">Carregando seu acervo…</p><form id="anest-access-form" hidden><label>Código de acesso <input type="password" autocomplete="current-password" required></label> <button class="btn btn-primary">Desbloquear acervo</button></form><button type="button" class="btn btn-primary" data-me1-open hidden>Responder questões do ME1</button><button type="button" class="btn btn-ghost" data-me1-retry hidden>Tentar novamente</button>';
    if(["localhost","127.0.0.1","[::1]"].includes(location.hostname)) {
      const online=window.document.createElement("a");
      online.href="https://medhub-anestesio.vercel.app/app?acervo=me1";
      online.textContent="Abrir o acervo no site publicado";
      const line=window.document.createElement("p");
      line.className="muted";
      line.append(online);
      card.append(line);
    }
    const pdfSection=window.document.createElement("section");
    pdfSection.id="anest-question-pdfs";
    pdfSection.hidden=true;
    pdfSection.innerHTML='<h2>Questões por tema (PDF)</h2><p class="muted">Abra o PDF para estudar as questões da trilha com as figuras do documento.</p><div id="anest-question-pdfs-root"></div>';
    panel.append(pdfSection);
    status=card.querySelector("[role=status]");
    form=card.querySelector("form");
    open=card.querySelector("[data-me1-open]");
    retry=card.querySelector("[data-me1-retry]");
    open.onclick=()=>anestSetArea("r1","questoes");
    function report(err) {
      phase=err.status===401?"locked":"error";
      status.textContent=err.message==="Código de acesso inválido."?err.message:phase==="locked"?
        "Informe seu código para desbloquear as questões do ME1 neste navegador.":
        "Não foi possível carregar o acervo online. Tente novamente.";
      anestRender();
    }
    async function reload() {
      phase="loading";
      status.textContent="Carregando seu acervo…";
      anestRender();
      await refresh().catch(report);
    }
    form.onsubmit=async e=>{
      e.preventDefault();
      const button=form.querySelector("button"), input=form.querySelector("input");
      button.disabled=true;
      try {
        await login(input.value.trim());
        form.reset();
        await reload();
        if(!open.hidden) open.focus();
        else if(phase==="ready") window.document.querySelector("#questions-root select")?.focus({preventScroll:true});
      } catch(err) {
        report(err);
        if(phase==="locked") input.focus();
      } finally { button.disabled=false; }
    };
    retry.onclick=reload;
    place();
    return report;
  }
  function place() {
    const home=anestState.panel==="hoje"&&anestShowsMe1();
    const slot=window.document.getElementById(home?"home-acervo":"questions-acervo");
    if(card.parentElement!==slot) slot.append(card);
    form.hidden=phase!=="locked";
    retry.hidden=phase!=="error";
    open.hidden=!home||phase!=="ready"||!bank?.questions.length;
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

function anestSetPanel(panel, point="all") {
  anestState.panel = panel;
  if (panel === "questoes") {
    anestState.topic = "all";
    AnestQuestions.selectPoint(point);
  }
  document.querySelectorAll("[data-panel]").forEach((btn) => {
    btn.classList.toggle("active", btn.getAttribute("data-panel") === panel);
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
  anestState.topic = topicId || "all";
  anestSetPanel("materiais");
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
    questoes: ["Questões", "Banco da sala escolhida"],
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
  const questions = (anestState.questions.items || []).filter(item=>anestMatches(item,filters));
  const materials = (anestState.materials.items || []).filter(item=>anestMatches(item,filters));
  const progress = AnestQuestions.loadProgress();
  const answered = questions.filter(item=>AnestQuestions.isGradable(item)&&progress[item.id]!=null).length;
  const pending = !questions.length && anestShowsMe1() && AnestRemote.phase()!=="ready";
  const counts = new Map();
  for(const item of questions) counts.set(item.topic,(counts.get(item.topic)||0)+1);

  document.getElementById("stat-questions").textContent = pending?"—":String(questions.length);
  document.getElementById("stat-materials").textContent = String(materials.length);
  document.getElementById("stat-answered").textContent = pending?"—":String(answered);
  const topics = anestVisibleTopics();
  document.getElementById("stat-tracks").textContent = String(topics.length);
  const statLabel = document.querySelector("#stat-tracks")?.previousElementSibling;
  if (statLabel) statLabel.textContent = "Pontos";

  const list = document.getElementById("home-topics");
  list.innerHTML = topics.map((topic) => {
    const count = counts.get(topic.id)||0;
    return `<div class="topic-item topic-row">
    <button type="button" class="topic-folder topic-main" data-topic="${topic.id}">
      <div>
        <strong>${topic.point ? `Ponto ${topic.point} · ` : ""}${topic.title}</strong>
        <div class="muted">${count ? `${count} ${count===1?"questão interativa":"questões interativas"} · Abrir materiais` : topic.detail || "Pastinha pronta para o material deste ponto."}</div>
      </div>
      <span class="badge">${topic.track}</span>
    </button>
    ${count ? `<button type="button" class="btn btn-ghost" data-study-topic="${topic.id}" aria-label="Responder questões do ${topic.point ? `Ponto ${topic.point}` : topic.track}">Responder questões</button>` : ""}
    </div>`;
  }).join("");

  list.querySelectorAll("[data-topic]").forEach((btn) => {
    btn.addEventListener("click", () => anestOpenFolder(btn.getAttribute("data-topic")));
  });
  list.querySelectorAll("[data-study-topic]").forEach((btn)=>{
    btn.addEventListener("click",()=>anestSetPanel("questoes",btn.dataset.studyTopic));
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
  anestRenderTracks();
  anestRenderExamFilters();
  AnestRemote.place();
  const f=anestFilters(), qRoot=document.getElementById("questions-root");
  const qMatch=x=>anestMatches(x,f);
  const pdfs=(anestState.materials.items||[]).filter(x=>x.kind==="PDF"&&(x.questionPdf||String(x.summary).includes("Questões por tema"))&&qMatch(x));
  const interactive=(anestState.questions.items||[]).some(qMatch);
  AnestQuestions.mount(qRoot,anestState.questions,f);
  qRoot.hidden=!interactive&&(pdfs.length>0 || (anestShowsMe1()&&AnestRemote.phase()!=="ready"));
  const pdfSection=document.getElementById("anest-question-pdfs");
  if(pdfSection){
    pdfSection.hidden=pdfs.length===0;
    if(pdfs.length)AnestMaterials.mount(document.getElementById("anest-question-pdfs-root"),{items:pdfs},f,anestVisibleTopics().filter(t=>pdfs.some(p=>p.topic===t.id)),topic=>{anestState.topic=topic;anestRender();});
  }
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

  const [curriculum, questions, materials, exams] = await Promise.all([
    fetch("data/curriculum.json").then((r) => r.json()),
    fetch("data/questions.json").then((r) => r.json()),
    fetch("data/materials.json").then((r) => r.json()),
    fetch("data/exams.json").then((r) => r.json())
  ]);

  anestState.curriculum = curriculum;
  let local = { questions: [], materials: [] };
  let remote = { questions: [], materials: [], exams: [] };
  const merge = (base, ...groups) => ({
    ...base,
    items: [...new Map([...(base.items || []), ...groups.flat()].map(
      item => [item.id ?? item, item]
    )).values()]
  });
  const assignBanks = () => {
    anestState.questions = merge(questions, local.questions, remote.questions);
    anestState.materials = merge(materials, remote.materials, local.materials.filter(item=>!(item.year==="r1"&&item.questionPdf)));
    anestState.exams = merge(exams, remote.exams);
  };
  const refreshLocal = async () => {
    local = await AnestPrivate.load();
    assignBanks();
    anestRender();
  };
  const refreshRemote = async () => {
    remote = await AnestRemote.load();
    assignBanks();
    anestRender();
  };
  const reportRemote = AnestRemote.install(refreshRemote);
  const reportLocal = AnestPrivate.install(refreshLocal);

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
  if (new URLSearchParams(location.search).get("acervo") === "me1") {
    anestSetArea("r1", "questoes");
  } else {
    anestSetPanel("entrada");
  }
  refreshLocal().catch(reportLocal);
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
