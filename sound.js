/* ОСМ v15 · prime-FM / Euler-zeta + непрерывный 8-step Freakmod · additive drone. Один транспорт Web Audio, без зависимостей.
 * Сид в URL: ?seed=8HEX. Все музыкальные события и импульсы эффектов детерминированы.
 * Громкость/положение слушателя не влияют на последовательность генерации. */
(() => {
  'use strict';
  const AUDIO_CONFIG = {
    bpm: 60, duration: 900, master: .92 * 10**(6/20), defaultVolume: .75, fmBudget: .25,
    states: { silence: [150,-Infinity], threshold: [150,-24], hall: [1500,-6], meditation: [20000,0] },
    motionSmoothing: .055, // постоянная времени сглаживания, сек.; длительность перехода задаёт движение камеры
    chamber: { seconds: 3.4, return: .53 }, spring: { seconds: 2.6, return: .34 },
    delay: { beats: .75, feedback: .36, return: .44 },
    pingpong: { beats: .50, feedback: .47, return: .43 },
    root: 55, lookAhead: 1.25, schedulerMs: 65,
    // Prime clock: every croak is a prime on the eighth-note grid.
    // Euler contribution -ln(1-p^(-s)) controls index/accent; no pitch glide.
    fm: { primeStepBeats: .5, primeWindowMax: 8192, zetaS: 1.35,
      lowHz: 22, highHz: 48, index: [7.0,11.8], ratios: [2,3,4,5,6,7],
      selfAM: .38, foldDrive: [2.2,2.8,3.4,4.0], foldMix: .74, maxLife: 2.8 },
    // Наиболее важные параметры композиции. Уменьшение gap = больше событий.
    droneGap: [16,30], droneHold: [39,60],
    fxGap: [9,24], droneLevel: .28, fmLevel: .0266,
    sequencer: {steps:8, stepBeats:.25, level:.023, lowHz:34, highHz:176,
      stepMutationCycles:[5,8], parameterMutationCycles:[21,34], minParameterSeconds:40},
    fmControl:{defaultVolume:.19, referenceVolume:.75, mode:'Sequencer', filter:{mode:'HP',hz:1400,width:2}}
  };
  const C=AUDIO_CONFIG, TAU=2*Math.PI, beat=60/C.bpm, step=beat/4;
  const db=x=>Number.isFinite(x)?10**(x/20):0;
  const clamp=(x,a,b)=>Math.min(b,Math.max(a,x)), mix=(a,b,t)=>a+(b-a)*t;
  const random32=()=>crypto.getRandomValues(new Uint32Array(1))[0];
  const requested=new URLSearchParams(location.search).get('seed')||new URL(document.baseURI).searchParams.get('seed');
  let seedInt=requested&&/^[0-9a-f]{1,8}$/i.test(requested)?parseInt(requested,16)>>>0:random32();
  let seed=seedInt.toString(16).toUpperCase().padStart(8,'0');
  // Mulberry32: не зависит от порядка рендеринга сцены и количества посещений зала.
  function prng(s){return ()=>{s=(s+0x6D2B79F5)|0;let t=Math.imul(s^(s>>>15),1|s);t=t+Math.imul(t^(t>>>7),61|t)^t;return ((t^(t>>>14))>>>0)/4294967296}}
  const hash=(a,b)=>Math.imul((a^b)>>>0,0x9e3779b1)>>>0;
  const quant=x=>Math.ceil(x/step-1e-8)*step;
  const wave=t=>Math.sin(Math.PI*clamp(t/C.duration,0,1))**.8;
  // Две волны плотности — макроформа дрона и эффектов остаётся прежней.
  function density(t){return clamp(wave(t)*(.30+.70*Math.sin(Math.PI*t/365)**2),0,1)}
  const primeStep=beat*C.fm.primeStepBeats;
  // Решето достаточно выполнить один раз; номер окна меняется с seed и циклом.
  const sieveEnd=C.fm.primeWindowMax+Math.ceil(C.duration/primeStep)+2;
  const composite=new Uint8Array(sieveEnd+1),primes=[];
  for(let n=2;n<=sieveEnd;n++)if(!composite[n]){
    primes.push(n);if(n*n<=sieveEnd)for(let k=n*n;k<=sieveEnd;k+=n)composite[k]=1;
  }
  function primeFrequency(p){
    let f=p;while(f<C.fm.lowHz)f*=2;while(f>=C.fm.highHz)f/=2;return f;
  }
  // Logarithm of one exact Euler-product factor of zeta(s), s>1.
  const eulerContribution=p=>-Math.log1p(-Math.pow(p,-C.fm.zetaS));
  function primeNotes(s,cycle){
    const r=prng(hash(s,0xF31A51)),range=(a,b)=>mix(a,b,r());
    // First cycle starts with 2; subsequent cycles use another interval of integers.
    // Prime gaps remain exact; no second foreground family can remove prime events.
    const base=cycle===0?0:2*Math.floor(r()*C.fm.primeWindowMax/2);
    const notes=[],weights=[3.5,5,2.5],baseWeights=weights.slice();
    for(let i=0;i<primes.length-1;i++){
      const p=primes[i],t=(p-base)*primeStep;
      if(t<0)continue;if(t>=C.duration-.15)break;
      let cap=Math.min(C.fm.maxLife,(primes[i+1]-p)*primeStep*.92,C.duration-t-.03);
      if(cap<.09)continue;
      // Взвешенный мешок управляет артикуляцией, а не моментом запуска.
      let x=r()*weights.reduce((a,b)=>a+b,0),k=0;while(k<2&&(x-=weights[k])>0)k++;
      for(let j=0;j<3;j++)weights[j]=mix(weights[j],baseWeights[j],.23);
      weights[k]*=.50;
      const zeta=eulerContribution(p),accent=clamp(Math.pow(zeta,.12),0,1);
      const raw=[.33,.77,1.42][k]*range(.8,1.18)*mix(.84,1.15,density(t));
      notes.push({type:'fmNote',t,prime:p,frequency:primeFrequency(p),zeta,accent,
        energy:mix(.73,1.0,accent),ratio:C.fm.ratios[p%C.fm.ratios.length],
        foldKind:Math.floor(r()*C.fm.foldDrive.length),seed:hash(s,p),cap,raw});
    }
    // Actual note-envelope occupancy, excluding silence and FX tails, calibrated to 25%.
    // The next prime and cycle boundaries are hard limits: no overlapping croaks.
    const target=C.duration*C.fmBudget;
    const occupied=scale=>notes.reduce((sum,n)=>sum+Math.min(n.cap,n.raw*scale),0);
    let lo=0,hi=1;
    while(occupied(hi)<target&&hi<1024)hi*=2;
    for(let i=0;i<32;i++){const m=(lo+hi)/2;if(occupied(m)<target)lo=m;else hi=m}
    for(const n of notes){n.life=Math.min(n.cap,n.raw*hi);delete n.cap;delete n.raw}
    return notes;
  }
  function planFor(s,cycle=0){
    const r=prng(s),range=(a,b)=>mix(a,b,r()),choose=a=>a[Math.floor(r()*a.length)],out=[];
    const add=(type,t,extra={})=>out.push({type,t:quant(t),seed:Math.floor(r()*4294967296)>>>0,...extra});
    const ratios=[1,1,3/2,4/3,7/4,9/8,11/8,2,5/4];
    let lastRatio=1;
    for(let t=0,i=0;t<C.duration;i++){
      const ratio=i===0?1:(r()<.48?lastRatio:choose(ratios));lastRatio=ratio;
      const life=range(...C.droneHold);
      add('drone',t,{ratio,life,voice:cycle===0?i:i+1});
      t=quant(t+range(...C.droneGap)*mix(1.20,.76,density(t)));
    }
    out.push(...primeNotes(s,cycle));
    for(let t=0;t<C.duration-24;t=quant(t+range(...C.fxGap)))add('fx',t,{sharp:r()<.22,energy:density(t)});
    return out.sort((a,b)=>a.t-b.t||(['fx','drone','fmNote'].indexOf(a.type)-['fx','drone','fmNote'].indexOf(b.type)));
  }
  const cycleSeed=i=>i===0?seedInt:hash(seedInt,Math.imul(i,0x85ebca6b));
  let plan=planFor(seedInt,0);
  const timeline=events=>events;
  const seqStep=beat*C.sequencer.stepBeats,seqCycleTicks=C.sequencer.steps,phi=(1+Math.sqrt(5))/2;
  const goldenInterval=(n,low,high)=>Math.floor((n+1)*phi)-Math.floor(n*phi)===1?low:high;
  // Два независимых PRNG: мутации шагов не сдвигают последовательность тембров.
  // Каждый интервал кратен целому восьмишаговому циклу; тембр не меняется чаще 40 с.
  function sequenceModel(s,evolution=false){
    const S=C.sequencer,notes=prng(hash(s,0x53455131)),tone=prng(hash(s,0x53455132));
    const pickHz=()=>{const base=[36.71,41.2,44.5,49,55,61.875,66,73.33,82.5,91.67,110,123.75,146.67,165];
      if(evolution){const f=24*Math.pow(420/24,notes());return Number(f.toFixed(3));}
      return Number(clamp(base[Math.floor(notes()*base.length)]*(.98+.04*notes()),S.lowHz,S.highHz).toFixed(3));};
    let steps=Array.from({length:S.steps},pickHz),stepN=0,paramN=0,revision=0;
    const range=(a,b)=>mix(a,b,tone()),choose=a=>a[Math.floor(tone()*a.length)];
    function timbre(){
      const attack=range(.012,.032),decay=range(.025,.052),release=range(.028,.049);
      // Gate = attack + decay + sustain; абсолютная пауза >= 14 мс на каждом шаге.
      const gate=Math.max(attack+decay+.014,Math.min(seqStep-release-.014,seqStep*range(.59,.77)));
      const sustain=range(.48,.80);
      return {index:evolution?range(2,18):range(4.6,12.5),harmonicity:choose(evolution?[.5,.75,1,1.5,2,2.5,3,4,5,6,7,8]:[1.5,2,2.5,3,4,5,6]),selfAM:evolution?range(.10,.85):range(.22,.60),oscVolume:range(.54,.76),
        foldDrive:choose(C.fm.foldDrive),foldMix:range(.56,.84),filterHz:evolution?range(800,5500):range(620,1850),filterQ:range(.85,2.5),
        attack,decay,sustain,release,gate,life:gate+release,
        sends:[range(.13,.40),range(.035,.20),range(.06,.30),range(.08,.34)]};
    }
    const ticks=(n,values,minSeconds=0)=>seqCycleTicks*Math.max(goldenInterval(n,...values),Math.ceil(minSeconds/(seqCycleTicks*seqStep)));
    let params=timbre(),nextStep=ticks(stepN++,S.stepMutationCycles),nextParam=ticks(paramN++,S.parameterMutationCycles,S.minParameterSeconds),lastTick=-1;
    function at(tick){
      if(!Number.isSafeInteger(tick)||tick<lastTick)throw Error('Sequence clock must be monotonic');lastTick=tick;
      while(nextStep<=tick){const i=Math.floor(notes()*S.steps),old=steps[i];let f=pickHz();while(f===old)f=pickHz();steps=steps.slice();steps[i]=f;nextStep+=ticks(stepN++,S.stepMutationCycles);}
      while(nextParam<=tick){
        let next=timbre();
        // Не принимать почти одинаковое состояние: хотя бы два заметных изменения.
        const contrast=p=>Number(p.harmonicity!==params.harmonicity)+Number(Math.abs(p.index-params.index)>1.5)+Number(p.foldDrive!==params.foldDrive)+Number(Math.abs(p.filterHz-params.filterHz)>250)+Number(Math.abs(p.selfAM-params.selfAM)>.12);
        for(let i=0;i<12&&contrast(next)<2;i++)next=timbre();
        params=next;revision++;nextParam+=ticks(paramN++,S.parameterMutationCycles,S.minParameterSeconds);
      }
      const stepIndex=tick%S.steps;
      return {type:'seqNote',tick,stepIndex,frequency:steps[stepIndex],steps,revision,parameters:params,nextParamTick:nextParam,nextStepTick:nextStep,life:params.life};
    }
    return {at};
  }
  const FM_MODES=['Prime','Sequencer','Evolution'];
  const evolutionDuration=40*60;
  function evolutionModel(s){
    const model=sequenceModel(s,true),r=prng(hash(s,0x45564f4c));
    const weights=Array.from({length:7},(_,i)=>goldenInterval(i,1,phi));
    const total=weights.reduce((a,b)=>a+b,0),boundaries=[];let sum=0;
    for(const w of weights){sum+=w;boundaries.push(Math.round(evolutionDuration*sum/total/(seqCycleTicks*seqStep))*seqCycleTicks);}
    let groups=Array(8).fill(1),stage=0;
    return {at(tick){
      const base=model.at(tick);
      while(stage<boundaries.length&&tick>=boundaries[stage]){
        const i=Math.floor(r()*(groups.length-1));groups=groups.slice();groups.splice(i,2,groups[i]+groups[i+1]);stage++;
      }
      let start=0,size=groups[0];for(const n of groups){size=n;if(base.stepIndex<start+n)break;start+=n;}
      const extra=(size-1)*seqStep,parameters={...base.parameters,gate:base.parameters.gate+extra,life:base.parameters.life+extra};
      return {...base,type:'evolutionNote',frequency:base.steps[start],parameters,life:parameters.life,trigger:base.stepIndex===start,groups:groups.slice(),stage,groupStart:start,groupLength:size,nextMergeTick:boundaries[stage]??null};
    }};
  }
  let seqModel=sequenceModel(seedInt),seqTick=0,seqHistory=[],primeHistory=[],evoModel=null,evoEpoch=0,evoHistory=[],lastScheduledMode=null;
  let fmMode=C.fmControl.mode,pendingMode=null,pendingAt=Infinity,queuedMode=null,fmVolume=C.fmControl.defaultVolume,fmFilter={...C.fmControl.filter};
  const modeAt=t=>pendingMode&&t>=pendingAt-1e-7?pendingMode:fmMode;
  function filterEdges(value,sr=48000){
    const max=Math.min(20000,sr*.475),hz=clamp(value.hz,20,max),ratio=2**(value.width/2);
    return {hz,lo:clamp(hz/ratio,20,max),hi:clamp(hz*ratio,20,max)};
  }
  function applyFMFilter(g,value,t,immediate=false){
    const f=g.fm,edges=filterEdges(value,g.sampleRate);
    const set=(p,v)=>immediate?p.setValueAtTime(v,t):p.setTargetAtTime(v,t,.035);
    const highOn=value.mode==='HP'||value.mode==='BP',lowOn=value.mode==='LP'||value.mode==='BP';
    for(const n of f.high)set(n.frequency,value.mode==='BP'?edges.lo:edges.hz);
    for(const n of f.low)set(n.frequency,value.mode==='BP'?edges.hi:edges.hz);
    set(f.highDry.gain,highOn?0:1);set(f.highWet.gain,highOn?1:0);
    set(f.lowDry.gain,lowOn?0:1);set(f.lowWet.gain,lowOn?1:0);
  }
  function setFMVolume(value){if(!Number.isFinite(value))return;fmVolume=clamp(value,0,1);if(graph)graph.fm.volume.gain.setTargetAtTime(fmVolume/C.fmControl.referenceVolume,clock(),.035);}
  function setFMFilter(value){
    if(!value||typeof value!=='object')return;
    fmFilter={mode:['OFF','LP','BP','HP'].includes(value.mode)?value.mode:fmFilter.mode,hz:Number.isFinite(value.hz)?clamp(value.hz,20,20000):fmFilter.hz,width:Number.isFinite(value.width)?clamp(value.width,.25,8):fmFilter.width};
    if(graph)applyFMFilter(graph,fmFilter,clock());
  }

  const gain=(ctx,value=1)=>{const n=ctx.createGain();n.gain.value=value;return n};
  const filt=(ctx,type,hz,q=.707)=>{const n=ctx.createBiquadFilter();n.type=type;n.frequency.value=hz;n.Q.value=q;return n};
  function ramp(param,value,t,seconds=.1,exponential=false){
    // cancelAndHoldAtTime в Chrome/Safari; запасной путь для других браузеров.
    if(param.cancelAndHoldAtTime)param.cancelAndHoldAtTime(t);
    else{const v=param.value;param.cancelScheduledValues(t);param.setValueAtTime(v,t)}
    if(exponential)param.exponentialRampToValueAtTime(Math.max(.001,value),t+Math.max(.008,seconds));
    else param.linearRampToValueAtTime(value,t+Math.max(.008,seconds));
  }
  function osc(ctx,f,t,end){const o=ctx.createOscillator();o.type='sine';o.frequency.value=f;o.start(t);o.stop(end);return o}
  function envelope(p,t,attack,hold,release,peak){
    p.setValueAtTime(0,t);p.linearRampToValueAtTime(peak,t+attack);
    p.setValueAtTime(peak,t+attack+hold);p.linearRampToValueAtTime(0,t+attack+hold+release);
  }
  // Синтетические импульсные характеристики: chamber — рассеянные отражения,
  // spring — дисперсионные затухающие chirp/«boing». Ни одного аудиофайла.
  function impulse(ctx,kind){
    const seconds=C[kind].seconds,sr=ctx.sampleRate,len=Math.ceil(seconds*sr),buf=ctx.createBuffer(2,len,sr);
    for(let ch=0;ch<2;ch++){
      const r=prng(hash(seedInt,kind==='chamber'?0x1001+ch:0x2001+ch)),a=buf.getChannelData(ch);let smooth=0;
      for(let i=0;i<len;i++){
        const t=i/sr,n=r()*2-1;smooth=.80*smooth+.20*n;
        if(kind==='chamber')a[i]=(n*.45+smooth*.55)*Math.exp(-t*2.65)*(1-Math.exp(-t*56))*.55;
        else{
          const echo=t%(.071+ch*.003),tail=Math.exp(-t*2.9),disp=Math.sin(TAU*(1840*echo-7500*echo*echo)+ch*.8);
          a[i]=tail*(disp*Math.exp(-echo*38)*.40+smooth*.24+n*.035);
        }
      }
      if(kind==='chamber')for(const [ms,amp] of [[13,.46],[23,.38],[37,.32],[52,.23],[79,.17],[111,.09]]){
        const ix=Math.round((ms+ch*2.7)*sr/1000);if(ix<len)a[ix]+=amp*(r()<.5?-1:1);
      }
    }
    return buf;
  }
  function makeGraph(ctx,output=ctx.destination,initialMode=fmMode){
    const mixBus=gain(ctx),fxIns=[],wet=[],feedbackNodes=[];
    for(const name of ['chamber','spring']){
      const input=gain(ctx),conv=ctx.createConvolver(),ret=gain(ctx,C[name].return);
      conv.buffer=impulse(ctx,name);conv.normalize=true;
      input.connect(conv).connect(ret).connect(mixBus);fxIns.push(input);wet.push(ret);
    }
    // Обычный стереоделей, затем настоящий cross-feedback ping-pong.
    {
      const input=gain(ctx),d=ctx.createDelay(4),fb=gain(ctx,C.delay.feedback),lp=filt(ctx,'lowpass',2900),ret=gain(ctx,C.delay.return);
      feedbackNodes.push(fb);d.delayTime.value=beat*C.delay.beats;input.connect(d);d.connect(lp).connect(fb).connect(d);d.connect(ret).connect(mixBus);
      fxIns.push(input);wet.push(ret);
    }
    {
      const input=gain(ctx),mono=gain(ctx,.5),l=ctx.createDelay(4),r=ctx.createDelay(4),merge=ctx.createChannelMerger(2),
        lf=filt(ctx,'lowpass',3600),rf=filt(ctx,'lowpass',3600),lg=gain(ctx,C.pingpong.feedback),rg=gain(ctx,C.pingpong.feedback),ret=gain(ctx,C.pingpong.return);
      feedbackNodes.push(lg,rg);mono.channelCount=1;mono.channelCountMode='explicit';l.delayTime.value=beat*C.pingpong.beats;r.delayTime.value=beat*C.pingpong.beats;
      input.connect(mono).connect(l);l.connect(lf).connect(lg).connect(r);r.connect(rf).connect(rg).connect(l);
      l.connect(merge,0,0);r.connect(merge,0,1);merge.connect(ret).connect(mixBus);fxIns.push(input);wet.push(ret);
    }
    const driveCurve=amount=>{const c=new Float32Array(2049);for(let i=0;i<c.length;i++){const x=i/1024-1;c[i]=Math.tanh(x*amount)}return c};
    // Только обработанный дрон просачивается в первую комнату. Отдельный моно LP,
    // без FM и без изменения существующего микса, посылов или транспорта.
    const leakLP=filt(ctx,'lowpass',105,.707),leakLP2=filt(ctx,'lowpass',125,.707),leak=gain(ctx,0);
    leakLP.channelCount=1;leakLP.channelCountMode='explicit';
    leakLP.connect(leakLP2).connect(leak);
    let fmControls;
    const families=['drone','fm'].map((_,i)=>{
      const input=gain(ctx),dry=gain(ctx,[1.04,.84][i]);let source=input;
      if(i===0){
        const pre=gain(ctx,2.2),sat=ctx.createWaveShaper(),hp0=filt(ctx,'highpass',36),lp0=filt(ctx,'lowpass',2600),c0=ctx.createDynamicsCompressor();
        sat.curve=driveCurve(1.8);sat.oversample='4x';
        c0.threshold.value=-24;c0.knee.value=8;c0.ratio.value=2.6;c0.attack.value=.010;c0.release.value=.28;
        input.connect(pre).connect(sat).connect(hp0).connect(lp0).connect(c0);source=c0;
      }else{
        const c=ctx.createDynamicsCompressor(),l=ctx.createDynamicsCompressor();
        c.threshold.value=-30;c.knee.value=10;c.ratio.value=4.5;c.attack.value=.004;c.release.value=.18;
        l.threshold.value=-17;l.knee.value=0;l.ratio.value=24;l.attack.value=.001;l.release.value=.12;
        input.connect(c).connect(l);source=l;
      }
      if(i===1){
        // Один FM bus, общий компрессор и limiter, общий фильтр и все четыре sends.
        const volume=gain(ctx,fmVolume/C.fmControl.referenceVolume);
        // Две каскадные пары Butterworth (24 dB/oct). OFF — настоящий bypass.
        // BP: независимо сглаживаемые верхняя и нижняя границы полосы.
        const high=[filt(ctx,'highpass',1400,.5411961),filt(ctx,'highpass',1400,1.306563)],low=[filt(ctx,'lowpass',1400,.5411961),filt(ctx,'lowpass',1400,1.306563)];
        const highDry=gain(ctx,1),highWet=gain(ctx,0),mid=gain(ctx),lowDry=gain(ctx,1),lowWet=gain(ctx,0),sum=gain(ctx);
        source.connect(volume);volume.connect(highDry).connect(mid);volume.connect(high[0]).connect(high[1]).connect(highWet).connect(mid);
        mid.connect(lowDry).connect(sum);mid.connect(low[0]).connect(low[1]).connect(lowWet).connect(sum);source=sum;
        fmControls={volume,high,low,highDry,highWet,lowDry,lowWet};
      }
      source.connect(dry).connect(mixBus);
      if(i===0)source.connect(leakLP);
      const sends=[.20,.07,.08,.10].map((v,j)=>{const n=gain(ctx,v);source.connect(n).connect(fxIns[j]);return n});
      return {input,dry,sends};
    });
    const fm=fmControls;
    fm.primeGate=gain(ctx,initialMode==='Prime'?1:0);fm.seqGate=gain(ctx,initialMode==='Sequencer'?1:0);
    fm.evoGate=gain(ctx,initialMode==='Evolution'?1:0);fm.primeGate.connect(families[1].input);fm.seqGate.connect(families[1].input);fm.evoGate.connect(families[1].input);
    const hp=filt(ctx,'highpass',28),comp=ctx.createDynamicsCompressor(),form=gain(ctx,0),perception=filt(ctx,'lowpass',150),level=gain(ctx,0),makeup=gain(ctx,C.master/C.defaultVolume),master=gain(ctx,volume),limiter=ctx.createDynamicsCompressor();
    comp.threshold.value=-20;comp.knee.value=12;comp.ratio.value=2.2;comp.attack.value=.012;comp.release.value=.20;
    limiter.threshold.value=-2.5;limiter.knee.value=0;limiter.ratio.value=28;limiter.attack.value=.001;limiter.release.value=.12;
    const analyzer=ctx.createAnalyser();analyzer.fftSize=1024;
    const coneFilter=filt(ctx,'lowpass',180);form.connect(coneFilter).connect(analyzer);
    // Дополнительный мягкий потолок для редких пиков после компрессора.
    const ceiling=ctx.createWaveShaper(),curve=new Float32Array(2049);
    for(let i=0;i<curve.length;i++){const x=i/1024-1,a=Math.abs(x);curve[i]=Math.sign(x)*(a<=.82?a:.82+.15*Math.tanh((a-.82)/.15))}ceiling.curve=curve;
    const outputGate=gain(ctx,1);
    // Фиксированный makeup до защиты; пользовательский мастер после неё.
    // Запас 75→100% теперь не поглощается лимитером; обе семьи и FX масштабируются вместе.
    const leakFade=gain(ctx,0);leak.connect(leakFade).connect(makeup);
    mixBus.connect(hp).connect(comp).connect(form).connect(perception).connect(level).connect(makeup).connect(limiter).connect(ceiling).connect(master).connect(outputGate).connect(output);
    const graph={families,fm,leak,leakFade,sampleRate:ctx.sampleRate,form,perception,level,master,analyzer,wet,outputGate,
      fmSendMode:null,lastSeqRevision:-1,primeSends:[.20,.07,.08,.10],
      dispose(){outputGate.disconnect();for(const n of feedbackNodes)n.disconnect();for(const f of families)f.input.disconnect();fm.primeGate.disconnect();fm.seqGate.disconnect();fm.evoGate.disconnect();leak.disconnect();leakFade.disconnect();}};
    applyFMFilter(graph,fmFilter,ctx.currentTime,true);return graph;
  }
  function panner(ctx,where){const p=ctx.createStereoPanner();p.pan.value=where;return p}
  function releaseNodes(nodes,last,t){last.onended=()=>nodes.forEach(n=>{try{n.disconnect()}catch{}})}
  function drone(ctx,bus,event,t,until){
    const r=prng(event.seed),range=(a,b)=>mix(a,b,r()),life=Math.min(event.life,until-t-.02);
    if(life<2)return;
    const end=t+life,amp=gain(ctx,0),pan=panner(ctx,range(-.48,.48));amp.connect(pan).connect(bus);
    const attack= Math.min(life*.28,event.voice===0?3.1:range(7,13)),release=Math.min(life*.45,range(12,22));
    envelope(amp.gain,t,attack,Math.max(0,life-attack-release),release,C.droneLevel*range(.92,1.18));
    const nodes=[amp,pan],base=C.root*event.ratio,partials=[1,2,3,4,5,7,9];let last;
    for(let i=0;i<partials.length;i++){
      const f=base*partials[i],a=gain(ctx,[.42,.26,.17,.11,.066,.036,.020][i]*range(.78,1.22));a.connect(amp);
      const o=osc(ctx,f,t,end),other=osc(ctx,f+range(.055,.45)*(i%2?-1:1),t,end),a2=gain(ctx,.38);o.connect(a);other.connect(a2).connect(a);
      const lfo=osc(ctx,range(.024,.14),t,end),depth=gain(ctx,range(.12,1.1));lfo.connect(depth);depth.connect(o.frequency);depth.connect(other.frequency);
      nodes.push(o,other,a,a2,lfo,depth);last=other;
    }
    const panLfo=osc(ctx,range(.014,.039),t,end),panDepth=gain(ctx,.18);panLfo.connect(panDepth).connect(pan.pan);nodes.push(panLfo,panDepth);
    releaseNodes(nodes,last,end);
  }
  // Folded prime-FM: fixed carrier/modulator frequencies, integer harmonicity,
  // self-AM from Freakmod and a triangle wavefolder (not clipping).
  const foldCurves=C.fm.foldDrive.map(drive=>{
    const c=new Float32Array(2049);
    for(let i=0;i<c.length;i++)c[i]=(2/Math.PI)*Math.asin(Math.sin((i/1024-1)*Math.PI*.5*drive));
    return c;
  });
  function primeParameters(event,life,sr){
    const r=prng(event.seed),range=(a,b)=>mix(a,b,r()),f=event.frequency,fm=f*event.ratio;
    const index=Math.min(mix(C.fm.index[0],C.fm.index[1],event.accent)*range(.88,1.12),sr*.37/fm);
    const filterHz=range(980,1520),vowelHz=clamp(f*event.ratio*range(.82,1.36),90,460),vowelQ=range(1.9,3.2);
    const attack=Math.min(.045,life*.22),release=Math.min(.16,life*.30),decay=Math.min(.12,life*.23);
    return {frequency:f,index,harmonicity:event.ratio,selfAM:C.fm.selfAM,oscVolume:.64,foldDrive:C.fm.foldDrive[event.foldKind],foldMix:C.fm.foldMix,
      filterHz,filterQ:.9,vowelHz,vowelQ,attack,decay,sustain:.68,release,gate:life-release,life,prime:event.prime,zeta:event.zeta};
  }
  function harmonicFM(ctx,bus,t,life,event,peak,panValue){
    if(life<.06)return;
    const end=t+life,f=event.frequency,fm=f*event.ratio,p=primeParameters(event,life,ctx.sampleRate),index=p.index;
    const carrier=osc(ctx,f,t,end),mod=osc(ctx,fm,t,end),amount=gain(ctx,0);
    const selfAM=gain(ctx,C.fm.selfAM),shape=gain(ctx,.64),amp=gain(ctx,0),pan=panner(ctx,panValue);
    mod.connect(amount).connect(carrier.frequency);carrier.connect(shape);carrier.connect(selfAM).connect(shape.gain);
    const fold=ctx.createWaveShaper(),pre=gain(ctx,1.08),folded=gain(ctx,C.fm.foldMix),direct=gain(ctx,1-C.fm.foldMix);
    fold.curve=foldCurves[event.foldKind];fold.oversample='4x';
    const lp=filt(ctx,'lowpass',p.filterHz,p.filterQ),vowel=filt(ctx,'bandpass',p.vowelHz,p.vowelQ);
    const color=gain(ctx,.30),body=gain(ctx,.28);
    shape.connect(pre).connect(fold).connect(folded).connect(lp);shape.connect(direct).connect(lp);
    fold.connect(vowel).connect(color).connect(lp);
    // Quiet fixed-frequency sine retains the prime's fundamental after folding.
    const fundamental=osc(ctx,f,t,end);fundamental.connect(body).connect(lp);
    lp.connect(amp).connect(pan).connect(bus);
    // Only modulation depth and amplitude change; carrier/ratio never glide.
    const {attack,release,decay}=p;
    amount.gain.setValueAtTime(fm*index*.63,t);amount.gain.linearRampToValueAtTime(fm*index,t+attack);
    amount.gain.exponentialRampToValueAtTime(fm*index*.56,t+attack+decay);
    amount.gain.setValueAtTime(fm*index*.56,Math.max(t+attack+decay,end-release));
    amount.gain.linearRampToValueAtTime(fm*index*.35,end);
    amp.gain.setValueAtTime(0,t);amp.gain.linearRampToValueAtTime(peak,t+attack);
    amp.gain.linearRampToValueAtTime(peak*.68,t+attack+decay);
    amp.gain.setValueAtTime(peak*.68,Math.max(t+attack+decay,end-release));amp.gain.linearRampToValueAtTime(0,end);
    releaseNodes([carrier,mod,amount,selfAM,shape,amp,pan,lp,vowel,color,body,fundamental,pre,fold,folded,direct],carrier,end);
  }
  // Freakmod: FM с индексом, harmonicity, собственной AM-ветвью, folded + ADSR.
  // Каждый шаг — независимая короткая огибающая. Следующая частота/тембр
  // задаются до включения звука, никаких скольжений или обрыва хвостов FX.
  function sequencerVoice(ctx,bus,e,t){
    const p=e.parameters,f=e.frequency,mf=f*p.harmonicity,end=t+p.life;
    const carrier=osc(ctx,f,t,end),mod=osc(ctx,mf,t,end),amount=gain(ctx,Math.min(mf*p.index,ctx.sampleRate*.37));
    const am=gain(ctx,p.selfAM),shape=gain(ctx,p.oscVolume),pre=gain(ctx,1.08),fold=ctx.createWaveShaper();
    fold.curve=foldCurves[C.fm.foldDrive.indexOf(p.foldDrive)];fold.oversample='2x';
    const folded=gain(ctx,p.foldMix),direct=gain(ctx,1-p.foldMix),lp=filt(ctx,'lowpass',Math.min(p.filterHz,ctx.sampleRate*.45),p.filterQ);
    const amp=gain(ctx,0),pan=panner(ctx,0);
    mod.connect(amount).connect(carrier.frequency);carrier.connect(shape);carrier.connect(am).connect(shape.gain);
    shape.connect(pre).connect(fold).connect(folded).connect(lp);shape.connect(direct).connect(lp);lp.connect(amp).connect(pan).connect(bus);
    const peak=C.sequencer.level;
    amp.gain.setValueAtTime(0,t);amp.gain.linearRampToValueAtTime(peak,t+p.attack);
    amp.gain.linearRampToValueAtTime(peak*p.sustain,t+p.attack+p.decay);
    amp.gain.setValueAtTime(peak*p.sustain,t+p.gate);amp.gain.linearRampToValueAtTime(0,end);
    releaseNodes([carrier,mod,amount,am,shape,pre,fold,folded,direct,lp,amp,pan],carrier,end);
  }
  function exactSends(graph,values,t){
    graph.families[1].sends.forEach((n,j)=>{const p=n.gain;
      if(p.cancelAndHoldAtTime)p.cancelAndHoldAtTime(t);else p.cancelScheduledValues(t);
      p.setValueAtTime(values[j],t);
    });
  }
  function sends(graph,event,t,mode){
    const r=prng(event.seed),duration=event.sharp?.045:mix(4,9,r());
    for(let i=0;i<2;i++){
      const preferred=Math.floor(r()*4),level=mix(.70,1.08,event.energy),values=[];
      for(let j=0;j<4;j++){
        const value=(j===preferred?mix(.23,.65,r()):mix(.02,.17,r()))*level*(i===0?.70:.72);values.push(value);
        if(i===0||mode==='Prime')ramp(graph.families[i].sends[j].gain,value,t,duration);
      }
      if(i===1){graph.primeSends=values;if(mode==='Prime')graph.fmSendMode='Prime';}
    }
  }
  function schedule(ctx,graph,e,t,end,mode){
    if(e.type==='fx')sends(graph,e,t,mode);
    else if(e.type==='drone')drone(ctx,graph.families[0].input,e,t,end);
    else if(e.type==='fmNote'&&mode==='Prime'){
      if(graph.fmSendMode!=='Prime'){exactSends(graph,graph.primeSends,t);graph.fmSendMode='Prime';}
      const r=prng(e.seed),life=Math.min(e.life,end-t-.03),peak=C.fmLevel*e.energy*mix(.72,.92,r()),pan=mix(-.55,.55,r());
      harmonicFM(ctx,graph.fm.primeGate,t,life,e,peak,pan);
      return {...primeParameters(e,life,ctx.sampleRate),sends:graph.primeSends.slice(),peak,pan};
    }else if((e.type==='seqNote'&&mode==='Sequencer')||(e.type==='evolutionNote'&&mode==='Evolution'&&e.trigger)){
      if(graph.fmSendMode!==mode||graph.lastSeqRevision!==e.revision){exactSends(graph,e.parameters.sends,t);graph.fmSendMode=mode;graph.lastSeqRevision=e.revision;}
      sequencerVoice(ctx,mode==='Evolution'?graph.fm.evoGate:graph.fm.seqGate,e,t);
    }
  }
  let ctx=null,graph=null,origin=0,cursor=0,cycle=0,cyclePlan=timeline(plan),timer=null,started=false,state='silence',slider=null,api=null,volume=C.defaultVolume;
  let leakTarget=0, target=[150,0],motion=null,analysisBuffer=null,coneEnvelope=0,ledEnvelope=0,ledBaseline=0,ledPulse=0,lastLedTime=null,lastLedTrigger=-Infinity;
  const clock=()=>ctx?.currentTime??0;
  function commitMode(now){
    if(pendingMode&&now>=pendingAt){
      fmMode=pendingMode;pendingMode=null;pendingAt=Infinity;
      const queued=queuedMode;queuedMode=null;if(queued&&queued!==fmMode)setFMMode(queued);
    }
  }
  function setFMMode(mode){
    if(!FM_MODES.includes(mode))return;
    const now=clock();commitMode(now);
    if(!started||!graph){fmMode=mode;pendingMode=null;pendingAt=Infinity;queuedMode=null;
      if(graph){graph.fm.primeGate.gain.setTargetAtTime(mode==='Prime'?1:0,now,.012);graph.fm.seqGate.gain.setTargetAtTime(mode==='Sequencer'?1:0,now,.012);graph.fm.evoGate.gain.setTargetAtTime(mode==='Evolution'?1:0,now,.012);}return;}
    if(mode===(pendingMode||fmMode)){queuedMode=null;return;}
    const gates=[[graph.fm.primeGate.gain,'Prime'],[graph.fm.seqGate.gain,'Sequencer'],[graph.fm.evoGate.gain,'Evolution']];
    if(pendingMode){
      // Если scheduler уже увидел границу, не отменяем подготовленные ноты.
      if(now+C.lookAhead>=pendingAt-.06){queuedMode=mode;return;}
      for(const [param,name] of gates){param.cancelScheduledValues(pendingAt-.055);param.setValueAtTime(name===fmMode?1:0,pendingAt-.055);}
      pendingMode=null;pendingAt=Infinity;queuedMode=null;
    }
    if(mode===fmMode)return;
    // Граница за lookahead; сначала закрыть старый dry-вход FM, затем открыть новый.
    // Пауза между ними не затрагивает общие ревербы, delay, дрон или transport origin.
    pendingAt=origin+Math.ceil((now+C.lookAhead+.075-origin)/(seqStep*seqCycleTicks))*seqStep*seqCycleTicks;pendingMode=mode;
    for(const [param,name] of gates){
      param.setValueAtTime(name===fmMode?1:0,pendingAt-.055);
      param.linearRampToValueAtTime(0,pendingAt-.018);
      param.setValueAtTime(0,pendingAt);
      if(name===mode)param.linearRampToValueAtTime(1,pendingAt+.020);
    }
  }
  function remember(history,item){history.push(item);if(history.length>32)history.shift();}
  function currentEntry(history,now){for(let i=history.length-1;i>=0;i--)if(history[i].at<=now+1e-5)return history[i];return null;}
  function fmSnapshot(){
    const now=clock();commitMode(now);
    const seq=fmMode==='Evolution'?(currentEntry(evoHistory,now)?.event||evolutionModel(seedInt).at(0)):(currentEntry(seqHistory,now)?.event||sequenceModel(seedInt).at(0)),prime=currentEntry(primeHistory,now);
    const pos=started?Math.max(0,now-origin):0;
    const nextPrime=plan.find(e=>e.type==='fmNote');
    const primeParams=prime?.parameters||(nextPrime?primeParameters(nextPrime,nextPrime.life,ctx?.sampleRate||48000):null);
    const p=fmMode!=='Prime'?{...seq.parameters,frequency:seq.frequency,peak:C.sequencer.level}:primeParams?{...primeParams,sends:graph?.families[1].sends.map(n=>n.gain.value)||[.20,.07,.08,.10]}:null;
    return {seed,mode:fmMode,pendingMode,queuedMode,transportSeconds:pos,bpm:C.bpm,controls:{volume:fmVolume,filter:{...fmFilter}},filterHz:filterEdges(fmFilter,ctx?.sampleRate).hz,filterEdges:filterEdges(fmFilter,ctx?.sampleRate),evolutionGroups:fmMode==='Evolution'?seq.groups:null,evolutionSeconds:fmMode==='Evolution'?seq.tick*seqStep:null,nextMergeSeconds:fmMode==='Evolution'&&seq.nextMergeTick!==null?Math.max(0,(seq.nextMergeTick-seq.tick)*seqStep):null,
      parameters:p,primeActive:fmMode==='Prime'&&!!prime&&now<prime.at+prime.parameters.life,steps:seq.steps.slice(),stepIndex:seq.stepIndex,
      nextParameterMutation:Math.max(0,seq.nextParamTick*seqStep-(fmMode==='Evolution'?seq.tick*seqStep:pos)),nextStepMutation:Math.max(0,seq.nextStepTick*seqStep-(fmMode==='Evolution'?seq.tick*seqStep:pos)),
      sequenceParameters:{...seq.parameters,frequency:seq.frequency,peak:C.sequencer.level},sequenceRevision:seq.revision};
  }
  function pump(){
    if(!started||!ctx||ctx.state!=='running')return;
    const now=clock(),horizon=now+C.lookAhead;commitMode(now);
    // Одна шкала времени: объединяем план Prime/дрона/FX и бесконечную сетку секвенсора.
    // Пропущенные ноты не проигрываем пачкой после фоновой вкладки; seed-мутации догоняют часы.
    const actual=Math.max(0,Math.floor((now-origin)/C.duration));
    if(actual>cycle+1){cycle=actual;cyclePlan=timeline(planFor(cycleSeed(cycle),cycle));cursor=0;}
    seqTick=Math.max(seqTick,Math.ceil((now-origin-.015)/seqStep));
    while(true){
      if(cursor===cyclePlan.length&&origin+(cycle+1)*C.duration<=horizon){cycle++;cyclePlan=timeline(planFor(cycleSeed(cycle),cycle));cursor=0;}
      const e=cyclePlan[cursor],at=e?origin+cycle*C.duration+e.t:Infinity,seqAt=origin+seqTick*seqStep;
      if(Math.min(at,seqAt)>horizon)return;
      if(at<=seqAt+1e-7){
        cursor++;if(at<now-.15)continue;
        const scheduled=Math.max(now+.012,at),p=schedule(ctx,graph,e,scheduled,Infinity,modeAt(at));
        if(p)remember(primeHistory,{at:scheduled,parameters:p});
      }else{
        const tick=seqTick++,event=seqModel.at(tick),mode=modeAt(seqAt);remember(seqHistory,{at:seqAt,event});
        if(mode==='Evolution'){
          if(lastScheduledMode!=='Evolution'||!evoModel){evoEpoch=tick-tick%seqCycleTicks;evoModel=evolutionModel(seedInt);evoHistory=[];}
          const e=evoModel.at(tick-evoEpoch);remember(evoHistory,{at:seqAt,event:e});
          if(seqAt>=now+.002)schedule(ctx,graph,e,seqAt,Infinity,mode);
        }else if(seqAt>=now+.002)schedule(ctx,graph,event,seqAt,Infinity,mode);
        lastScheduledMode=mode;
      }
    }
  }
  function begin(){
    if(started||!ctx||ctx.state!=='running')return;
    origin=clock()+.08;cursor=0;cycle=0;cyclePlan=timeline(plan);seqModel=sequenceModel(seedInt);seqTick=0;seqHistory=[];primeHistory=[];evoModel=null;evoHistory=[];lastScheduledMode=null;started=true;
    graph.form.gain.setValueAtTime(0,origin);graph.form.gain.linearRampToValueAtTime(1,origin+5);
    graph.leakFade.gain.setValueAtTime(0,origin);graph.leakFade.gain.linearRampToValueAtTime(1,origin+5);
    pump();timer=setInterval(pump,C.schedulerMs);
  }
  function parameters(name){const [f,d]=C.states[name]||C.states.silence;return [f,db(d)]}
  // setTargetAtTime продолжает текущую кривую, не сбрасывая значение AudioParam.
  // Нет cancel/setValue на каждом кадре: именно они могли давать щелчки в v6.
  function apply(pair,seconds=.065){
    target=pair;if(!graph)return;
    const t=clock();graph.perception.frequency.setTargetAtTime(Math.min(pair[0],ctx.sampleRate*.475),t,seconds);
    graph.level.gain.setTargetAtTime(pair[1],t,seconds);
  }
  function setLeak(value){
    value=clamp(Number(value)||0,0,.060);
    if(Math.abs(value-leakTarget)<.00015&&value!==0)return;
    if(value===leakTarget)return;
    leakTarget=value;if(graph)graph.leak.gain.setTargetAtTime(value,clock(),.12);
  }
  async function activate(){
    if(!ctx){const AC=window.AudioContext||window.webkitAudioContext;if(!AC)throw Error('Web Audio недоступен');ctx=new AC({latencyHint:'playback'});graph=makeGraph(ctx);graph.master.gain.value=volume;analysisBuffer=new Float32Array(graph.analyzer.fftSize);apply(target);graph.leak.gain.value=leakTarget}
    if(ctx.state!=='running')await ctx.resume();
    if(ctx.state!=='running')throw Error('AudioContext не активирован');
    begin(); // Вход по Enter запускает общий транспорт даже в первой комнате.
  }
  async function restart(value){
    if(!/^[0-9a-f]{1,8}$/i.test(value))throw Error('Invalid seed');
    const wasStarted=started;fmMode=queuedMode||pendingMode||fmMode;pendingMode=null;queuedMode=null;pendingAt=Infinity;
    if(timer!==null)clearInterval(timer);timer=null;started=false;
    const old=graph;seedInt=parseInt(value,16)>>>0;seed=seedInt.toString(16).toUpperCase().padStart(8,'0');
    plan=planFor(seedInt,0);cyclePlan=timeline(plan);cycle=0;cursor=0;seqModel=sequenceModel(seedInt);seqTick=0;seqHistory=[];primeHistory=[];evoModel=null;evoHistory=[];lastScheduledMode=null;coneEnvelope=0;ledEnvelope=ledBaseline=ledPulse=0;lastLedTime=null;lastLedTrigger=-Infinity;
    if(old){const t=clock();old.outputGate.gain.setTargetAtTime(0,t,.035);setTimeout(()=>old.dispose(),350);}
    if(ctx){graph=makeGraph(ctx);graph.master.gain.value=volume;analysisBuffer=new Float32Array(graph.analyzer.fftSize);apply(target);graph.leak.gain.value=leakTarget;}
    await activate();if(wasStarted)begin();return seed;
  }
  function setState(next){state=next;motion=null;if(next!=='silence'&&ctx?.state==='running')begin();apply(parameters(next),.07)}
  function beginTransition(next){
    motion={from:target.slice(),to:parameters(next)};
    if(motion.to[1]>0&&ctx?.state==='running')begin();
  }
  function setMotionProgress(p){
    if(!motion)return;p=clamp(p,0,1);const {from,to}=motion;
    apply([Math.exp(mix(Math.log(from[0]),Math.log(to[0]),p)),mix(from[1],to[1],p)],C.motionSmoothing);
  }
  function coneSample(time){
    if(!graph||!started||ctx.state!=='running'){ledEnvelope=ledBaseline=ledPulse=0;lastLedTime=null;lastLedTrigger=-Infinity;return 0;}
    graph.analyzer.getFloatTimeDomainData(analysisBuffer);let sum=0;
    for(let i=0;i<analysisBuffer.length;i++)sum+=analysisBuffer[i]*analysisBuffer[i];
    const a=clamp(Math.sqrt(sum/analysisBuffer.length)*15,0,1);coneEnvelope=mix(coneEnvelope,a,.20);
    // Реакция на огибающую басового сигнала, а не на произвольный визуальный таймер.
    const dt=lastLedTime===null?1/60:clamp(time-lastLedTime,0,.1);lastLedTime=time;
    ledEnvelope=mix(ledEnvelope,a,1-Math.exp(-dt/(a>ledEnvelope?.045:.18)));
    ledBaseline=mix(ledBaseline,ledEnvelope,1-Math.exp(-dt/1.2));
    ledPulse*=Math.exp(-dt/.23);
    const accent=ledEnvelope-ledBaseline;
    if(ledEnvelope>.045&&accent>.028&&time-lastLedTrigger>.42){
      ledPulse=Math.max(ledPulse,clamp(accent*5,.18,1));lastLedTrigger=time;
    }
    return coneEnvelope*Math.sin(time*TAU*5.3);
  }
  function connect(osm){
    if(api===osm)return;api=osm;
    const wrap=document.createElement('div');wrap.className='volumeWrap';
    const zero=document.createElement('span');zero.className='volumeZero';zero.setAttribute('aria-hidden','true');
    slider=document.createElement('input');slider.id='audioVolume';slider.type='range';slider.min='0';slider.max='100';slider.step='1';slider.value=String(Math.round(volume*100));slider.setAttribute('aria-label','Громкость');
    slider.addEventListener('input',()=>{volume=Number(slider.value)/100;if(graph)graph.master.gain.setTargetAtTime(volume,clock(),.045)});
    wrap.append(zero,slider);osm.audio.controls.replaceChildren(wrap);
    osm.audio.connect({activate,setState,beginTransition,setMotionProgress,setLeak});
  }
  async function renderTest(seconds=45,mode=fmMode,testVolume=1){
    if(!FM_MODES.includes(mode))throw Error('Unknown FM mode');
    const sr=24000,d=Math.min(C.duration,Math.max(1,seconds)),offline=new OfflineAudioContext(2,Math.ceil(d*sr),sr),g=makeGraph(offline,offline.destination,mode),t=.02;
    g.form.gain.setValueAtTime(0,t);g.form.gain.linearRampToValueAtTime(1,t+5);g.level.gain.setValueAtTime(1,0);g.perception.frequency.value=sr*.475;g.master.gain.value=clamp(testVolume,0,1);
    const events=timeline(plan).filter(e=>e.t<d-.05).slice();
    if(mode!=='Prime'){const model=mode==='Evolution'?evolutionModel(seedInt):sequenceModel(seedInt);for(let tick=0;tick*seqStep<d-.05;tick++){const e=model.at(tick);if(e.trigger!==false)events.push({...e,t:tick*seqStep});}}
    events.sort((a,b)=>a.t-b.t||(a.type==='fx'?-1:b.type==='fx'?1:0));
    for(const e of events)schedule(offline,g,e,t+e.t,Infinity,mode);
    const b=await offline.startRendering();let peak=0,squares=0,invalid=0;
    for(let ch=0;ch<2;ch++){const a=b.getChannelData(ch);for(const v of a){if(!Number.isFinite(v)){invalid++;continue}peak=Math.max(peak,Math.abs(v));squares+=v*v;}}
    return {mode,seconds:d,peak,rms:Math.sqrt(squares/(b.length*2)),invalid};
  }
  // Diagnostic only, no public UI: exact seeded sequence across the 900 s boundary.
  function sequencePlan(count=8,startTick=0,mode='Sequencer'){
    const model=mode==='Evolution'?evolutionModel(seedInt):sequenceModel(seedInt),out=[];
    for(let i=0;i<Math.max(0,Math.min(20000,Math.trunc(count)));i++)out.push(model.at(Math.max(0,Math.trunc(startTick))+i));return out;
  }
  window.OSMSound=Object.freeze({get seed(){return seed},restart,connect,config:C,coneSample,speakerPulse:()=>ledPulse,plan:(i=0)=>planFor(cycleSeed(i),i),renderTest,
    setFMMode,setFMVolume,setFMFilter,fmSnapshot,sequencePlan});
  window.addEventListener('pointerdown',()=>{if(ctx&&ctx.state!=='running')activate().catch(()=>{})},true);
  window.addEventListener('keydown',()=>{if(ctx&&ctx.state!=='running')activate().catch(()=>{})},true);
})();
