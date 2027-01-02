const AnestSimulations = (() => {
  const MAX_ZIP = 60 * 1024 * 1024;
  const MAX_JSON = 8 * 1024 * 1024;
  const MAX_IMAGE = 8 * 1024 * 1024;
  const MAX_TOTAL_IMAGES = 100 * 1024 * 1024;
  const text = v => typeof v==="string" && !!v.trim();
  const areaOf = level => /^(me[123]|tea|tsa)$/i.test(level||"") ? level.toLowerCase() : null;
  const imgType = name => /\.png$/i.test(name)?"image/png":/\.jpe?g$/i.test(name)?"image/jpeg":/\.webp$/i.test(name)?"image/webp":null;
  let exams = [], pictures = new Map(), urls = [], lastOnline;

  function transact(mode, action) {
    return new Promise((resolve,reject)=>{
      const req=indexedDB.open("medhub-anestesio-simulados-v1",1);
      req.onupgradeneeded=()=>req.result.createObjectStore("arquivo");
      req.onerror=()=>reject(req.error);
      req.onsuccess=()=>{
        const db=req.result;
        const tx=db.transaction("arquivo",mode);
        const op=action(tx.objectStore("arquivo"));
        tx.oncomplete=()=>{db.close();resolve(op.result);};
        tx.onabort=tx.onerror=()=>{db.close();reject(tx.error||op.error);};
      };
    });
  }

  async function parse(file) {
    if(!file?.size || file.size>MAX_ZIP) throw Error("Selecione um ZIP com até 60 MB.");
    const entries = new Map();
    for (const entry of await AnestPrivate.entries(file)) {
      if(entries.has(entry.name)) throw Error("O ZIP contém arquivos com o mesmo nome.");
      entries.set(entry.name,entry);
    }
    const banks = [...entries.values()].filter(e=>/(^|\/)(ME[123]|TEA|TSA)\.json$/i.test(e.name));
    if(!banks.length) throw Error("Não encontrei ME1.json, ME2.json, ME3.json, TEA.json ou TSA.json no ZIP.");
    const groups = new Map(), images = new Map(), ids = new Set();
    let imageBytes=0, questionCount=0;
    for(const entry of banks) {
      if(entry.size>MAX_JSON) throw Error("O JSON excede 8 MB: "+entry.name);
      const raw=JSON.parse(await (await entry.blob(MAX_JSON)).text());
      const questions=raw?.questoes;
      if(!Array.isArray(questions)||!questions.length||(raw.total_questoes!=null&&raw.total_questoes!==questions.length)) {
        throw Error("Lista de questões ausente, vazia ou com total divergente: "+entry.name);
      }
      questionCount+=questions.length;
      if(questionCount>3000) throw Error("O pacote excede 3.000 questões.");
      const base=entry.name.slice(0,entry.name.lastIndexOf("/")+1);
      for(const q of questions) {
        const origin=q?.origem, area=areaOf(q?.nivel), number=origin?.numero_questao;
        if(!area||!text(origin?.identificacao_prova)||!Number.isInteger(origin?.ano_prova)||!Number.isInteger(number)||number<1||
          !text(q.id)||ids.has(q.id)||!text(q.enunciado)||!text(q.comentario_geral)||typeof q.habilitada_para_simulado!=="boolean") {
          throw Error("Questão com identificação, enunciado ou comentário inválido: "+(q?.id||entry.name));
        }
        const choices=q.alternativas;
        if(!Array.isArray(choices)||choices.length<2||choices.length>26||
          choices.some((a,i)=>a?.id!==String.fromCharCode(65+i)||!text(a.texto)||!text(a.comentario))) {
          throw Error("Alternativas ou comentários incompletos na questão "+q.id+".");
        }
        if(!choices.some(a=>a.id===q.gabarito) && !(q.gabarito===null&&!q.habilitada_para_simulado)) {
          throw Error("Gabarito incompatível com as alternativas na questão "+q.id+".");
        }
        if(q.imagens!=null&&!Array.isArray(q.imagens)) throw Error("Lista de figuras inválida na questão "+q.id+".");
        ids.add(q.id);
        const figures=q.imagens||[];
        const findImage=(path,description)=>{
          const item=entries.get(base+path)||entries.get(path), type=imgType(path);
          if(!type || !item || item.size>MAX_IMAGE || !item.size) {
            if(!q.habilitada_para_simulado) return null;
            throw Error("Figura ausente ou inválida na questão "+q.id+".");
          }
          if(!images.has(item.name)) {
            imageBytes+=item.size;
            if(imageBytes>MAX_TOTAL_IMAGES) throw Error("As figuras excedem 100 MB no total.");
            images.set(item.name,{item,type});
          }
          return {path:item.name,description};
        };
        const stemFigures=figures.filter(i=>i?.posicao==="enunciado").map(i=>findImage(i.arquivo,i.descricao)).filter(Boolean);
        const alternatives=choices.map(a=>{
          const figure=figures.find(i=>i?.posicao==="alternativa"&&i.alternativa_id===a.id);
          const path=a.imagem||figure?.arquivo;
          return path?findImage(path,figure?.descricao||"Figura da alternativa "+a.id):null;
        });
        const key=JSON.stringify([area,origin.ano_prova,origin.identificacao_prova.trim()]);
        if(!groups.has(key)) groups.set(key,{id:"simulado:"+key,title:origin.identificacao_prova.trim(),area,year:origin.ano_prova,items:[]});
        groups.get(key).items.push({
          id:"simulado:"+q.id,year:area,number,theme:q.tema,stem:q.enunciado,choices:choices.map(a=>a.texto),
          ...(q.versao_resposta===2?{progressId:"simulado-revisao-2:"+q.id}:{}),
          answer:choices.findIndex(a=>a.id===q.gabarito),enabled:q.habilitada_para_simulado,reviewNote:q.alerta_revisao,
          comment:q.comentario_geral,hint:q.como_pensar,choiceComments:choices.map(a=>a.comentario),stemFigures,alternatives,
          references:(Array.isArray(q.referencias_complementares)?q.referencias_complementares:[]).map(ref=>({title:ref?.titulo,url:ref?.url}))
        });
      }
    }
    const result=[...groups.values()].sort((a,b)=>b.year-a.year||a.title.localeCompare(b.title,"pt-BR",{numeric:true}));
    for(const exam of result) {
      exam.items.sort((a,b)=>a.number-b.number);
      if(new Set(exam.items.map(q=>q.number)).size!==exam.items.length) throw Error("Numeração repetida em "+exam.title+".");
    }
    const blobs=new Map();
    for(const [name,{item,type}] of images) {
      const blob=await item.blob(MAX_IMAGE);
      const sig=new Uint8Array(await blob.slice(0,12).arrayBuffer());
      const valid=type==="image/png"?[137,80,78,71,13,10,26,10].every((v,i)=>sig[i]===v):
        type==="image/jpeg"?sig[0]===255&&sig[1]===216&&sig[2]===255:
        String.fromCharCode(...sig.slice(0,4))==="RIFF"&&String.fromCharCode(...sig.slice(8,12))==="WEBP";
      if(!valid) throw Error("Figura inválida no pacote: "+name);
      blobs.set(name,blob.slice(0,blob.size,type));
    }
    return {exams:result,pictures:blobs,questionCount};
  }

  function close() {
    urls.forEach(url=>URL.revokeObjectURL(url));
    urls=[];
  }
  function setBank(result) {
    exams=result.exams;
    pictures=result.pictures;
    return {exams:exams.length,questions:result.questionCount};
  }
  async function importArchive(file) {
    const result=await parse(file);
    await transact("readwrite", store=>store.put(file,"atual"));
    return setBank(result);
  }
  async function restore() {
    const file=await transact("readonly", store=>store.get("atual"));
    return file ? setBank(await parse(file)) : null;
  }
  async function fetchAsset(name) {
    const response=await fetch("/api/acervo",{
      method:"POST",cache:"no-store",credentials:"same-origin",
      headers:{"Content-Type":"application/json"},body:JSON.stringify({name})
    });
    if(response.status===404||response.status===401) return null;
    if(!response.ok) throw Error("Não foi possível carregar o simulado online.");
    return response;
  }
  async function catalog() {
    const revised=await fetchAsset("me1-simulados-v2.json"), version=revised?2:1;
    const response=revised||await fetchAsset("me1-simulados-v1.json");
    if(!response) return [];
    const data=await response.json(), ids=new Set();
    const partName=new RegExp(`^me1-simulados-v${version}-\\d{3}-\\d{2}\\.bin$`);
    if(data?.version!==version||!Array.isArray(data.exams)) throw Error("Catálogo de simulados inválido.");
    for(const exam of data.exams) {
      if(exam?.area!=="me1"||!text(exam.id)||ids.has(exam.id)||!text(exam.title)||!Number.isInteger(exam.year)||
         !Number.isInteger(exam.questions)||exam.questions<1||!Number.isInteger(exam.gradable)||exam.gradable<0||
         exam.gradable>exam.questions||!Array.isArray(exam.parts)||!exam.parts.length||
         exam.parts.some(p=>typeof p?.name!=="string"||!partName.test(p.name)||
           !Number.isInteger(p.bytes)||p.bytes<1||p.bytes>4_000_000)||
         exam.parts.reduce((n,p)=>n+p.bytes,0)>MAX_ZIP) throw Error("Simulado inválido no catálogo.");
      ids.add(exam.id);
    }
    return data.exams.sort((a,b)=>b.year-a.year||a.title.localeCompare(b.title,"pt-BR",{numeric:true}));
  }
  async function loadExam(exam) {
    if(!exam.parts) return {exam,pictures};
    if(lastOnline?.exam.id===exam.id) return lastOnline;
    const parts=await Promise.all(exam.parts.map(async part=>{
      const response=await fetchAsset(part.name);
      if(!response) throw Error("Parte do simulado indisponível.");
      const blob=await response.blob();
      if(blob.size!==part.bytes) throw Error("Simulado incompleto.");
      return blob;
    }));
    const result=await parse(new Blob(parts,{type:"application/zip"}));
    const data=result.exams[0];
    if(result.exams.length!==1||data.id!==exam.id||result.questionCount!==exam.questions||
       data.items.filter(q=>q.enabled).length!==exam.gradable) throw Error("O conteúdo não confere com o catálogo.");
    lastOnline={exam:data,pictures:result.pictures};
    return lastOnline;
  }
  function open(data) {
    close();
    const {exam,pictures}=data;
    const image=ref=>{
      if(!ref||!pictures.has(ref.path)) return null;
      const url=URL.createObjectURL(pictures.get(ref.path));
      urls.push(url);
      return {url,description:ref.description};
    };
    return exam.items.map(q=>({...q,figures:q.stemFigures.map(image).filter(Boolean),choiceFigures:q.alternatives.map(image)}));
  }
  return {importArchive,restore,list:()=>exams,catalog,loadExam,open,close};
})();
