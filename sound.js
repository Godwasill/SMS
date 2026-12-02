/* ОСМ · 15 минут · генеративный glitch/drone. Web Audio, без зависимостей.
 * Сид в URL: ?seed=8HEX. Все музыкальные события и импульсы эффектов детерминированы.
 * Громкость/положение слушателя не влияют на последовательность генерации. */
(() => {
  'use strict';
  const AUDIO_CONFIG = {
    bpm: 60, duration: 900, endFade: 20, master: .70,
    states: { silence: [150,-Infinity], threshold: [150,-24], hall: [1500,-6], meditation: [20000,0] },
    transitions: { threshold: 2.6, hall: 1.5, meditation: 5, silence: 1.3 },
    chamber: { seconds: 3.4, return: .53 }, spring: { seconds: 2.6, return: .34 },
    delay: { beats: .75, feedback: .36, return: .44 },
    pingpong: { beats: .50, feedback: .47, return: .43 },
    root: 55, lookAhead: .65, schedulerMs: 80,
    // Наиболее важные параметры композиции. Уменьшение gap = больше событий.
    droneGap: [16,30], droneHold: [39,60], fmGap: [4.5,14], bellGap: [47,90],
    fxGap: [9,24], droneLevel: .15, fmLevel: .082, bellLevel: .048
  };
  const C=AUDIO_CONFIG, TAU=2*Math.PI, beat=60/C.bpm, step=beat/4;
  const db=x=>Number.isFinite(x)?10**(x/20):0;
  const clamp=(x,a,b)=>Math.min(b,Math.max(a,x)), mix=(a,b,t)=>a+(b-a)*t;
  const random32=()=>crypto.getRandomValues(new Uint32Array(1))[0];
  const requested=new URLSearchParams(location.search).get('seed');
  const seedInt=requested&&/^[0-9a-f]{1,8}$/i.test(requested)?parseInt(requested,16)>>>0:random32();
  const seed=seedInt.toString(16).toUpperCase().padStart(8,'0');
  // Mulberry32: не зависит от порядка рендеринга сцены и количества посещений зала.
  function prng(s){return ()=>{s=(s+0x6D2B79F5)|0;let t=Math.imul(s^(s>>>15),1|s);t=t+Math.imul(t^(t>>>7),61|t)^t;return ((t^(t>>>14))>>>0)/4294967296}}
  const hash=(a,b)=>Math.imul((a^b)>>>0,0x9e3779b1)>>>0;
  const quant=x=>Math.ceil(x/step-1e-8)*step;
  const wave=t=>Math.sin(Math.PI*clamp(t/C.duration,0,1))**.8;
  // Две волны плотности; внутри них расстояния Битти плавно меняются.
  function density(t){return clamp(wave(t)*(.30+.70*Math.sin(Math.PI*t/365)**2),0,1)}
  function beatty(t,phase=0){const n=Math.floor(t/step),block=Math.floor(n/128),k=n-block*128,alpha=mix(19.7,5.3,density(block*128*step));return Math.floor((k+phase)/alpha)!==Math.floor((k-1+phase)/alpha)}
  function euclid(n,pulses,steps,rot){const k=((n+rot)%steps+steps)%steps;return Math.floor((k+1)*pulses/steps)!==Math.floor(k*pulses/steps)}
  function planFor(s){
    const r=prng(s),range=(a,b)=>mix(a,b,r()),choose=a=>a[Math.floor(r()*a.length)],out=[];
    const add=(type,t,extra={})=>out.push({type,t:quant(t),seed:Math.floor(r()*4294967296)>>>0,...extra});
    // Медленно меняющееся созвучие: устойчивые отношения + микротональные биения.
    const ratios=[1,1,3/2,4/3,7/4,9/8,11/8,2,5/4];
    let lastRatio=1;
    for(let t=0,i=0;t<C.duration-32;i++){
      const ratio=i===0?1:(r()<.48?lastRatio:choose(ratios));lastRatio=ratio;
      const life=Math.min(range(...C.droneHold),C.duration-1-t);
      add('drone',t,{ratio,life,voice:i});
      t=quant(t+range(...C.droneGap)*mix(1.20,.76,density(t)));
    }
    // Пуассоновский поток (экспоненциальные интервалы), редкие акценты проходят
    // евклидов фильтр / Битти. Веса и число импульсов меняются раз в 8 тактов.
    let last=0,t=5,block=-1,pulses=3,rotation=0,mode=0;
    while(t<C.duration-27){
      const d=density(t),b=Math.floor(t/(beat*32));
      if(b!==block){block=b;mode=r()<.45?0:1;pulses=2+Math.floor(d*3+r()*2);rotation=Math.floor(r()*16)}
      const mean=mix(C.fmGap[1],C.fmGap[0],d);
      t=quant(t+clamp(-Math.log(Math.max(.00001,1-r()))*mean,2.75,26));
      if(t>=C.duration-27)break;
      const n=Math.round(t/step);
      const accepted=(mode?beatty(t,rotation)||r()<.22:euclid(n,pulses,16,rotation)||r()<.28);
      if(accepted&&t-last>=3.5){add('fm',t,{ratio:choose(ratios),energy:mix(.54,1,d),variant:r()<.32?'tick':'tone'});last=t}
    }
    // Три колокольных голоса за одно событие; ансамбли редки.
    for(let t=range(36,65);t<C.duration-45;){
      add('bells',t,{ratio:choose(ratios),energy:mix(.55,1,density(t))});
      t=quant(t+range(...C.bellGap)*mix(1.16,.78,density(t)));
    }
    // Изменения посылов — отдельный метрический поток, не новые ноты.
    for(let t=0;t<C.duration-24;t=quant(t+range(...C.fxGap))){
      add('fx',t,{sharp:r()<.22,energy:density(t)});
    }
    // Разводим foreground-события во времени; дрон непрерывно дышит на фоне.
    const drone=out.filter(e=>e.type==='drone'&&e.t>0);
    // Последний слой дрона поддерживает финал до общей огибающей затухания.
    drone.at(-1).life=C.duration-1-drone.at(-1).t;
    const bells=out.filter(e=>e.type==='bells');
    for(const b of bells)while(drone.some(d=>Math.abs(d.t-b.t)<1.5))b.t+=step;
    const fm=out.filter(e=>e.type==='fm'&&!bells.some(b=>Math.abs(b.t-e.t)<10)&&!drone.some(b=>Math.abs(b.t-e.t)<1.25));
    const notes=[...bells,...fm,...drone];
    const fx=out.filter(e=>e.type==='fx').map(e=>{
      if(e.t>0)while(notes.some(n=>Math.abs(n.t-e.t)<1.5))e.t+=step;
      return e;
    }).filter(e=>e.t<C.duration-20);
    return [...out.filter(e=>e.type==='drone'),...fm,...bells,...fx].sort((a,b)=>a.t-b.t||(['fx','drone','fm','bells'].indexOf(a.type)-['fx','drone','fm','bells'].indexOf(b.type)));
  }
  const plan=planFor(seedInt);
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
    const mixBus=gain(ctx),fxIns=[],wet=[];
    for(const name of ['chamber','spring']){
      const input=gain(ctx),conv=ctx.createConvolver(),ret=gain(ctx,C[name].return);
      conv.buffer=impulse(ctx,name);conv.normalize=true;
      input.connect(conv).connect(ret).connect(mixBus);fxIns.push(input);wet.push(ret);
    }
    // Обычный стереоделей, затем настоящий cross-feedback ping-pong.
    {
      const input=gain(ctx),d=ctx.createDelay(4),fb=gain(ctx,C.delay.feedback),lp=filt(ctx,'lowpass',2900),ret=gain(ctx,C.delay.return);
      d.delayTime.value=beat*C.delay.beats;input.connect(d);d.connect(lp).connect(fb).connect(d);d.connect(ret).connect(mixBus);
      fxIns.push(input);wet.push(ret);
    }
    {
      const input=gain(ctx),mono=gain(ctx,.5),l=ctx.createDelay(4),r=ctx.createDelay(4),merge=ctx.createChannelMerger(2),
        lf=filt(ctx,'lowpass',3600),rf=filt(ctx,'lowpass',3600),lg=gain(ctx,C.pingpong.feedback),rg=gain(ctx,C.pingpong.feedback),ret=gain(ctx,C.pingpong.return);
      mono.channelCount=1;mono.channelCountMode='explicit';l.delayTime.value=beat*C.pingpong.beats;r.delayTime.value=beat*C.pingpong.beats;
      input.connect(mono).connect(l);l.connect(lf).connect(lg).connect(r);r.connect(rf).connect(rg).connect(l);
      l.connect(merge,0,0);r.connect(merge,0,1);merge.connect(ret).connect(mixBus);fxIns.push(input);wet.push(ret);
    }
    const families=['drone','fm','bells'].map((_,i)=>{
      const input=gain(ctx),dry=gain(ctx,[.87,.76,.73][i]);input.connect(dry).connect(mixBus);
      const sends=[.20,.07,.08,.10].map((v,j)=>{const n=gain(ctx,v);input.connect(n).connect(fxIns[j]);return n});
      return {input,dry,sends};
    });
    const hp=filt(ctx,'highpass',28),comp=ctx.createDynamicsCompressor(),form=gain(ctx,0),perception=filt(ctx,'lowpass',150),level=gain(ctx,0),master=gain(ctx,C.master),limiter=ctx.createDynamicsCompressor();
    comp.threshold.value=-19;comp.knee.value=16;comp.ratio.value=2.2;comp.attack.value=.028;comp.release.value=.42;
    limiter.threshold.value=-5;limiter.knee.value=0;limiter.ratio.value=18;limiter.attack.value=.003;limiter.release.value=.18;
    const analyzer=ctx.createAnalyser();analyzer.fftSize=256;
    mixBus.connect(hp).connect(comp).connect(form).connect(perception).connect(level).connect(master).connect(limiter).connect(analyzer).connect(output);
    return {families,form,perception,level,master,analyzer,wet};
  }
  function panner(ctx,where){const p=ctx.createStereoPanner();p.pan.value=where;return p}
  function releaseNodes(nodes,last,t){last.onended=()=>nodes.forEach(n=>{try{n.disconnect()}catch{}})}
  function drone(ctx,bus,event,t,until){
    const r=prng(event.seed),range=(a,b)=>mix(a,b,r()),life=Math.min(event.life,until-t-.02);
    if(life<2)return;
    const end=t+life,amp=gain(ctx,0),pan=panner(ctx,range(-.48,.48));amp.connect(pan).connect(bus);
    const attack= Math.min(life*.28,event.voice===0?3.1:range(7,13)),release=Math.min(life*.45,range(12,22));
    envelope(amp.gain,t,attack,Math.max(0,life-attack-release),release,C.droneLevel*range(.70,1.0));
    const nodes=[amp,pan],base=C.root*event.ratio,partials=[1,2,3,4,5,7,9];let last;
    for(let i=0;i<partials.length;i++){
      const f=base*partials[i],a=gain(ctx,[.32,.20,.12,.08,.048,.028,.015][i]*range(.7,1.15));a.connect(amp);
      const o=osc(ctx,f,t,end),other=osc(ctx,f+range(.055,.45)*(i%2?-1:1),t,end),a2=gain(ctx,.32);o.connect(a);other.connect(a2).connect(a);
      const lfo=osc(ctx,range(.024,.14),t,end),depth=gain(ctx,range(.12,1.1));lfo.connect(depth);depth.connect(o.frequency);depth.connect(other.frequency);
      nodes.push(o,other,a,a2,lfo,depth);last=other;
    }
    const panLfo=osc(ctx,range(.014,.039),t,end),panDepth=gain(ctx,.18);panLfo.connect(panDepth).connect(pan.pan);nodes.push(panLfo,panDepth);
    releaseNodes(nodes,last,end);
  }
  function fmVoice(ctx,bus,t,life,frequency,ratio,index,peak,panValue,carouselPhase=null){
    if(life<.045)return;
    const end=t+life,carrier=osc(ctx,frequency,t,end),mod=osc(ctx,frequency*ratio,t,end),amount=gain(ctx,0),a=gain(ctx,0),p=panner(ctx,panValue);
    mod.connect(amount).connect(carrier.frequency);carrier.connect(a).connect(p).connect(bus);
    const attack=Math.min(.032,life*.12),decay=Math.max(.03,life*.69);
    amount.gain.setValueAtTime(frequency*index,t);amount.gain.exponentialRampToValueAtTime(Math.max(.01,frequency*index*.018),t+decay);
    a.gain.setValueAtTime(0,t);a.gain.linearRampToValueAtTime(peak,t+attack);a.gain.exponentialRampToValueAtTime(.00008,end-.015);a.gain.linearRampToValueAtTime(0,end);
    if(carouselPhase!==null){
      // Три сдвинутые фазы, движение с мягкими «отскоками» у краёв.
      const curve=new Float32Array(129);
      for(let i=0;i<curve.length;i++){const phase=carouselPhase+i/(curve.length-1)*TAU*1.35;curve[i]=.88*Math.sin(phase+.17*Math.sin(phase*3))}
      p.pan.setValueCurveAtTime(curve,t,life);
    }
    releaseNodes([carrier,mod,amount,a,p],carrier,end);
  }
  function foreground(ctx,bus,event,t,until){
    const r=prng(event.seed),range=(a,b)=>mix(a,b,r()),choose=a=>a[Math.floor(r()*a.length)];
    if(event.type==='fm'){
      const tick=event.variant==='tick',f=C.root*event.ratio*choose(tick?[8,12,17,23]:[2,3,4,6,8]);
      fmVoice(ctx,bus,t,Math.min(tick?range(.055,.19):range(.40,2.4),until-t-.03),f,choose([1.414,1.732,2.01,2.73,3.13]),range(tick?2.8:1.2,tick?5.8:3.1),C.fmLevel*event.energy*(tick?.62:1),range(-.88,.88));
    }else{
      const phase=range(0,TAU),f=C.root*event.ratio*choose([3,4,5]);
      // Три одновременно атакующих колокола с неравными, но связанными частотами.
      const pitches=choose([[1,1.5,1.875],[1,1.3333,1.75],[1,1.4142,2.125]]);
      for(let i=0;i<3;i++)fmVoice(ctx,bus,t,Math.min(range(5.8,10.4),until-t-.03),f*pitches[i],choose([1.4142,2.005,2.73]),range(1.8,3.9),C.bellLevel*event.energy,0,phase+i*TAU/3);
    }
  }
  function sends(graph,event,t){
    const r=prng(event.seed),duration=event.sharp?.045:mix(4,9,r());
    for(let i=0;i<3;i++){
      const preferred=Math.floor(r()*4),level=mix(.70,1.08,event.energy);
      for(let j=0;j<4;j++){
        const value=(j===preferred?mix(.23,.65,r()):mix(.02,.17,r()))*level*(i===0?.70:1);
        // События поставлены заранее, поэтому используем непрерывную автоматизацию.
        const param=graph.families[i].sends[j].gain;
        ramp(param,value,t,duration);
      }
    }
  }
  function schedule(ctx,graph,e,t,end){
    if(e.type==='fx')sends(graph,e,t);
    else if(e.type==='drone')drone(ctx,graph.families[0].input,e,t,end);
    else foreground(ctx,graph.families[e.type==='fm'?1:2].input,e,t,end);
  }
  let ctx=null,graph=null,origin=0,cursor=0,timer=null,started=false,finished=false,muted=false,state='silence',passage=0,button=null,api=null;
  const clock=()=>ctx?.currentTime??0;
  function formEnvelope(g,t,end){
    const p=g.form.gain;p.cancelScheduledValues(t);p.setValueAtTime(0,t);p.linearRampToValueAtTime(1,t+5);
    p.setValueAtTime(1,end-C.endFade);p.linearRampToValueAtTime(0,end);
  }
  function pump(){
    if(!started||!ctx||ctx.state!=='running')return;
    const now=clock(),end=origin+C.duration;
    if(now>=end){started=false;finished=true;clearInterval(timer);timer=null;refresh();return}
    const horizon=Math.min(end,now+C.lookAhead);
    while(cursor<plan.length&&origin+plan[cursor].t<=horizon){
      const e=plan[cursor++],at=origin+e.t;
      // После длительной блокировки фоновой вкладки не проигрывать пачкой старые события.
      if(at<now-.15)continue;
      schedule(ctx,graph,e,Math.max(now+.012,at),end);
    }
  }
  function begin(){
    if(started||finished||!ctx||ctx.state!=='running')return;
    origin=clock()+.08;cursor=0;started=true;formEnvelope(graph,origin,origin+C.duration);
    pump();timer=setInterval(pump,C.schedulerMs);apply(1.6);refresh();
  }
  function parameters(){
    if(state!=='entering')return C.states[state]||C.states.silence;
    return [150*Math.pow(1500/150,passage),mix(-24,-6,passage)];
  }
  function apply(seconds){
    if(!graph)return;
    const [freq,volume]=parameters(),t=clock();
    // Почти полная полоса под динамиком; сохраняется исходное стерео.
    ramp(graph.perception.frequency,Math.min(freq,ctx.sampleRate*.475),t,seconds,true);
    ramp(graph.level.gain,muted?0:db(volume),t,seconds);
  }
  async function activate(){
    if(!ctx){const AC=window.AudioContext||window.webkitAudioContext;if(!AC)throw Error('Web Audio недоступен');ctx=new AC({latencyHint:'playback'});graph=makeGraph(ctx);ctx.addEventListener('statechange',refresh)}
    if(ctx.state!=='running')await ctx.resume();
    if(ctx.state!=='running')throw Error('AudioContext не активирован');
    if(state!=='silence'&&!finished)begin();refresh();
  }
  function setState(next,detail={}){
    state=next;
    if(next==='entering')passage=detail.side==='hall'?1:0;
    if(next!=='silence'&&!finished&&ctx?.state==='running')begin();
    apply(C.transitions[next]??.2);refresh();
  }
  function setPassageProgress(value){
    if(state!=='entering')return;
    const v=clamp(value,0,1);if(Math.abs(v-passage)<.018&&v!==0&&v!==1)return;
    if(v===passage)return;passage=v;apply(.16);
  }
  function refresh(){
    if(!button)return;
    button.textContent=finished?'Повторить':muted||ctx?.state!=='running'?'Включить звук':'Выключить звук';
    button.setAttribute('aria-pressed',String(!muted&&ctx?.state==='running'&&!finished));
  }
  async function toggle(){
    if(finished){finished=false;muted=false;await activate();return}
    if(!ctx||ctx.state!=='running'){muted=false;await activate();apply(.45);return}
    muted=!muted;apply(.45);refresh();
  }
  function connect(osm){
    if(api===osm)return;api=osm;
    button=document.createElement('button');button.id='audioToggle';button.className='pill';button.type='button';
    button.addEventListener('click',()=>toggle().catch(err=>{console.warn(err);refresh()}));osm.audio.controls.replaceChildren(button);
    osm.audio.connect({activate,setState,setPassageProgress});refresh();
  }
  // Контрольный офлайн-рендер: позволяет проверить DSP без сцены и внешних файлов.
  async function renderTest(seconds=45){
    const sr=24000,d=Math.min(C.duration,Math.max(1,seconds)),offline=new OfflineAudioContext(2,Math.ceil(d*sr),sr),g=makeGraph(offline),t=.02;
    formEnvelope(g,t,t+C.duration);g.level.gain.setValueAtTime(1,0);g.perception.frequency.value=sr*.475;
    for(const e of plan)if(e.t<d-.05)schedule(offline,g,e,t+e.t,t+C.duration);
    const b=await offline.startRendering();let peak=0,squares=0,invalid=0,endPeak=0;
    for(let ch=0;ch<2;ch++){const a=b.getChannelData(ch);for(let i=0;i<a.length;i++){const v=a[i];if(!Number.isFinite(v)){invalid++;continue}peak=Math.max(peak,Math.abs(v));squares+=v*v;if(i>a.length-sr)endPeak=Math.max(endPeak,Math.abs(v))}}
    return {seconds:d,peak,rms:Math.sqrt(squares/(b.length*2)),endPeak,invalid};
  }
  window.OSMSound=Object.freeze({seed,connect,config:C,plan:()=>plan.map(e=>({...e})),renderTest});
  // Если браузер приостанавливал аудиоконтекст, следующий пользовательский жест его возобновит.
  window.addEventListener('pointerdown',()=>{if(ctx&&ctx.state!=='running')activate().catch(()=>{})},true);
  window.addEventListener('keydown',()=>{if(ctx&&ctx.state!=='running')activate().catch(()=>{})},true);
})();
