/* ОСМ v9 · prime-FM / Euler-zeta · непрерывный 15-минутный цикл мутации · glitch/drone. Web Audio, без зависимостей.
 * Сид в URL: ?seed=8HEX. Все музыкальные события и импульсы эффектов детерминированы.
 * Громкость/положение слушателя не влияют на последовательность генерации. */
(() => {
  'use strict';
  const AUDIO_CONFIG = {
    bpm: 60, duration: 900, master: .92, defaultVolume: .75, fmBudget: .25, bellBudget: .0666,
    states: { silence: [150,-Infinity], threshold: [150,-24], hall: [1500,-6], meditation: [20000,0] },
    motionSmoothing: .055, // постоянная времени сглаживания, сек.; длительность перехода задаёт движение камеры
    chamber: { seconds: 3.4, return: .53 }, spring: { seconds: 2.6, return: .34 },
    delay: { beats: .75, feedback: .36, return: .44 },
    pingpong: { beats: .50, feedback: .47, return: .43 },
    root: 55, lookAhead: .65, schedulerMs: 80,
    // Prime clock: every croak is a prime on the eighth-note grid.
    // Euler contribution -ln(1-p^(-s)) controls index/accent; no pitch glide.
    fm: { primeStepBeats: .5, primeWindowMax: 8192, zetaS: 1.35,
      lowHz: 22, highHz: 48, index: [7.0,11.8], ratios: [2,3,4,5,6,7],
      selfAM: .38, foldDrive: [2.2,2.8,3.4,4.0], foldMix: .74, maxLife: 2.8 },
    // Наиболее важные параметры композиции. Уменьшение gap = больше событий.
    droneGap: [16,30], droneHold: [39,60], bellGap: [47,90],
    fxGap: [9,24], droneLevel: .28, fmLevel: .0266, bellLevel: .040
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
  function primeNotes(s,cycle,bells){
    const r=prng(hash(s,0xF31A51)),range=(a,b)=>mix(a,b,r());
    // First cycle starts with 2; subsequent cycles use another interval of integers.
    // Prime gaps remain exact even when a bell window silences one of the primes.
    const base=cycle===0?0:2*Math.floor(r()*C.fm.primeWindowMax/2);
    const notes=[],weights=[3.5,5,2.5],baseWeights=weights.slice();
    for(let i=0;i<primes.length-1;i++){
      const p=primes[i],t=(p-base)*primeStep;
      if(t<0)continue;if(t>=C.duration-.15)break;
      if(bells.some(b=>t>=b.t-.12&&t<b.t+b.span+.12))continue;
      let cap=Math.min(C.fm.maxLife,(primes[i+1]-p)*primeStep*.92,C.duration-t-.03);
      for(const b of bells)if(b.t>t)cap=Math.min(cap,b.t-t-.12);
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
    // The next prime and bell boundaries are hard limits: no overlapping croaks.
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
    // Separate midrange autopan bells: same synthesis and approximate event budget as v8.
    let bellOccupied=0;const bells=[];
    for(let t=quant(range(39,70));t<C.duration-20;){
      const life=range(4.2,7.6),span=life+2;
      if(bellOccupied+span<=C.duration*C.bellBudget){
        add('bells',t,{ratio:choose(ratios),energy:mix(.55,1,density(t)),life,span});
        bellOccupied+=span;bells.push(out.at(-1));
      }
      t=quant(t+range(...C.bellGap)*mix(1.25,.90,density(t)));
    }
    out.push(...primeNotes(s,cycle,bells));
    for(let t=0;t<C.duration-24;t=quant(t+range(...C.fxGap)))add('fx',t,{sharp:r()<.22,energy:density(t)});
    return out.sort((a,b)=>a.t-b.t||(['fx','drone','fmNote','bells'].indexOf(a.type)-['fx','drone','fmNote','bells'].indexOf(b.type)));
  }
  const cycleSeed=i=>i===0?seedInt:hash(seedInt,Math.imul(i,0x85ebca6b));
  let plan=planFor(seedInt,0);
  const timeline=events=>events;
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
  function makeGraph(ctx,output=ctx.destination){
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
    const families=['drone','fm','bells'].map((_,i)=>{
      const input=gain(ctx),dry=gain(ctx,[1.04,.84,.76][i]);let source=input;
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
      source.connect(dry).connect(mixBus);
      const sends=[.20,.07,.08,.10].map((v,j)=>{const n=gain(ctx,v);source.connect(n).connect(fxIns[j]);return n});
      return {input,dry,sends};
    });
    const hp=filt(ctx,'highpass',28),comp=ctx.createDynamicsCompressor(),form=gain(ctx,0),perception=filt(ctx,'lowpass',150),level=gain(ctx,0),master=gain(ctx,C.master),limiter=ctx.createDynamicsCompressor();
    comp.threshold.value=-24;comp.knee.value=12;comp.ratio.value=3.4;comp.attack.value=.012;comp.release.value=.30;
    limiter.threshold.value=-6;limiter.knee.value=0;limiter.ratio.value=28;limiter.attack.value=.001;limiter.release.value=.22;
    const analyzer=ctx.createAnalyser();analyzer.fftSize=1024;
    const coneFilter=filt(ctx,'lowpass',180);form.connect(coneFilter).connect(analyzer);
    // Дополнительный мягкий потолок для редких пиков после компрессора.
    const ceiling=ctx.createWaveShaper(),curve=new Float32Array(2049);
    for(let i=0;i<curve.length;i++){const x=i/1024-1,a=Math.abs(x);curve[i]=Math.sign(x)*(a<=.82?a:.82+.15*Math.tanh((a-.82)/.15))}ceiling.curve=curve;
    const outputGate=gain(ctx,1);
    mixBus.connect(hp).connect(comp).connect(form).connect(perception).connect(level).connect(master).connect(limiter).connect(ceiling).connect(outputGate).connect(output);
    return {families,form,perception,level,master,analyzer,wet,outputGate,dispose(){outputGate.disconnect();for(const n of feedbackNodes)n.disconnect();for(const f of families)f.input.disconnect();}};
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
  function fmVoice(ctx,bus,t,life,frequency,ratio,index,peak,panValue,carouselPhase=null,voiceSeed=1){
    if(life<.06)return;
    const r=prng(voiceSeed),end=t+life,carrier=osc(ctx,frequency,t,end),mod=osc(ctx,frequency*ratio,t,end),amount=gain(ctx,0),a=gain(ctx,0),p=panner(ctx,panValue);
    // Нелинейные тембровые мутации: скользящий ratio, индекс и резонанс форманты.
    const bell=carouselPhase!==null,steps=64,dev=new Float32Array(steps),mf=new Float32Array(steps),formants=new Float32Array(steps);
    const ph=r()*TAU,speed=mix(1.1,4.8,r()),glide=mix(.78,1.26,r());
    for(let i=0;i<steps;i++){
      const u=i/(steps-1),w=Math.sin(ph+u*TAU*speed),croak=Math.sin(ph*.7+u*TAU*(speed*.57));
      dev[i]=Math.max(.01,frequency*index*(.22+.78*Math.exp(-u*2.5))*(.62+.34*w+.20*croak));
      mf[i]=frequency*ratio*(mix(1,glide,u)+.12*w+.06*croak);
      formants[i]=clamp(frequency*(2.7+1.15*w+.65*croak),180,bell?2100:2900);
    }
    const vowel=filt(ctx,'bandpass',formants[0],bell?1.25:2.0),color=gain(ctx,bell?.52:.58),direct=gain(ctx,bell?.48:.42),lp=filt(ctx,'lowpass',bell?3400:4600);
    mod.connect(amount).connect(carrier.frequency);carrier.connect(direct).connect(lp);carrier.connect(vowel).connect(color).connect(lp);lp.connect(a).connect(p).connect(bus);
    mod.frequency.setValueCurveAtTime(mf,t,life);amount.gain.setValueCurveAtTime(dev,t,life);vowel.frequency.setValueCurveAtTime(formants,t,life);
    const attack=Math.min(.065,life*.20),release=Math.min(.09,life*.21);
    a.gain.setValueAtTime(0,t);a.gain.linearRampToValueAtTime(peak,t+attack);a.gain.exponentialRampToValueAtTime(.00008,end-release);a.gain.linearRampToValueAtTime(0,end);
    if(bell){
      const curve=new Float32Array(129);
      for(let i=0;i<curve.length;i++){const phase=carouselPhase+i/(curve.length-1)*TAU*1.35;curve[i]=.85*Math.sin(phase+.17*Math.sin(phase*3))}
      p.pan.setValueCurveAtTime(curve,t,life);
    }
    releaseNodes([carrier,mod,amount,a,p,vowel,color,direct,lp],carrier,end);
  }
  // Folded prime-FM: fixed carrier/modulator frequencies, integer harmonicity,
  // self-AM from Freakmod and a triangle wavefolder (not clipping).
  const foldCurves=C.fm.foldDrive.map(drive=>{
    const c=new Float32Array(2049);
    for(let i=0;i<c.length;i++)c[i]=(2/Math.PI)*Math.asin(Math.sin((i/1024-1)*Math.PI*.5*drive));
    return c;
  });
  function harmonicFM(ctx,bus,t,life,event,peak,panValue){
    if(life<.06)return;
    const r=prng(event.seed),range=(a,b)=>mix(a,b,r()),end=t+life,f=event.frequency,fm=f*event.ratio;
    const index=Math.min(mix(C.fm.index[0],C.fm.index[1],event.accent)*range(.88,1.12),ctx.sampleRate*.37/fm);
    const carrier=osc(ctx,f,t,end),mod=osc(ctx,fm,t,end),amount=gain(ctx,0);
    const selfAM=gain(ctx,C.fm.selfAM),shape=gain(ctx,.64),amp=gain(ctx,0),pan=panner(ctx,panValue);
    mod.connect(amount).connect(carrier.frequency);carrier.connect(shape);carrier.connect(selfAM).connect(shape.gain);
    const fold=ctx.createWaveShaper(),pre=gain(ctx,1.08),folded=gain(ctx,C.fm.foldMix),direct=gain(ctx,1-C.fm.foldMix);
    fold.curve=foldCurves[event.foldKind];fold.oversample='4x';
    const lp=filt(ctx,'lowpass',range(980,1520),.9),vowel=filt(ctx,'bandpass',clamp(f*event.ratio*range(.82,1.36),90,460),range(1.9,3.2));
    const color=gain(ctx,.30),body=gain(ctx,.28);
    shape.connect(pre).connect(fold).connect(folded).connect(lp);shape.connect(direct).connect(lp);
    fold.connect(vowel).connect(color).connect(lp);
    // Quiet fixed-frequency sine retains the prime's fundamental after folding.
    const fundamental=osc(ctx,f,t,end);fundamental.connect(body).connect(lp);
    lp.connect(amp).connect(pan).connect(bus);
    // Only modulation depth and amplitude change; carrier/ratio never glide.
    const attack=Math.min(.045,life*.22),release=Math.min(.16,life*.30),decay=Math.min(.12,life*.23);
    amount.gain.setValueAtTime(fm*index*.63,t);amount.gain.linearRampToValueAtTime(fm*index,t+attack);
    amount.gain.exponentialRampToValueAtTime(fm*index*.56,t+attack+decay);
    amount.gain.setValueAtTime(fm*index*.56,Math.max(t+attack+decay,end-release));
    amount.gain.linearRampToValueAtTime(fm*index*.35,end);
    amp.gain.setValueAtTime(0,t);amp.gain.linearRampToValueAtTime(peak,t+attack);
    amp.gain.linearRampToValueAtTime(peak*.68,t+attack+decay);
    amp.gain.setValueAtTime(peak*.68,Math.max(t+attack+decay,end-release));amp.gain.linearRampToValueAtTime(0,end);
    releaseNodes([carrier,mod,amount,selfAM,shape,amp,pan,lp,vowel,color,body,fundamental,pre,fold,folded,direct],carrier,end);
  }
  function foreground(ctx,bus,event,t,until){
    const r=prng(event.seed),range=(a,b)=>mix(a,b,r()),choose=a=>a[Math.floor(r()*a.length)];
    if(event.type==='fmNote'){
      const life=Math.min(event.life,until-t-.03),peak=C.fmLevel*event.energy*range(.72,.92),pan=range(-.55,.55);
      harmonicFM(ctx,bus,t,life,event,peak,pan);
    }else{
      const phase=range(0,TAU),f=C.root*event.ratio*choose([4,5,6]);
      const pitches=choose([[1,1.5,1.875],[1,1.3333,1.75],[1,1.4142,2.0]]);
      for(let i=0;i<3;i++)fmVoice(ctx,bus,t,Math.min(event.life*range(.8,1),until-t-.03),f*pitches[i],choose([1.4142,1.87,2.005,2.73]),range(2.1,4.3),C.bellLevel*event.energy,0,phase+i*TAU/3,hash(event.seed,i+1));
    }
  }
  function sends(graph,event,t){
    const r=prng(event.seed),duration=event.sharp?.045:mix(4,9,r());
    for(let i=0;i<3;i++){
      const preferred=Math.floor(r()*4),level=mix(.70,1.08,event.energy);
      for(let j=0;j<4;j++){
        const value=(j===preferred?mix(.23,.65,r()):mix(.02,.17,r()))*level*(i===0?.70:i===1?.72:1);
        // События поставлены заранее, поэтому используем непрерывную автоматизацию.
        const param=graph.families[i].sends[j].gain;
        ramp(param,value,t,duration);
      }
    }
  }
  function schedule(ctx,graph,e,t,end){
    if(e.type==='fx')sends(graph,e,t);
    else if(e.type==='drone')drone(ctx,graph.families[0].input,e,t,end);
    else foreground(ctx,graph.families[e.type==='fmNote'?1:2].input,e,t,end);
  }
  let ctx=null,graph=null,origin=0,cursor=0,cycle=0,cyclePlan=timeline(plan),timer=null,started=false,state='silence',slider=null,api=null,volume=C.defaultVolume;
  let target=[150,0],motion=null,analysisBuffer=null,coneEnvelope=0,ledEnvelope=0,ledBaseline=0,ledPulse=0,lastLedTime=null,lastLedTrigger=-Infinity;
  const clock=()=>ctx?.currentTime??0;
  function pump(){
    if(!started||!ctx||ctx.state!=='running')return;
    const now=clock(),horizon=now+C.lookAhead;
    // Не перезапускаем транспорт и не сбрасываем FX; на границе меняется только план.
    const actual=Math.max(0,Math.floor((now-origin)/C.duration));
    if(actual>cycle+1){cycle=actual;cyclePlan=timeline(planFor(cycleSeed(cycle),cycle));cursor=0}
    while(true){
      if(cursor===cyclePlan.length){if(origin+(cycle+1)*C.duration>horizon)return;cycle++;cyclePlan=timeline(planFor(cycleSeed(cycle),cycle));cursor=0}
      const e=cyclePlan[cursor],at=origin+cycle*C.duration+e.t;if(at>horizon)return;cursor++;
      if(at<now-.15)continue;
      schedule(ctx,graph,e,Math.max(now+.012,at),Infinity);
    }
  }
  function begin(){
    if(started||!ctx||ctx.state!=='running')return;
    origin=clock()+.08;cursor=0;cycle=0;cyclePlan=timeline(plan);started=true;
    graph.form.gain.setValueAtTime(0,origin);graph.form.gain.linearRampToValueAtTime(1,origin+5);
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
  async function activate(){
    if(!ctx){const AC=window.AudioContext||window.webkitAudioContext;if(!AC)throw Error('Web Audio недоступен');ctx=new AC({latencyHint:'playback'});graph=makeGraph(ctx);graph.master.gain.value=C.master*volume/C.defaultVolume;analysisBuffer=new Float32Array(graph.analyzer.fftSize);apply(target)}
    if(ctx.state!=='running')await ctx.resume();
    if(ctx.state!=='running')throw Error('AudioContext не активирован');
    if(state!=='silence'||motion&&motion.to[1]>0)begin();
  }
  async function restart(value){
    if(!/^[0-9a-f]{1,8}$/i.test(value))throw Error('Invalid seed');
    const wasStarted=started;
    if(timer!==null)clearInterval(timer);timer=null;started=false;
    const old=graph;seedInt=parseInt(value,16)>>>0;seed=seedInt.toString(16).toUpperCase().padStart(8,'0');
    plan=planFor(seedInt,0);cyclePlan=timeline(plan);cycle=0;cursor=0;coneEnvelope=0;ledEnvelope=ledBaseline=ledPulse=0;lastLedTime=null;lastLedTrigger=-Infinity;
    if(old){const t=clock();old.outputGate.gain.setTargetAtTime(0,t,.035);setTimeout(()=>old.dispose(),350);}
    if(ctx){graph=makeGraph(ctx);graph.master.gain.value=C.master*volume/C.defaultVolume;analysisBuffer=new Float32Array(graph.analyzer.fftSize);apply(target);}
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
    slider.addEventListener('input',()=>{volume=Number(slider.value)/100;if(graph)graph.master.gain.setTargetAtTime(C.master*volume/C.defaultVolume,clock(),.045)});
    wrap.append(zero,slider);osm.audio.controls.replaceChildren(wrap);
    osm.audio.connect({activate,setState,beginTransition,setMotionProgress});
  }
  async function renderTest(seconds=45){
    const sr=24000,d=Math.min(C.duration,Math.max(1,seconds)),offline=new OfflineAudioContext(2,Math.ceil(d*sr),sr),g=makeGraph(offline),t=.02;
    g.form.gain.setValueAtTime(0,t);g.form.gain.linearRampToValueAtTime(1,t+5);g.level.gain.setValueAtTime(1,0);g.perception.frequency.value=sr*.475;g.master.gain.value=C.master/C.defaultVolume;
    for(const e of timeline(plan))if(e.t<d-.05)schedule(offline,g,e,t+e.t,Infinity);
    const b=await offline.startRendering();let peak=0,squares=0,invalid=0;
    for(let ch=0;ch<2;ch++){const a=b.getChannelData(ch);for(const v of a){if(!Number.isFinite(v)){invalid++;continue}peak=Math.max(peak,Math.abs(v));squares+=v*v}}
    return {seconds:d,peak,rms:Math.sqrt(squares/(b.length*2)),invalid};
  }
  window.OSMSound=Object.freeze({get seed(){return seed},restart,connect,config:C,coneSample,speakerPulse:()=>ledPulse,plan:(i=0)=>planFor(cycleSeed(i),i),renderTest});
  window.addEventListener('pointerdown',()=>{if(ctx&&ctx.state!=='running')activate().catch(()=>{})},true);
  window.addEventListener('keydown',()=>{if(ctx&&ctx.state!=='running')activate().catch(()=>{})},true);
})();
