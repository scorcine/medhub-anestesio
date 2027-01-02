const AnestQuestions = (() => {
  const KEY = "medhub-anestesio-progress-v1";
  const SCORE_KEY = "medhub-anestesio-desempenho-v1";
  const ATTEMPT_KEY = "medhub-anestesio-simulado-pontos-v1";
  const EXAM_ATTEMPT_PREFIX = "medhub-anestesio-simulado-prova-v1:";
  const esc = v => String(v ?? "").replace(/[&<>"']/g, c => ({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]));
  function loadProgress() {
    try { return JSON.parse(localStorage.getItem(KEY) || "{}") || {}; } catch (_) { return {}; }
  }
  function saveProgress(progress) {
    try { localStorage.setItem(KEY,JSON.stringify(progress)); } catch (_) {}
  }
  function matches(item, filters) {
    return (filters.year === "all" || item.year === filters.year) &&
      (filters.exam === "all" || item.exam === filters.exam || item.exam === "ambos") &&
      (filters.topic === "all" || item.topic === filters.topic);
  }
  const figure = (image) => image && /^(?:blob:|\/api\/acervo\?figura=me1-tematico-v1%2Fimagens%2Fp(?:0[1-9]|1[0-9])%2Fme1_ponto_[\d_a-z]+\.png$)/.test(image.url || "") ?
    '<img loading="lazy" style="max-width:100%;max-height:420px;object-fit:contain;margin:8px 0" src="'+esc(image.url)+'" alt="'+esc(image.description || "Figura da questão")+'">' : "";
  const letter = i => String.fromCharCode(65+i);
  const hasKey = item => Number.isInteger(item.answer) && item.answer>=0 && item.answer<(item.choices||[]).length;
  const isGradable = item => item.enabled!==false && hasKey(item);
  const topicKey = item => item.topic||"";
  const progressKey = item => item.progressId||item.id;
  const scoreKey = item => String(item.id).replace(/^simulado:/,"");
  const validAnswer = (item,value) => Number.isInteger(value)&&value>=0&&value<item.choices.length;
  const percent = new Intl.NumberFormat("pt-BR",{maximumFractionDigits:1});

  function rememberScores(items,answerOf,{legacy=false}={}) {
    let scores=new Map();
    try {
      scores=new Map(Object.entries(JSON.parse(localStorage.getItem(SCORE_KEY)||"{}")||{})
        .filter(([,value])=>typeof value==="boolean"));
    } catch (_) {}
    let changed=false;
    for(const item of items) {
      if(!isGradable(item)) continue;
      const key=scoreKey(item), value=answerOf(item);
      if(!validAnswer(item,value)||(legacy&&scores.has(key))||scores.get(key)===(value===item.answer)) continue;
      scores.set(key,value===item.answer);
      changed=true;
    }
    if(changed) {
      try { localStorage.setItem(SCORE_KEY,JSON.stringify(Object.fromEntries(scores))); } catch (_) {}
    }
    return scores;
  }
  function restoreScores(items) {
    const progress=loadProgress();
    return rememberScores(items,item=>progress[progressKey(item)],{legacy:true});
  }
  function scoreCounts(items,answerOf) {
    let correct=0, wrong=0;
    for(const item of items) {
      if(!isGradable(item)) continue;
      const value=answerOf(item);
      if(!validAnswer(item,value)) continue;
      if(value===item.answer) correct++;
      else wrong++;
    }
    return {correct,wrong};
  }
  function overallScore(items,scope) {
    const scores=restoreScores(items);
    const correct=[...scores.values()].filter(Boolean).length;
    const scoped=new Set(scope.filter(isGradable).map(scoreKey));
    return {correct,wrong:scores.size-correct,answeredInScope:[...scoped].filter(key=>scores.has(key)).length};
  }
  function scoreMarkup({correct,wrong},label,totalQuestions=null) {
    const total=correct+wrong, right=total?Math.round(correct/total*1000)/10:0;
    const wrongPct=total?Math.round((100-right)*10)/10:0;
    return '<div class="score-card" role="status"><div class="score-head"><strong>'+esc(label)+'</strong><span class="muted">'+
      (totalQuestions===null?total:total+'/'+totalQuestions)+' '+(total===1&&totalQuestions===null?"respondida":"respondidas")+
      '</span></div><div class="score-track" aria-hidden="true">'+
      (total?'<span class="score-right" style="width:'+right+'%"></span><span class="score-wrong" style="width:'+wrongPct+'%"></span>':'')+
      '</div><div class="score-legend"><span>Acertos <b>'+ (total?percent.format(right)+'%':'—')+
      '</b></span><span>Erros <b>'+(total?percent.format(wrongPct)+'%':'—')+'</b></span></div></div>';
  }
  function mountResumeChoice(root,description,onContinue,onRestart,onOther,otherLabel="Escolher outro modo",
    [continueLabel,restartLabel]=["Continuar respondendo","Iniciar novamente"]) {
    root.innerHTML='<section class="material-card resume-choice"><h3 tabindex="-1">Já existe progresso salvo</h3>'+
      '<p class="muted">'+esc(description)+'</p><div class="section-cta">'+
      '<button type="button" class="btn btn-primary" data-study-continue>'+esc(continueLabel)+'</button>'+
      '<button type="button" class="btn btn-ghost" data-study-restart>'+esc(restartLabel)+'</button>'+
      (onOther?'<button type="button" class="btn btn-ghost" data-study-other>'+esc(otherLabel)+'</button>':'')+
      '</div></section>';
    root.querySelector("[data-study-continue]").onclick=onContinue;
    root.querySelector("[data-study-restart]").onclick=onRestart;
    if(onOther) root.querySelector("[data-study-other]").onclick=onOther;
    root.querySelector(".resume-choice h3").focus();
  }
  const timedResumeMessage = attempt => attempt.finished||Date.now()>=attempt.deadline?
    "O simulado terminou. Continue para ver o resultado ou inicie uma nova tentativa.":
    "Continue o simulado com o tempo restante ou inicie uma nova tentativa.";
  function attemptStore(key) {
    let value;
    return {
      get() {
        if(value!==undefined) return value;
        try {
          const saved=JSON.parse(sessionStorage.getItem(key));
          value=saved&&Array.isArray(saved.ids)&&saved.ids.length&&Number.isFinite(saved.deadline)&&
            Array.isArray(saved.points)&&saved.answers&&typeof saved.answers==="object"?saved:null;
        } catch (_) { value=null; }
        return value;
      },
      set(next) {
        value=next;
        try {
          if(next) sessionStorage.setItem(key,JSON.stringify(next));
          else sessionStorage.removeItem(key);
        } catch (_) {}
      }
    };
  }
  const {get:getAttempt,set:rememberAttempt}=attemptStore(ATTEMPT_KEY);
  const examAttempts=new Map();
  function examAttempt(id) {
    if(!examAttempts.has(id)) examAttempts.set(id,attemptStore(EXAM_ATTEMPT_PREFIX+id));
    return examAttempts.get(id);
  }
  function newAttempt(ids,minutes,points=[]) {
    if(!ids.length||!Number.isInteger(minutes)||minutes<1||minutes>1440) return null;
    return {ids,points,deadline:Date.now()+minutes*60000,index:0,answers:{},finished:null};
  }
  function startTimed(items,minutes,{personalized=false,replace=false}={}) {
    const graded=items.filter(isGradable);
    const next=newAttempt(graded.map(item=>item.id),minutes,[...new Set(items.map(topicKey))]);
    if((getAttempt()&&!replace)||!next) return false;
    if(personalized) next.personalized=true;
    rememberAttempt(next);
    return true;
  }
  function startExamTimed(id,items,minutes) {
    const store=examAttempt(id), next=newAttempt(items.map(progressKey),minutes);
    if(store.get()||!next||!items.some(isGradable)) return false;
    store.set(next);
    return true;
  }
  function examAttemptState(id) {
    const current=examAttempt(id).get();
    return current?(current.finished||Date.now()>=current.deadline?"result":"pending"):null;
  }
  function mountExamTimed(root,id,items,onBack,{ask=false}={}) {
    const store=examAttempt(id), current=store.get();
    if(!current) return false;
    const restart=()=>{store.set(null);onBack();};
    if(items.length!==current.ids.length||items.some((item,i)=>progressKey(item)!==current.ids[i])) {
      root.innerHTML='<div class="empty-state"><h3>A prova foi atualizada</h3><p class="muted">Esta tentativa usava outra versão das questões.</p><button type="button" class="btn btn-ghost">Voltar aos modos</button></div>';
      root.querySelector("button").onclick=restart;
      return true;
    }
    const show=()=>{
      mountTimed(root,items,current,onBack,{fullExam:true,persist:store.set,backLabel:"Voltar aos modos"});
      root.querySelector(".timed-header h2[tabindex], [data-question-stem]")?.focus();
    };
    if(ask) mountResumeChoice(root,timedResumeMessage(current),show,restart,onBack);
    else show();
    return true;
  }
  function mountModes(root,items,onStart) {
    const graded=items.filter(isGradable).length;
    if(!items.length) {
      root.innerHTML='<p class="muted">Ainda não há questões publicadas para este ponto.</p>';
      return;
    }
    root.innerHTML='<div class="study-modes-grid">'+
      '<article class="material-card"><h3>Modo treino</h3><p class="muted">Sem cronômetro. Veja o gabarito comentado depois de cada resposta.</p><button type="button" class="btn btn-primary" data-start-training>Começar treino</button></article>'+
      '<article class="material-card"><h3>Modo simulado</h3><p class="muted">Escolha a duração. O gabarito só aparece ao finalizar ou quando o tempo acabar.</p>'+
      (graded?'<form data-timed-setup><label>Tempo em minutos <input name="minutes" type="number" inputmode="numeric" min="1" max="1440" step="1" value="30" required></label>'+
        '<button type="submit" class="btn btn-primary">Começar simulado</button><span class="muted">'+graded+(graded===1?' questão pontuável':' questões pontuáveis')+'</span></form>':
        '<p class="muted">Ainda não há questões pontuáveis para um simulado.</p>')+'</article></div>';
    root.querySelector("[data-start-training]").onclick=()=>onStart("training");
    const timed=root.querySelector("[data-timed-setup]");
    if(timed) timed.onsubmit=e=>{
      e.preventDefault();
      const minutes=timed.elements.minutes.valueAsNumber;
      if(Number.isInteger(minutes)&&minutes>=1&&minutes<=1440) onStart("timed",minutes);
    };
  }
  function studyPoints(items) {
    const groups=new Map();
    for(const item of items) {
      const key=topicKey(item), match=/^ponto-(\d+)$/.exec(key);
      if(!groups.has(key)) {
        const label=match?`Ponto ${Number(match[1])}`:key?(item.theme||key):"Questões sem ponto definido";
        const title=match&&item.theme?`${label} · ${item.theme}`:label;
        groups.set(key,{key,label,title,point:match?Number(match[1]):Infinity,total:0,practice:0});
      }
      const group=groups.get(key);
      group.total++;
      if(isGradable(item)) group.practice++;
    }
    return [...groups.values()].sort((a,b)=>a.point-b.point||a.title.localeCompare(b.title,"pt-BR",{numeric:true}));
  }
  const planKey = filters => `medhub-anestesio-selecao-v1:${filters.year}:${filters.exam}`;
  function loadPlan(filters) {
    try {
      const saved=JSON.parse(sessionStorage.getItem(planKey(filters)));
      if(Array.isArray(saved?.quotas)&&Array.isArray(saved?.ids)&&
        saved.quotas.every(pair=>Array.isArray(pair)&&pair.length===2&&typeof pair[0]==="string"&&Number.isInteger(pair[1])&&pair[1]>0)) return saved;
    } catch (_) {}
    return {quotas:[],ids:[]};
  }
  function savePlan(filters,plan) {
    try { sessionStorage.setItem(planKey(filters),JSON.stringify(plan)); } catch (_) {}
  }
  function quotasFor(items) {
    const counts=new Map();
    for(const item of items) counts.set(topicKey(item),(counts.get(topicKey(item))||0)+1);
    return counts;
  }
  function equalQuotas(left,right) {
    return left.size===right.size&&[...left].every(([key,count])=>right.get(key)===count);
  }
  function resolveSelection(available,plan) {
    const byId=new Map(available.filter(isGradable).map(item=>[item.id,item]));
    const selected=[...new Set(plan.ids)].map(id=>byId.get(id)).filter(Boolean);
    return selected.length>0&&selected.length===plan.ids.length&&equalQuotas(quotasFor(selected),new Map(plan.quotas))?selected:null;
  }
  function sample(items,count) {
    const copy=items.slice();
    for(let i=0;i<count;i++) {
      const j=i+Math.floor(Math.random()*(copy.length-i));
      [copy[i],copy[j]]=[copy[j],copy[i]];
    }
    return copy.slice(0,count);
  }
  function drawPlan(available,quotas) {
    const pools=new Map([...quotas.keys()].map(key=>[key,[]]));
    for(const item of available) if(isGradable(item)) pools.get(topicKey(item))?.push(item);
    const selected=[...quotas].flatMap(([key,count])=>sample(pools.get(key),count));
    return {quotas:[...quotas],ids:sample(selected,selected.length).map(item=>item.id)};
  }
  function mountCustomPicker(root,points,state,onBack,onSubmit) {
    const form=document.createElement("form");
    form.className="material-card study-picker study-custom";
    form.innerHTML='<fieldset><legend tabindex="-1">Monte seu treino ou simulado</legend>'+
      '<p class="muted">Escolha quantas questões sortear de cada tema. Deixe 0 para não incluir o tema.</p>'+
      '<div class="study-options">'+points.map((point,i)=>
        '<label class="study-option study-quota"><span><strong>'+esc(point.title)+'</strong><span class="muted">'+
        point.practice+(point.practice===1?' questão disponível':' questões disponíveis')+'</span></span>'+
        '<input type="number" inputmode="numeric" min="0" max="'+point.practice+'" step="1" value="0" data-study-quota="'+i+
        '" aria-label="'+esc("Quantidade · "+point.title)+'"></label>').join("")+'</div></fieldset>'+
      '<div class="study-session"><p class="muted" role="status" data-study-count></p><div class="study-picker-actions">'+
      '<button type="button" class="btn btn-ghost" data-study-full>'+ (state.backToPoint?"Voltar ao ponto":"Estudar pontos completos")+'</button>'+
      '<button type="submit" class="btn btn-primary" disabled>Escolher modo</button></div></div>';
    root.replaceChildren(form);
    const counts=new Map(state.customPlan.quotas);
    const inputs=[...form.querySelectorAll("[data-study-quota]")];
    const status=form.querySelector("[data-study-count]"), next=form.querySelector('[type="submit"]');
    inputs.forEach((input,i)=>{
      const count=counts.get(points[i].key);
      if(Number.isInteger(count)&&count>=0) input.value=Math.min(count,points[i].practice);
    });
    const update=()=>{
      const quotas=new Map();
      let invalid=null, total=0;
      inputs.forEach((input,i)=>{
        const point=points[i], count=input.value===""?0:input.valueAsNumber;
        const valid=input.validity.valid&&Number.isInteger(count)&&count>=0&&count<=point.practice;
        input.setAttribute("aria-invalid",String(!valid));
        if(!valid) invalid??=point;
        else if(count>0) {quotas.set(point.key,count);total+=count;}
        input.closest(".study-quota").classList.toggle("has-quantity",valid&&count>0);
      });
      next.disabled=!!invalid||!total;
      status.textContent=invalid?`${invalid.label}: informe um número inteiro de 0 a ${invalid.practice}.`:
        total?`${total} ${total===1?"questão":"questões"} em ${quotas.size} ${quotas.size===1?"tema":"temas"}`:"Nenhuma questão selecionada";
      return invalid||!total?null:quotas;
    };
    form.oninput=update;
    form.querySelector("[data-study-full]").onclick=onBack;
    form.onsubmit=e=>{
      e.preventDefault();
      const quotas=update();
      if(quotas) onSubmit(quotas);
    };
    update();
  }
  function mountStudy(root,bank,filters,state) {
    const pending=getAttempt();
    if(pending&&state.mode!=="training"&&!state.skipTimed) {
      const byId=new Map((bank.items||[]).map(item=>[item.id,item]));
      // Uma questão colocada em revisão após o início não invalida a tentativa salva.
      const items=pending.ids.map(id=>byId.get(id)).filter(Boolean);
      if(items.length===pending.ids.length) {
        const back=()=>{
          state.skipTimed=true;
          state.resumeTimed=false;
          state.mode=null;
          if(state.backToPoint) {state.backToPoint();return;}
          state.active=false;
          if(!state.custom) state.points=new Set(pending.points);
          mountStudy(root,bank,filters,state);
          root.querySelector(".study-picker legend")?.focus();
        };
        const show=()=>{
          state.resumeTimed=true;
          mountTimed(root,items,pending,back,{backLabel:state.backToPoint?"Voltar ao ponto":"Voltar aos pontos"});
        };
        const restart=()=>{
          rememberAttempt(null);
          state.resumeTimed=false;
          if(pending.personalized) {
            const available=items.filter(item=>isGradable(item)&&matches(item,filters));
            state.custom=true;
            state.active=available.length===items.length;
            state.mode=null;
            state.customPlan={quotas:[...quotasFor(available)],ids:available.map(item=>item.id)};
            if(state.active) savePlan(filters,state.customPlan);
            mountStudy(root,bank,filters,state);
            root.querySelector("[name=minutes], .study-picker legend")?.focus();
            return;
          }
          state.custom=false;
          if(state.backToPoint&&pending.points.length===1&&state.points.has(pending.points[0])) {
            state.backToPoint();
            document.querySelector("#point-modes [name=minutes]")?.focus();
            return;
          }
          state.backToPoint=null;
          state.active=true;
          state.mode=null;
          state.points=new Set(pending.points);
          mountStudy(root,bank,filters,state);
          root.querySelector("[name=minutes]")?.focus();
        };
        if(state.resumeTimed) show();
        else mountResumeChoice(root,timedResumeMessage(pending),()=>{
          show();
          root.querySelector(".timed-header h2[tabindex], [data-question-stem]")?.focus();
        },restart,back,state.backToPoint?"Voltar ao ponto":"Escolher pontos");
        return;
      }
      root.innerHTML='<div class="empty-state"><h2>Este simulado não está mais disponível</h2><p class="muted">O banco de questões mudou desde o início da tentativa.</p><button type="button" class="btn btn-ghost">Voltar aos pontos</button></div>';
      root.querySelector("button").onclick=()=>{rememberAttempt(null);state.active=false;mountStudy(root,bank,filters,state);};
      return;
    }
    const available=(bank.items||[]).filter(item=>matches(item,filters));
    const points=studyPoints(available);
    if(!points.length) {
      root.innerHTML='<div class="empty-state"><h2>Ainda não há questões publicadas nesta sala</h2></div>';
      return;
    }
    const valid=new Set(points.map(point=>point.key));
    state.points=new Set([...state.points].filter(key=>valid.has(key)));
    if(state.custom) state.customPlan??=loadPlan(filters);
    const customSelection=state.custom&&state.active?resolveSelection(available,state.customPlan):null;
    if(state.active&&(state.custom?customSelection:state.points.size)) {
      const chosen=points.filter(point=>state.points.has(point.key));
      const selected=customSelection||available.filter(item=>state.points.has(topicKey(item)));
      const label=state.custom?`${selected.length} ${selected.length===1?"questão":"questões"} em ${state.customPlan.quotas.length} ${state.customPlan.quotas.length===1?"tema":"temas"}`:
        chosen.length===1?chosen[0].title:`${chosen.length} pontos selecionados`;
      const header=document.createElement("div");
      header.className="study-session";
      header.innerHTML='<p class="muted">'+(state.mode==="training"?"Modo treino · ":"")+esc(label)+
        '</p><div class="study-picker-actions">'+(state.custom&&!state.mode?'<button type="button" class="btn btn-ghost" data-study-redraw>Sortear novamente</button>':'')+
        '<button type="button" class="btn btn-ghost" data-study-edit>'+(state.custom?"Alterar quantidades":state.backToPoint?"Voltar ao ponto":"Alterar pontos")+'</button></div>';
      const quiz=document.createElement("div");
      root.replaceChildren(header,quiz);
      header.querySelector("[data-study-edit]").onclick=()=>{
        if(state.backToPoint&&!state.custom) {state.backToPoint();return;}
        state.active=false;
        mountStudy(root,bank,filters,state);
        root.querySelector(".study-picker legend")?.focus();
      };
      const redraw=header.querySelector("[data-study-redraw]");
      if(redraw) redraw.onclick=()=>{
        state.customPlan=drawPlan(available,new Map(state.customPlan.quotas));
        savePlan(filters,state.customPlan);
        mountStudy(root,bank,filters,state);
        root.querySelector("[data-start-training]")?.focus();
      };
      if(state.mode==="training") mount(quiz,{items:selected},filters,{settings:state});
      else mountModes(quiz,selected,(mode,minutes)=>{
        if(mode==="timed") {
          const launch=(replace=false)=>{
            if(!startTimed(selected,minutes,{personalized:!!state.custom,replace})) return;
            state.mode="timed";
            state.skipTimed=false;
            state.resumeTimed=true;
            mountStudy(root,bank,filters,state);
            root.querySelector("[data-question-stem]")?.focus();
          };
          if(getAttempt()) mountResumeChoice(quiz,"Já existe um simulado salvo. Você pode retomá-lo ou substituí-lo por esta nova seleção.",
            ()=>{
              state.skipTimed=false;
              state.resumeTimed=true;
              mountStudy(root,bank,filters,state);
            },
            ()=>launch(true),()=>{mountStudy(root,bank,filters,state);root.querySelector("[name=minutes]")?.focus();},
            "Voltar aos modos",["Abrir simulado anterior","Substituir pelo novo simulado"]);
          else launch();
          return;
        }
        state.trainingAnswers=null;
        state.trainingPosition=null;
        state.mode=mode;
        mountStudy(root,bank,filters,state);
        root.querySelector("[data-question-stem]")?.focus();
      });
      return;
    }
    state.active=false;
    const canCustomize=points.some(point=>point.practice);
    if(state.custom&&canCustomize) {
      mountCustomPicker(root,points.filter(point=>point.practice),state,()=>{
        if(state.backToPoint) {state.backToPoint();return;}
        state.custom=false;
        mountStudy(root,bank,filters,state);
        root.querySelector("[data-study-custom]")?.focus();
      },quotas=>{
        if(!equalQuotas(quotas,new Map(state.customPlan.quotas))||!resolveSelection(available,state.customPlan)) {
          state.customPlan=drawPlan(available,quotas);
          savePlan(filters,state.customPlan);
        }
        state.active=true;
        state.mode=null;
        mountStudy(root,bank,filters,state);
        root.querySelector("[data-start-training]")?.focus();
      });
      return;
    }
    state.custom=false;
    const form=document.createElement("form");
    form.className="material-card study-picker";
    form.innerHTML='<fieldset><legend tabindex="-1">Quais pontos você quer estudar?</legend><p class="muted">Escolha um ou mais pontos com questões publicadas.</p>'+
      (canCustomize?'<p><button type="button" class="btn btn-ghost" data-study-custom>Montar treino ou simulado por quantidade</button></p>':'')+
      (points.length>1?'<label class="study-all"><input type="checkbox" data-study-all> Selecionar todos os pontos</label>':'')+
      '<div class="study-options">'+points.map((point,i)=>{
        const review=point.total-point.practice;
        const detail=[point.practice?`${point.practice} ${point.practice===1?"questão":"questões"} para praticar`:null,
          review?`${review} para revisão`:null].filter(Boolean).join(" · ");
        return '<label class="study-option"><input type="checkbox" data-study-point value="'+i+'"><span><strong>'+
          esc(point.title)+'</strong><span class="muted">'+esc(detail)+'</span></span></label>';
      }).join("")+'</div></fieldset>'+
      '<div class="study-session"><p class="muted" role="status" data-study-count></p><button type="submit" class="btn btn-primary" disabled>Escolher modo</button></div>';
    root.replaceChildren(form);
    const options=[...form.querySelectorAll("[data-study-point]")];
    const all=form.querySelector("[data-study-all]"), start=form.querySelector('[type="submit"]');
    const custom=form.querySelector("[data-study-custom]");
    if(custom) custom.onclick=()=>{
      state.custom=true;
      mountStudy(root,bank,filters,state);
      root.querySelector(".study-picker legend")?.focus();
    };
    options.forEach((input,i)=>{input.checked=state.points.has(points[i].key);});
    function update() {
      const chosen=points.filter((_,i)=>options[i].checked);
      const total=chosen.reduce((sum,point)=>sum+point.total,0);
      state.points=new Set(chosen.map(point=>point.key));
      start.disabled=!chosen.length;
      form.querySelector("[data-study-count]").textContent=total?`${total} ${total===1?"questão selecionada":"questões selecionadas"}`:"Nenhum ponto selecionado";
      if(all) {
        all.checked=chosen.length===points.length;
        all.indeterminate=chosen.length>0&&chosen.length<points.length;
      }
    }
    options.forEach(input=>input.onchange=update);
    if(all) all.onchange=()=>{options.forEach(input=>{input.checked=all.checked;});update();};
    form.onsubmit=e=>{
      e.preventDefault();
      update();
      if(!state.points.size) return;
      state.active=true;
      state.mode=null;
      state.year="all";
      state.review=false;
      mountStudy(root,bank,filters,state);
      root.querySelector("[data-start-training]")?.focus();
    };
    update();
  }
  function feedback(item) {
    const links=(item.references||[]).flatMap(ref=>{
      if(typeof ref?.url!=="string"||!/^https:\/\//i.test(ref.url)||typeof ref.title!=="string") return [];
      try {
        const url=new URL(ref.url);
        return ['<li><a href="'+esc(url.href)+'" target="_blank" rel="noopener noreferrer">'+esc(ref.title)+'</a></li>'];
      } catch (_) { return []; }
    }).join("");
    const heading=hasKey(item)?(isGradable(item)?"Gabarito comentado · ":"Gabarito informado, em revisão · ")+letter(item.answer):"Sem resposta única";
    return '<div class="material-card" data-feedback tabindex="-1"><h3>'+heading+'</h3>'+
      (item.adapted?'<p class="muted">O gabarito vale para esta versão adaptada da questão.</p>':'')+
      (item.hint?'<p><strong>Como pensar:</strong> '+esc(item.hint)+'</p>':'')+
      '<p style="white-space:pre-wrap">'+esc(item.comment||"Sem comentário.")+'</p>'+
      (item.choiceComments||[]).map((c,i)=>c?'<p><strong>'+letter(i)+'. </strong>'+esc(c)+'</p>':'').join("")+
      (links?'<p><strong>Referências</strong></p><ul>'+links+'</ul>':'')+
      '<p class="muted">'+(item.source?esc(item.source)+' · ':'')+
      (item.hint?'Revisão educacional; não é gabarito oficial.':'Comentários educacionais, pendentes de revisão médica.')+'</p></div>';
  }
  function mountTimed(root,items,session,back,{fullExam=false,persist=rememberAttempt,backLabel}={}) {
    let ticker;
    session.index=Number.isInteger(session.index)?Math.max(0,Math.min(session.index,items.length-1)):0;
    const header=document.createElement("section"), view=document.createElement("div");
    header.className="material-card timed-header";
    root.replaceChildren(header,view);
    const graded=items.filter(isGradable);
    const responseId=item=>fullExam?item.id:progressKey(item);
    const answerOf=item=>Object.hasOwn(session.answers,responseId(item))?session.answers[responseId(item)]:null;
    const answeredItems=()=>graded.filter(item=>validAnswer(item,answerOf(item)));
    function finish(reason) {
      if(session.finished) return;
      session.finished=reason;
      session.index=0;
      persist(session);
      clearInterval(ticker);
      rememberScores(graded,answerOf);
      if(typeof anestRenderHome==="function") anestRenderHome();
      if(!fullExam&&typeof anestRenderPoint==="function") anestRenderPoint();
      draw();
      if(!root.closest(".hidden")) header.querySelector("h2")?.focus();
    }
    function tick() {
      if(!view.isConnected) {clearInterval(ticker);return;}
      if(session.finished) {clearInterval(ticker);return;}
      const seconds=Math.max(0,Math.ceil((session.deadline-Date.now())/1000));
      if(!seconds) {finish("time");return;}
      const remaining=`${String(Math.floor(seconds/60)).padStart(2,"0")}:${String(seconds%60).padStart(2,"0")}`;
      const timer=header.querySelector("[data-timed-clock]");
      if(timer&&timer.textContent!==remaining) timer.textContent=remaining;
    }
    function draw() {
      const item=items[session.index], done=!!session.finished, answered=answerOf(item), flagged=!isGradable(item);
      const answeredList=answeredItems();
      if(done) {
        const correct=answeredList.filter(q=>answerOf(q)===q.answer).length;
        const wrong=answeredList.length-correct;
        header.innerHTML='<h2 tabindex="-1">Resultado do simulado</h2><p class="muted">'+(session.finished==="time"?"O tempo acabou. ":"")+
          `${correct} ${correct===1?"acerto":"acertos"} · ${wrong} ${wrong===1?"erro":"erros"} · ${graded.length-answeredList.length} em branco`+
          (items.length!==graded.length?` · ${items.length-graded.length} sem pontuação`:"")+
          '</p>'+scoreMarkup({correct,wrong},"Desempenho neste simulado",graded.length)+
          '<button type="button" class="btn btn-ghost" data-timed-back>'+esc(backLabel)+'</button>';
        header.querySelector("[data-timed-back]").onclick=back;
      } else {
        header.innerHTML='<h2>'+(fullExam?"Modo simulado":"Simulado por pontos")+'</h2><div class="study-session"><p><strong data-timed-clock role="timer" aria-label="Tempo restante"></strong> restantes <span class="muted">· '+
          answeredList.length+'/'+graded.length+' respondidas</span></p><button type="button" class="btn btn-ghost" data-timed-finish>Finalizar e ver gabarito</button></div>';
        header.querySelector("[data-timed-finish]").onclick=()=>finish(Date.now()>=session.deadline?"time":"manual");
      }
      const position=(session.index+1)+'/'+items.length;
      const badge=fullExam?`Questão ${item.number} · ${position}`:`Questão ${position}`;
      view.innerHTML='<article class="question-card"><p class="badge">'+esc(badge)+'</p><p class="muted">'+esc(item.theme||"")+'</p>'+
        (item.adapted?'<p class="muted">Questão adaptada para estudo.</p>':'')+
        (flagged?'<p class="muted">Questão sem pontuação.</p>':'')+
        '<h3 data-question-stem tabindex="-1" style="white-space:pre-wrap">'+esc(item.stem)+'</h3>'+(item.figures||[]).map(figure).join("")+
        '<div class="choice-list">'+item.choices.map((choice,i)=>{
          const chosen=answered===i;
          const cls=flagged?'':done?(i===item.answer?' is-correct':chosen?' is-wrong':''):chosen?' is-selected':'';
          return '<button type="button" class="choice'+cls+'" data-choice="'+i+'" '+(done||flagged?'disabled':'aria-pressed="'+chosen+'"')+
            '><strong>'+letter(i)+'. </strong>'+esc(choice)+figure(item.choiceFigures?.[i])+'</button>';
        }).join("")+'</div>'+
        (done?(flagged?'':'<p class="muted">Sua resposta: '+(answered==null?"Em branco":letter(answered))+'</p>')+feedback(item):'')+
        '<div class="section-cta"><button type="button" data-prev class="btn btn-ghost" '+(session.index===0?'disabled':'')+
        '>Anterior</button><button type="button" data-next class="btn btn-primary" '+(session.index===items.length-1?'disabled':'')+'>Próxima</button></div></article>';
      if(!done&&!flagged) view.querySelectorAll("[data-choice]").forEach(btn=>btn.onclick=()=>{
        if(Date.now()>=session.deadline) {finish("time");return;}
        const index=Number(btn.dataset.choice);
        if(answered===index) delete session.answers[responseId(item)];
        else session.answers[responseId(item)]=index;
        persist(session);
        draw();
        view.querySelector(`[data-choice="${index}"]`)?.focus({preventScroll:true});
      });
      function turn(step) {
        if(!done&&Date.now()>=session.deadline) {finish("time");return;}
        session.index+=step;
        persist(session);
        draw();
        view.querySelector("[data-question-stem]").focus();
      }
      view.querySelector("[data-prev]").onclick=()=>turn(-1);
      view.querySelector("[data-next]").onclick=()=>turn(1);
      if(!done) tick();
    }
    if(!session.finished&&Date.now()>=session.deadline) finish("time");
    else draw();
    if(!session.finished) ticker=setInterval(tick,250);
  }
  function mount(root, bank, filters, {fullExam=false,settings={}}={}) {
    const available = (bank.items || []).filter(item => matches(item, filters));
    if(!settings.trainingAnswers) {
      const saved=loadProgress();
      const answered=available.filter(item=>isGradable(item)&&validAnswer(item,saved[progressKey(item)]));
      if(answered.length) {
        restoreScores(available);
        const open=(progress)=>{
          settings.trainingAnswers=progress;
          settings.trainingPosition=null;
          mount(root,bank,filters,{fullExam,settings});
          root.querySelector("[data-question-stem]")?.focus();
        };
        mountResumeChoice(root,answered.length===available.filter(isGradable).length?
          "Você já respondeu todas as questões pontuáveis. Continue para rever as respostas ou comece do zero.":
          `${answered.length} ${answered.length===1?"questão respondida":"questões respondidas"}. Continue de onde parou ou reinicie só este treino.`,
          ()=>open(Object.fromEntries(answered.map(item=>[progressKey(item),saved[progressKey(item)]]))),
          ()=>{
            const progress=loadProgress();
            for(const item of available) delete progress[progressKey(item)];
            saveProgress(progress);
            open(Object.create(null));
          });
        return;
      }
      settings.trainingAnswers=Object.create(null);
    }
    const years = [...new Set(available.map(q=>q.examYear).filter(Boolean))].sort((a,b)=>b-a);
    const undated = available.some(q=>!q.examYear);
    const showYear = !fullExam && !settings.custom && years.length>0 && (years.length>1 || undated);
    const yearOptions=[...years.map(y=>[String(y),y]),...(undated?[["undated","Sem ano informado"]]:[])];
    let selectedYear=showYear&&yearOptions.some(([value])=>value===settings.year)?settings.year:"all";
    let items, index=0;
    const progress=settings.trainingAnswers;
    const openedReview=new Set();
    const answerOf=q=>progress[progressKey(q)];
    const controls = document.createElement("div");
    controls.className="quiz-tools";
    controls.innerHTML=(showYear?'<label>Ano da prova <select data-year><option value="all">Todos</option>'+yearOptions.map(([value,label])=>'<option value="'+esc(value)+'">'+esc(label)+'</option>').join("")+'</select></label>':'')+
      '<div class="quiz-modes" role="group" aria-label="Modo de estudo" hidden><button type="button" class="chip" data-mode="practice">Praticar</button><button type="button" class="chip" data-mode="review">Revisar sem pontuar</button></div>';
    const score=document.createElement("div");
    const view=document.createElement("div");
    root.replaceChildren(controls,score,view);
    const yearSelect=controls.querySelector("[data-year]");
    const modes=controls.querySelector(".quiz-modes");
    const practice=modes.querySelector('[data-mode="practice"]'), revise=modes.querySelector('[data-mode="review"]');
    if(yearSelect) yearSelect.value=selectedYear;
    function choosePosition() {
      const previous=items.findIndex(q=>progressKey(q)===settings.trainingPosition);
      if(previous>=0) return previous;
      const missing=items.findIndex(q=>isGradable(q)&&answerOf(q)==null);
      return missing<0?0:missing;
    }
    function filter() {
      if(fullExam) {
        items=available;
        controls.hidden=true;
        index=choosePosition();
        draw();
        return;
      }
      const scoped=available.filter(q=>selectedYear==="all"||(q.examYear?String(q.examYear):"undated")===selectedYear);
      const practiceItems=scoped.filter(isGradable), reviewItems=scoped.filter(q=>!isGradable(q));
      const review=reviewItems.length>0&&(!!settings.review||!practiceItems.length);
      modes.hidden=!(practiceItems.length&&reviewItems.length);
      controls.hidden=!showYear&&modes.hidden;
      practice.textContent=`Praticar (${practiceItems.length})`;
      revise.textContent=`Revisar sem pontuar (${reviewItems.length})`;
      practice.setAttribute("aria-pressed",String(!review));
      revise.setAttribute("aria-pressed",String(review));
      items=review?reviewItems:practiceItems;
      index=choosePosition(); draw();
    }
    function draw() {
      const totalGradable=items.filter(isGradable).length;
      const scoreLabel=selectedYear==="all"?"Desempenho neste treino":selectedYear==="undated"?"Desempenho · sem ano informado":`Desempenho em ${selectedYear}`;
      score.innerHTML=totalGradable?scoreMarkup(scoreCounts(items,answerOf),scoreLabel,totalGradable):"";
      if (!items.length) {
        view.innerHTML=available.length?'<div class="empty-state"><h3>Nenhuma questão neste filtro</h3><p class="muted">Selecione outro ponto ou ano para estudar.</p></div>':
          '<div class="empty-state"><h3>Ainda não há questões publicadas nesta sala</h3></div>';
        return;
      }
      const item=items[index], flagged=!isGradable(item), answered=flagged?null:answerOf(item);
      settings.trainingPosition=progressKey(item);
      const revealed=answered!=null || (flagged&&openedReview.has(item.id));
      const badge=fullExam?`Questão ${item.number} · ${index+1}/${items.length}`:
        `${item.year?.toUpperCase()||""} · ${item.label||item.examYear||"Geral"} · ${index+1}/${items.length}`;
      view.innerHTML='<article class="question-card"><p class="badge">'+esc(badge)+'</p><p class="muted">'+esc(item.theme||"")+'</p>'+
        (item.adapted?'<p class="muted">Questão adaptada para estudo.</p>':'')+
        (flagged?'<p><strong>Questão sinalizada para revisão · sem pontuação.</strong></p>'+(item.reviewNote?'<p class="muted">'+esc(item.reviewNote)+'</p>':''):'')+
        '<h3 data-question-stem tabindex="-1" style="white-space:pre-wrap">'+esc(item.stem)+'</h3>'+ (item.figures||[]).map(figure).join("")+
        '<div class="choice-list">'+(item.choices||[]).map((choice,i)=>{
          const correct=!flagged&&revealed&&i===item.answer,wrong=answered===i&&i!==item.answer;
          return '<button class="choice'+(correct?' is-correct':wrong?' is-wrong':'')+'" data-choice="'+i+'" '+(revealed||flagged?'disabled':'')+'><strong>'+letter(i)+'. </strong>'+esc(choice)+figure(item.choiceFigures?.[i])+'</button>';
        }).join("")+'</div>'+
        (revealed?feedback(item):flagged?'<div class="section-cta"><button class="btn btn-ghost" data-explain>Ver comentário</button></div>':'')+
        '<div class="section-cta"><button class="btn btn-ghost" data-prev '+(index===0?'disabled':'')+'>Anterior</button><button class="btn btn-primary" data-next '+(index===items.length-1?'disabled':'')+'>Próxima</button></div></article>';
      view.querySelectorAll("[data-choice]").forEach(btn=>btn.addEventListener("click",()=>{
        if (flagged || answerOf(item)!=null) return;
        const selected=Number(btn.dataset.choice);
        progress[progressKey(item)]=selected;
        saveProgress({...loadProgress(),[progressKey(item)]:selected});
        rememberScores([item],answerOf);
        if(typeof anestRenderHome==="function") anestRenderHome();
        draw();
        view.querySelector("[data-feedback]").focus({preventScroll:true});
      }));
      const explain=view.querySelector("[data-explain]");
      if(explain) explain.onclick=()=>{
        openedReview.add(item.id);
        draw();
        view.querySelector("[data-feedback]").focus({preventScroll:true});
      };
      view.querySelector("[data-prev]").onclick=()=>{if(index>0){index--;draw();}};
      view.querySelector("[data-next]").onclick=()=>{if(index<items.length-1){index++;draw();}};
    }
    if(yearSelect) yearSelect.onchange=e=>{selectedYear=settings.year=e.target.value;filter();};
    practice.onclick=()=>{settings.review=false;filter();};
    revise.onclick=()=>{settings.review=true;filter();};
    filter();
  }
  function attemptState() {
    const current=getAttempt();
    return current?(current.finished||Date.now()>=current.deadline?"result":"pending"):null;
  }
  return {mount,mountStudy,mountModes,startTimed,attemptState,startExamTimed,examAttemptState,mountExamTimed,
    loadProgress,restoreScores,overallScore,scoreMarkup,isGradable};
})();
