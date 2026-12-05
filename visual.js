'use strict';
// Визуальный слой ОСМ. Получает объекты сцены v3 и её единый ASSETS.
window.createOSMVisual=function createOSMVisual({T,C,ASSETS,M,scene,canvasTexture,material,node,obj,box,bar,cyl,contact,loadAsset,geometry,prints,frontWall,hallWall,aisleZ,invalidate}){
  const R=C.room,F=C.fittings,half=R.width/2,TAU=2*Math.PI,excluded=new Set(),cones=[],lamps=[];
  let subCone=null;
  // Общий материал индикаторов: один draw-state, без дополнительных ламп.
  const speakerLED=material('#2c0605',0,.36,{emissive:0xff1608,emissiveIntensity:0});
  let lastPulse=-1;
  function updateSpeakerLEDs(value){
    const pulse=Math.round(T.MathUtils.clamp(Number.isFinite(value)?value:0,0,1)*40)/40;
    if(pulse===lastPulse)return;
    lastPulse=pulse;speakerLED.emissiveIntensity=.035+2.8*pulse;invalidate();
  }
  let seed=C.randomSeed+202;
  function rnd(){seed=(Math.imul(1664525,seed)+1013904223)>>>0;return seed/4294967296}
  const range=(a,b)=>a+(b-a)*rnd(),pick=a=>a[Math.floor(rnd()*a.length)];
  const black=material('#232623',.10,.81),metal=material('#777b72',.42,.55),steel=material('#919284',.38,.43);
  function stroke(g,points,ink,width){
    g.beginPath();g.strokeStyle=ink;g.lineWidth=width;
    points.forEach(([x,y],i)=>i?g.lineTo(x,y):g.moveTo(x,y));g.stroke()
  }
  function grain(g,w,h,amount){
    const im=g.getImageData(0,0,w,h),p=im.data;
    for(let i=0;i<p.length;i+=4){const d=(rnd()-.5)*amount;p[i]+=d;p[i+1]+=d;p[i+2]+=d}
    g.putImageData(im,0,0)
  }
  function stain(g,x,y,w,h,alpha){
    g.save();g.translate(x,y);g.scale(w,h);
    const grad=g.createRadialGradient(0,0,0,0,0,1);grad.addColorStop(0,'rgba(63,54,39,'+alpha+')');grad.addColorStop(1,'rgba(63,54,39,0)');
    g.fillStyle=grad;g.fillRect(-1,-1,2,2);g.restore()
  }
  // Процедурная окраска: отдельная, воспроизводимая развёртка каждой стены.
  // Никаких растровых ресурсов по умолчанию. Размеры шума заданы в метрах.
  // Свой seed не меняет случайную последовательность остальных объектов сцены.
  function paintedWall(g,w,h,width,height,wallId,kind="wall"){
    let state=(C.randomSeed^Math.imul(wallId+1,0x9e3779b9))>>>0;
    const random=()=>{state=(Math.imul(state,1664525)+1013904223)>>>0;return state/4294967296};
    const r=(a,b)=>a+(b-a)*random(),choose=a=>a[Math.floor(random()*a.length)];
    const clamp=(v,a,b)=>Math.max(a,Math.min(b,v));
    function field(cell){
      const nx=Math.ceil(width/cell)+2,ny=Math.ceil(height/cell)+2;
      const data=new Float32Array(nx*ny);for(let i=0;i<data.length;i++)data[i]=random();
      const sx=new Int32Array(w),tx=new Float32Array(w),sy=new Int32Array(h),ty=new Float32Array(h);
      for(let x=0;x<w;x++){const u=x/w*width/cell,i=Math.floor(u),t=u-i;sx[x]=i;tx[x]=t*t*(3-2*t)}
      for(let y=0;y<h;y++){const v=y/h*height/cell,i=Math.floor(v),t=v-i;sy[y]=i*nx;ty[y]=t*t*(3-2*t)}
      return (x,y)=>{const i=sy[y]+sx[x],a=data[i]+(data[i+1]-data[i])*tx[x],b=data[i+nx]+(data[i+nx+1]-data[i+nx])*tx[x];return a+(b-a)*ty[y]};
    }
    const broad=field(.85),cloud=field(.27),wear=field(.085),pore=field(.022),grainField=field(.007);
    const px=w/width,py=h/height;
    // Цветовой слой отдельно от микрорельефа: большие следы валика и кисти,
    // перекрывающие друг друга, с разным возрастом и оттенком.
    const baseColors=[[166,160,147],[169,164,151],[161,162,151],[173,165,151]];
    const base=kind==="floor"?[126,124,115]:kind==="ceiling"?[165,163,151]:kind==="hallCeiling"?[231,231,226]:kind==="raw"?[151,143,129]:baseColors[wallId%baseColors.length];
    g.fillStyle=`rgb(${base.join(',')})`;g.fillRect(0,0,w,h);
    const colors=['#b8b3a4','#a3a398','#969b92','#b5ae9e','#92988e','#929b99','#89979a','#a4a69a','#bdb8a8'];
    function patch(x,y,pw,ph,color,alpha){
      // Контур из следов отдельных проходов валика; нет одинаковых прямоугольных штампов.
      const pts=[],jitterX=Math.min(.075,pw*.08),jitterY=Math.min(.06,ph*.13);
      const edge=(ax,ay,bx,by,normalX,normalY,count)=>{
        for(let i=0;i<count;i++){
          const t=i/count,off=r(-1,1),xx=ax+(bx-ax)*t,yy=ay+(by-ay)*t;
          pts.push([(xx+normalX*off*jitterX)*px,(yy+normalY*off*jitterY)*py]);
        }
      };
      edge(x,y,x+pw,y,0,1,Math.max(4,Math.ceil(pw/.12)));
      edge(x+pw,y,x+pw,y+ph,1,0,Math.max(3,Math.ceil(ph/.11)));
      edge(x+pw,y+ph,x,y+ph,0,1,Math.max(4,Math.ceil(pw/.14)));
      edge(x,y+ph,x,y,1,0,Math.max(3,Math.ceil(ph/.13)));
      g.save();g.globalAlpha=alpha;g.fillStyle=color;
      g.beginPath();pts.forEach(([a,b],i)=>i?g.lineTo(a,b):g.moveTo(a,b));g.closePath();g.fill();g.restore();
    }
    // Неравномерные композиции перекраски для длинных и коротких стен.
    const layouts=[
      [[.03,.30,.29,.43,6,.66],[.20,.39,.20,.30,2,.69],[.37,.55,.24,.18,4,.75],[.66,.42,.27,.35,8,.60],[.09,.76,.34,.15,1,.54]],
      [[.05,.57,.37,.26,4,.67],[.14,.49,.32,.33,2,.58],[.51,.22,.36,.31,5,.62],[.62,.46,.30,.27,0,.76],[.0,.83,.72,.11,1,.50]],
      [[.12,.23,.48,.38,6,.60],[.31,.37,.53,.29,0,.77],[.04,.70,.36,.22,1,.62],[.58,.66,.42,.21,4,.55]],
      [[.03,.49,.25,.31,3,.78],[.28,.35,.29,.45,5,.55],[.49,.51,.32,.29,8,.66],[.74,.18,.22,.37,2,.62],[.39,.79,.35,.14,1,.70]]
    ];
    if(kind==="wall")for(const [x,y,a,b,col,alpha] of layouts[wallId%4])patch(x*width,y*height,a*width,b*height,colors[col],alpha);
    // Мелкие повторные подкраски только локально, преимущественно у нижних участков.
    if(kind==="wall")for(let i=0;i<Math.ceil(width*1.4);i++){
      const x=r(0,width),y=r(.32,height*.91),pw=r(.15,.66),ph=r(.09,.37);
      patch(x,y,pw,ph,choose(colors),r(.12,.34));
    }
    const im=g.getImageData(0,0,w,h),d=im.data;
    for(let y=0;y<h;y++)for(let x=0;x<w;x++){
      const i=(y*w+x)*4,u=broad(x,y),v=cloud(x,y),a=wear(x,y),b=pore(x,y),c=grainField(x,y);
      // Выветривание обнажает старый слой краски нерегулярными островками.
      const worn=clamp((a*.46+b*.37+c*.17-.65)*3.5,0,.67);
      const mineral=clamp((a*.30+b*.49+c*.21-.73)*7,0,.88);
      const dirt=(kind==="wall"?Math.pow(y/h,5)*(3+11*v):0)+Math.max(0,.26-v)*20;
      const contrast=kind==="hallCeiling"?.22:kind==="ceiling"?.68:kind==="raw"?1.30:1;
      const shade=((u-.5)*15+(v-.5)*19+(a-.5)*13+(b-.5)*17+(c-.5)*13+r(-4,4)-dirt)*contrast;
      for(let k=0;k<3;k++){
        const aged=base[k]-9+(u-.5)*10;
        let q=d[i+k]*(1-worn)+aged*worn+shade;
        const mineralMix=mineral*(kind==="hallCeiling"?.035:kind==="ceiling"?.18:.44);
        q=q*(1-mineralMix)+(k===0?129:k===1?122:109)*mineralMix;
        d[i+k]=clamp(q,0,255);
      }
    }
    g.putImageData(im,0,0);
    // Подтёки: локальные группы неодинаковой длины, мягкое исчезновение книзу.
    if(kind==="wall")for(let i=0;i<Math.ceil(width*5);i++){
      const x=r(0,w),y=r(h*.025,h*.82),len=r(.10,.85)*py,ww=r(.002,.023)*px;
      const grad=g.createLinearGradient(0,y,0,y+len),alpha=r(.05,.22);
      grad.addColorStop(0,`rgba(72,65,52,${alpha})`);grad.addColorStop(.2,`rgba(72,65,52,${alpha*.7})`);grad.addColorStop(1,'rgba(72,65,52,0)');
      g.fillStyle=grad;g.beginPath();g.moveTo(x-ww,y);g.lineTo(x+ww,y);g.bezierCurveTo(x+ww*.8,y+len*.4,x+ww*.2,y+len*.8,x+r(-1,1),y+len);g.bezierCurveTo(x-ww*.1,y+len*.7,x-ww*.7,y+len*.2,x-ww,y);g.fill();
    }
    // Несколько тонких, ветвящихся трещин и мелких сколов; без одинаковых штампов.
    function crack(x,y,len,a,branch){
      const pts=[[x,y]],n=Math.max(3,Math.ceil(len/7));let angle=a;
      for(let j=0;j<n;j++){
        angle+=r(-.42,.42);x+=Math.cos(angle)*len/n;y+=Math.sin(angle)*len/n;pts.push([x,y]);
        if(branch&&j>1&&j<n-1&&random()<.19)crack(x,y,len*r(.12,.35),angle+r(.55,1.35)*(random()<.5?-1:1),false);
      }
      g.save();g.lineCap='round';g.lineJoin='round';g.strokeStyle='rgba(210,203,184,.32)';g.lineWidth=r(.8,1.5);g.beginPath();pts.forEach(([a,b],i)=>i?g.lineTo(a+.7,b+.8):g.moveTo(a+.7,b+.8));g.stroke();
      g.strokeStyle=`rgba(67,61,48,${r(.15,.40)})`;g.lineWidth=r(.42,.9);g.beginPath();pts.forEach(([a,b],i)=>i?g.lineTo(a,b):g.moveTo(a,b));g.stroke();g.restore();
    }
    if(kind!=="hallCeiling")for(let i=0;i<Math.ceil(width*(kind==="floor"?2.1:kind==="ceiling"?.65:1.9));i++)crack(r(0,w),r(0,h),r(.035,.28)*px,r(0,TAU),true);
    for(let i=0;i<Math.ceil(width*height*(kind==="hallCeiling"?2:kind==="raw"?130:14));i++){
      const x=r(0,w),y=r(0,h),a=r(.65,2.6),b=r(.45,2.1);g.fillStyle=choose(['rgba(74,69,57,.23)','rgba(98,91,77,.22)','rgba(205,198,180,.28)']);
      g.beginPath();g.moveTo(x-a,y);g.lineTo(x,y-b);g.lineTo(x+a*.8,y+b*.5);g.lineTo(x-a*.3,y+b);g.closePath();g.fill();
    }
    // Контактное загрязнение вдоль пола, без нарисованных световых бликов.
    const bottom=g.createLinearGradient(0,h*.83,0,h);
    if(kind==='wall'){bottom.addColorStop(0,'rgba(72,65,50,0)');bottom.addColorStop(.7,'rgba(72,65,50,.07)');bottom.addColorStop(1,'rgba(72,65,50,.18)');g.fillStyle=bottom;g.fillRect(0,h*.83,w,h*.17);}
  }
  // Пол и потолок: тот же масштаб минерального шума, но без баффов и потёков.
  function flatSurface(mat,width,height,id,kind,url,bump){
    const map=canvasTexture(Math.min(1536,Math.round(width*176)),Math.min(1536,Math.round(height*176)),
      (g,w,h)=>paintedWall(g,w,h,width,height,id,kind));
    const old=mat.map;mat.color.set('#ffffff');mat.map=map;mat.bumpMap=map;mat.bumpScale=bump;mat.needsUpdate=true;
    if(old&&old!==map)old.dispose();
    loadAsset(url,t=>{mat.map=t;mat.bumpMap=t;mat.needsUpdate=true;map.dispose();invalidate()});
  }
  flatSurface(M.floor,R.width,R.length/2-hallWall,11,'floor',ASSETS.textures.floor,.0020);
  flatSurface(M.ceiling,R.width,R.length/2-frontWall,12,'ceiling',ASSETS.textures.ceiling,.0007);
  flatSurface(M.hallCeiling,R.width,R.length/2+frontWall,13,'hallCeiling',ASSETS.textures.hallCeiling,.00025);
  // Сохраняем последовательность геометрии и мусора v11: прежний floor расходовал 821530 значений.
  for(let i=0;i<821530;i++)rnd();
  // Матовая белая краска: уникальная карта на всю стену, без повторов,
  // периодических функций и bump-градиентов. Слабое нерегулярное зерно в albedo.
  // Отдельный PRNG сохраняет прежнюю геометрию и раскладку объектов.
  function hallPaintMaterial(mat,width,id){
    const w=Math.ceil(width*176),h=Math.ceil(R.height*176);
    const map=canvasTexture(w,h,(g,w,h)=>{
      let n=(C.randomSeed^Math.imul(id+1,0x91bc2af3))>>>0;
      const noise=()=>{n^=n<<13;n^=n>>>17;n^=n<<5;return (n>>>0)/4294967296-.5;};
      const values=new Float32Array(w*h);
      for(let i=0;i<values.length;i++)values[i]=noise();
      const im=g.createImageData(w,h);
      for(let y=0;y<h;y++)for(let x=0;x<w;x++){
        const i=y*w+x,l=y*w+Math.max(0,x-1),r=y*w+Math.min(w-1,x+1);
        const a=Math.max(0,y-1)*w+x,b=Math.min(h-1,y+1)*w+x;
        const soft=(values[i]*4+values[l]+values[r]+values[a]+values[b])/8;
        const value=Math.round(252+soft*5+noise()*3);
        im.data[i*4]=im.data[i*4+1]=im.data[i*4+2]=value;im.data[i*4+3]=255;
      }
      g.putImageData(im,0,0);
    });
    mat.map=map;mat.bumpMap=null;mat.bumpScale=0;mat.roughness=.97;mat.needsUpdate=true;
    return mat;
  }
  // Сначала три внешние стены зала, затем обратная сторона перегородки в divider().
  const hallWallDepth=R.length/2+frontWall;
  scene.traverse(m=>{
    if(m.material!==M.white)return;
    m.updateWorldMatrix(true,false);
    const geo=m.geometry.clone(),pos=geo.attributes.position,uv=geo.attributes.uv,v=new T.Vector3();
    const side=m.scale.x<m.scale.z,width=side?hallWallDepth:R.width;
    const id=side?(m.position.x>0?2:1):3;
    for(let i=0;i<pos.count;i++){
      v.fromBufferAttribute(pos,i).applyMatrix4(m.matrixWorld);
      uv.setXY(i,T.MathUtils.clamp((side?v.z+R.length/2:v.x+half)/width,0,1),T.MathUtils.clamp(v.y/R.height,0,1));
    }
    m.geometry=geo;m.material=hallPaintMaterial(M.white.clone(),width,id);
  });
  hallPaintMaterial(M.white,R.width,4);
  // Каждая входная стена имеет собственную развёртку от пола до потолка.
  // Стена с лазом использует UV из divider().
  const wallFaces=[{mat:M.concrete,width:R.width,id:0,key:"divider"}];
  scene.traverse(m=>{
    if(m.material!==M.plaster)return;
    m.updateWorldMatrix(true,false);
    const side=m.scale.x<m.scale.z,right=side&&m.position.x>0;
    const geo=m.geometry.clone(),pos=geo.attributes.position,uv=geo.attributes.uv,v=new T.Vector3();
    const end=R.length/2,depth=end-frontWall;
    for(let i=0;i<pos.count;i++){
      v.fromBufferAttribute(pos,i).applyMatrix4(m.matrixWorld);
      const u=side?(right?(end-v.z)/depth:(v.z-frontWall)/depth):(half-v.x)/R.width;
      uv.setXY(i,T.MathUtils.clamp(u,0,1),T.MathUtils.clamp(v.y/R.height,0,1))
    }
    m.geometry=geo;m.material=M.plaster.clone();
    wallFaces.push({mat:m.material,width:side?depth:R.width,id:side?(right?2:1):3,key:side?(right?"right":"left"):"back"});
  });
  const wallFallbacks=new Map(),wallMapCache=new Map();
  for(const {mat,width,id,key} of wallFaces){
    const w=Math.round(width*192),h=Math.round(R.height*192);
    let map=wallMapCache.get(id);if(!map){map=canvasTexture(w,h,(g,w,h)=>paintedWall(g,w,h,width,R.height,id));wallMapCache.set(id,map)}
    wallFallbacks.set(mat,map);mat.map=map;mat.bumpMap=map;mat.bumpScale=.00065;mat.needsUpdate=true;
  }
  // Общая карта или индивидуальные URL из ASSETS; ошибка загрузки сохраняет процедуру.
  const wallURLs=new Map();
  for(const face of wallFaces){const url=ASSETS.textures.walls?.[face.key]||ASSETS.textures.wall;
    if(url){if(!wallURLs.has(url))wallURLs.set(url,[]);wallURLs.get(url).push(face.mat)}}
  for(const [url,mats] of wallURLs)loadAsset(url,t=>{
    for(const mat of mats){mat.map=t;mat.bumpMap=t;mat.needsUpdate=true;wallFallbacks.get(mat)?.dispose()}
    invalidate();
  });
  function rounded(p,x,y,z,w,h,d,r,mat){
    const geo=geometry(['rounded',w,h,d,r].join('/'),()=>{
      const b=Math.min(r*.35,d*.18),a=w/2-b,v=h/2-b,rad=Math.min(r,a,v),sh=new T.Shape();
      sh.moveTo(-a+rad,-v);sh.lineTo(a-rad,-v);sh.quadraticCurveTo(a,-v,a,-v+rad);
      sh.lineTo(a,v-rad);sh.quadraticCurveTo(a,v,a-rad,v);sh.lineTo(-a+rad,v);sh.quadraticCurveTo(-a,v,-a,v-rad);
      sh.lineTo(-a,-v+rad);sh.quadraticCurveTo(-a,-v,-a+rad,-v);
      const out=new T.ExtrudeGeometry(sh,{depth:d-2*b,bevelThickness:b,bevelSize:b,bevelSegments:2,curveSegments:5});
      out.translate(0,0,-d/2+b);return out
    });return obj(geo,mat,p,x,y,z)
  }
  function tube(p,points,r,mat,steps=32){
    const curve=new T.CatmullRomCurve3(points.map(q=>new T.Vector3(...q)));
    return obj(new T.TubeGeometry(curve,steps,r,16,false),mat,p,0,0,0)
  }
  // Скруглённые прямоугольные сечения вдоль Z. Радиусы заданы в метрах.
  function housing(parent,x,y,z,sections,mat){
    const verts=[],indices=[],uv=[],perCorner=8,n=4*perCorner;
    sections.forEach(([depth,w,h,r,offset=0],row)=>{
      for(let j=0;j<n;j++){
        const corner=Math.floor(j/perCorner),a=(corner+j%perCorner/(perCorner-1))*Math.PI/2;
        verts.push((corner===0||corner===3?1:-1)*(w/2-r)+r*Math.cos(a),
          offset+(corner<2?1:-1)*(h/2-r)+r*Math.sin(a),depth);
        uv.push(j/n,row/(sections.length-1));
        const k=row*n+j,next=row*n+(j+1)%n;
        if(row)indices.push(k-n,next-n,k,next-n,next,k);
        if(!row&&j>0&&j<n-1)indices.push(0,j+1,j);
        if(row===sections.length-1&&j>0&&j<n-1)indices.push(row*n,k,k+1)
      }
    });
    const geo=new T.BufferGeometry();
    geo.setAttribute('position',new T.Float32BufferAttribute(verts,3));
    geo.setAttribute('uv',new T.Float32BufferAttribute(uv,2));geo.setIndex(indices);geo.computeVertexNormals();
    return obj(geo,mat,parent,x,y,z)
  }
  let deskLamp=null;
  function workstation(desk,D,monX,monY,monZ,chairZ){
    const veneer=canvasTexture(896,384,(g,w,h)=>{
      g.fillStyle='#948467';g.fillRect(0,0,w,h);
      for(let i=0;i<1550;i++){
        const x=range(-120,w),y=rnd()*h,len=range(12,210);
        g.strokeStyle=pick(['#5f4f3e23','#cbb68a30','#77674d28']);g.lineWidth=range(.4,1.1);
        g.beginPath();g.moveTo(x,y);g.bezierCurveTo(x+len*.25,y-1.4,x+len*.76,y+2.4,x+len,y+.7);g.stroke()
      }
      for(let i=0;i<22;i++)stain(g,rnd()*w,rnd()*h,range(15,81),range(7,34),.08);
      grain(g,w,h,5)
    });
    const wood=material('#dfd9ca',0,.93,{map:veneer,bumpMap:veneer,bumpScale:.00015});
    const ply=material('#85735b',0,.8),frame=material('#45524b',.32,.70);
    const ivory=material('#bcbcaf',.04,.71),trim=material('#8b8e81',.08,.7);
    const keyIvory=material('#bdbdb0',.025,.73),keyGrey=material('#8a9287',.02,.70);
    const blue=material('#485958',.04,.77);
    const top=rounded(desk,0,D.h-.019,0,D.w,D.d,.038,.018,ply);top.rotation.x=-Math.PI/2;
    // Отдельная верхняя поверхность с УФ-развёрткой на всю столешницу.
    const sheet=new T.Shape(),hw=D.w/2-.001,hd=D.d/2-.001,r=.018;
    sheet.moveTo(-hw+r,-hd);sheet.lineTo(hw-r,-hd);sheet.quadraticCurveTo(hw,-hd,hw,-hd+r);
    sheet.lineTo(hw,hd-r);sheet.quadraticCurveTo(hw,hd,hw-r,hd);sheet.lineTo(-hw+r,hd);
    sheet.quadraticCurveTo(-hw,hd,-hw,hd-r);sheet.lineTo(-hw,-hd+r);sheet.quadraticCurveTo(-hw,-hd,-hw+r,-hd);
    const sg=new T.ShapeGeometry(sheet),sp=sg.attributes.position;
    for(let i=0;i<sp.count;i++)sg.attributes.uv.setXY(i,sp.getX(i)/D.w+.5,sp.getY(i)/D.d+.5);
    obj(sg,wood,desk,0,D.h+.0006,0,false).rotation.x=-Math.PI/2;
    // Лёгкое контактное затемнение на самой столешнице, без ещё одной карты теней.
    const tableShadow=node(0,D.h-.0058,0,0,desk);
    contact(tableShadow,monX,monZ-.015,.49,.35);contact(tableShadow,monX,.223,.51,.20);
    contact(tableShadow,.293,.215,.14,.18);contact(tableShadow,.537,-.062,.24,.24);
    for(const z of [-1,1]){
      box(desk,0,D.h-.073,z*(D.d/2-.073),D.w-.10,.060,.029,frame);
      box(desk,0,D.h-.022,z*(D.d/2+.0005),D.w-.045,.003,.001,ply);
      for(const x of [-1,1]){
        const xx=x*(D.w/2-.071),zz=z*(D.d/2-.073);
        rounded(desk,xx,(D.h-.04)/2,zz,.039,D.h-.04,.039,.004,frame);
        box(desk,xx,.018,zz,.044,.035,.044,black);
        box(desk,xx,D.h-.066,zz,.055,.09,.044,frame)
      }
    }
    box(desk,0,.21,-D.d/2+.072,D.w-.15,.032,.032,frame);
    contact(desk,0,0,D.w*1.37,D.d*2.1);
    const drawer=node(.48,D.h-.115,-.007,0,desk);
    rounded(drawer,0,0,0,.42,.119,.53,.010,frame);
    rounded(drawer,0,0,.269,.416,.113,.016,.007,ply);
    tube(drawer,[[-.064,.011,.28],[-.059,.009,.307],[.060,.009,.307],[.066,.011,.28]],.005,steel,24);
    // CRT: задняя часть сужается к горловине трубки, лицевая рамка утоплена вокруг стекла.
    // Единое плавное основание: эллиптические кольца, скруглённый профиль и мягкая шейка.
    const foot=lathe(desk,'crt-foot-v15',[[0,.003],[.112,.003],[.145,.004],[.158,.008],[.168,.016],[.166,.024],[.157,.032],[.143,.036],[.118,.037],[0,.037]],trim,true,96);
    foot.position.set(monX,D.h,monZ-.015);foot.scale.z=.74;
    const neck=lathe(desk,'crt-neck-v15',[[0,.034],[.091,.034],[.099,.039],[.098,.049],[.087,.065],[.083,.078],[.094,.088],[0,.088]],ivory,true,96);
    neck.position.set(monX,D.h,monZ-.04);
    housing(desk,monX,monY,monZ,[
      [-.257,.265,.248,.035,.021],[-.247,.287,.265,.038,.019],[-.188,.336,.300,.042,.012],
      [-.055,.49,.393,.034],[-.017,.524,.411,.029],[.079,.532,.414,.028],
      [.100,.528,.41,.028],[.111,.517,.402,.028]],ivory);
    rounded(desk,monX,monY+.016,monZ+.114,.478,.343,.022,.022,trim);
    rounded(desk,monX,monY+.016,monZ+.127,.456,.318,.006,.016,black);
    // Векторный контур логотипа из предоставленного референса, без растрового файла.
    const legends=canvasTexture(512,92,(g,w,h)=>{
      g.fillStyle='#292c29';g.beginPath();
      for(const outline of [[[0.8785,0.256],[0.9094,0.5952],[0.9084,0.6131],[0.8476,0.6071]],[[0.2928,0.2738],[0.2988,0.244],[0.3964,0.2381],[0.4084,0.256],[0.4124,0.2976],[0.4124,0.7083],[0.4104,0.7321],[0.4044,0.756],[0.3078,0.7619],[0.2968,0.75],[0.2928,0.7262],[0.2908,0.6667],[0.2908,0.3274]],[[0.7002,0.0179],[0.7002,0.9881],[0.75,0.9881],[0.75,0.0179]],[[0.761,0.9821],[0.8147,0.9881],[0.8307,0.8155],[0.9263,0.8155],[0.9422,0.9881],[1.0,0.9881],[0.9104,0.0119],[0.8486,0.0179]],[[0.6783,0.0179],[0.6125,0.0179],[0.5279,0.4821],[0.5269,0.0179],[0.4781,0.0179],[0.4781,0.9881],[0.5269,0.9881],[0.5279,0.4821],[0.6175,0.9821],[0.6892,0.9881],[0.5896,0.4762]],[[0.0,0.0238],[0.001,0.9881],[0.0478,0.9881],[0.0488,0.25],[0.1454,0.9881],[0.2271,0.9881],[0.2271,0.0179],[0.1793,0.0179],[0.1783,0.7381],[0.0837,0.0179]],[[0.254,0.1071],[0.247,0.2321],[0.247,0.7679],[0.252,0.875],[0.2639,0.9524],[0.2749,0.9821],[0.2908,1.0],[0.4124,1.0],[0.4343,0.9702],[0.4492,0.8988],[0.4552,0.8274],[0.4572,0.75],[0.4572,0.2321],[0.4502,0.1071],[0.4412,0.0536],[0.4283,0.0179],[0.4104,0.0],[0.2938,0.0],[0.2699,0.0298],[0.2629,0.0536]]]){outline.forEach(([x,y],i)=>i?g.lineTo(12+x*(w-24),6+y*(h-12)):g.moveTo(12+x*(w-24),6+y*(h-12)));g.closePath()}
      g.fill('evenodd');
    });
    obj(new T.PlaneGeometry(.090,.0158),material('#fff',0,.85,{map:legends,transparent:true,alphaTest:.12,depthWrite:false}),desk,monX,monY-.171,monZ+.1125,false);
    rounded(desk,monX+.180,monY-.164,monZ+.114,.046,.017,.013,.006,trim);
    box(desk,monX+.137,monY-.165,monZ+.113,.009,.004,.005,M.diode,false);
    for(const sign of [-1,1])for(let j=0;j<14;j++){
      box(desk,monX+sign*.262,monY+.084,monZ+.064-j*.006,.005,.092,.0029,trim,false)
    }
    const keyboard=node(monX,D.h+.010,.223,-.025,desk);
    const kb=rounded(keyboard,0,.008,0,.476,.171,.019,.014,ivory);kb.rotation.x=-Math.PI/2;
    const recess=rounded(keyboard,0,.019,-.001,.454,.146,.007,.009,trim);recess.rotation.x=-Math.PI/2;
    const rows=[
      ['ESC','F1','F2','F3','F4','F5','F6','F7','F8','F9','F10','F11','F12','DEL'],
      ['~','1','2','3','4','5','6','7','8','9','0','−','+','⌫'],
      ['TAB','Q','W','E','R','T','Y','U','I','O','P','[',']'],
      ['CAPS','A','S','D','F','G','H','J','K','L',';',"'","↵"],
      ['SHIFT','Z','X','C','V','B','N','M',',','.','/','↑'],
      ['CTRL','ALT','SPACE','ALT','←','↓','→']
    ];
    const W=.446,H=.143;
    const lettering=canvasTexture(1024,320,(g,cw,ch)=>{
      g.fillStyle='#3f443e';g.textAlign='center';g.textBaseline='middle';
      rows.forEach((row,line)=>{
        const weights=row.map(k=>k==='SPACE'?6:k==='SHIFT'||k==='CAPS'||k==='TAB'||k==='↵'?1.65:1);
        let x=-W/2;const unit=W/weights.reduce((a,b)=>a+b,0),z=-H/2+(line+.5)*H/6;
        row.forEach((key,i)=>{
          const width=unit*weights[i],cx=x+width/2;x+=width;
          const body=rounded(keyboard,cx,.027,z,width-.0028,H/6-.0035,.011,.0037,
            key==='ESC'?blue:key.length>1&&key!=='SPACE'?keyGrey:keyIvory);
          body.rotation.x=-Math.PI/2;
          if(key!=='SPACE'){g.font=(key.length>2?'13':'17')+'px Arial';g.fillText(key,(cx/W+.5)*cw,(z/H+.5)*ch,width/W*cw-3)}
        })
      })
    });
    const textMat=material('#fff',0,.88,{map:lettering,transparent:true,depthWrite:false});
    obj(new T.PlaneGeometry(W,H),textMat,keyboard,0,.0333,0,false).rotation.x=-Math.PI/2;
    const cablePort=node(.225,D.h,-.305,0,desk);
    cyl(cablePort,0,.001,0,.023,.003,trim);cyl(cablePort,0,.0027,0,.016,.002,black);
    tube(desk,[[monX+.12,D.h+.031,.15],[monX+.16,D.h+.009,.11],[.155,D.h+.006,-.085],
      [.148,D.h+.005,-.223],[.202,D.h+.008,-.287],[.219,D.h+.010,-.302],[.219,D.h+.002,-.305]],.003,black,40);
    // Проводная мышь на тканевой подложке, отдельное колесо и шов между клавишами.
    rounded(desk,.302,D.h+.003,.193,.168,.185,.004,.009,blue).rotation.x=-Math.PI/2;
    const mouse=node(.293,D.h+.005,.215,-.073,desk);
    const polymer=material('#aaa99b',.025,.61),rim=material('#555954',.04,.78);
    // Поперечные арки: передняя часть низкая, задняя приподнята под ладонь.
    function shellPoint(u,a){
      const span=Math.sin(Math.PI*u);
      const width=.0355*span*(.90+.22*u);
      return [Math.cos(a)*width+.0018*span*(u-.25),
        .007+Math.sin(a)*span*(.026+.012*u),.0015-.0575*Math.cos(Math.PI*u)]
    }
    function shellPatch(start,end,left,right,mat,sink=0){
      const v=[],normals=[],ix=[],rows=34,cols=22;
      for(let i=0;i<=rows;i++)for(let j=0;j<=cols;j++){
        const u=start+(end-start)*i/rows,a=left+(right-left)*j/cols,[x,y,z]=shellPoint(u,a);
        const q=T.MathUtils.clamp(u,.001,.999);
        const across=new T.Vector3(...shellPoint(q,a+.001)).sub(new T.Vector3(...shellPoint(q,a-.001)));
        const along=new T.Vector3(...shellPoint(q+.0005,a)).sub(new T.Vector3(...shellPoint(q-.0005,a)));
        normals.push(...across.cross(along).normalize().toArray());
        v.push(x,y+sink,z);
        const k=i*(cols+1)+j;
        if(i&&j)ix.push(k-cols-2,k-cols-1,k-1,k-cols-1,k,k-1)
      }
      const geo=new T.BufferGeometry();geo.setAttribute('position',new T.Float32BufferAttribute(v,3));
      geo.setAttribute('normal',new T.Float32BufferAttribute(normals,3));geo.setIndex(ix);return obj(geo,mat,mouse,0,0,0)
    }
    // Нижняя половина повторяет периметр купола и замыкает его до коврика.
    const outline=[];for(let j=0;j<96;j++){
      const u=j<48?j/48:(96-j)/48;outline.push(shellPoint(u,j<48?0:Math.PI))
    }
    const verts=[],faces=[];
    for(const [row,[scale,y]] of [[.90,.0005],[.965,.0018],[.995,.0046],[1,.007]].entries()){
      outline.forEach(([x,_,z],i)=>{
        verts.push(x*scale,y,z*scale);const n=outline.length,next=(i+1)%n;
        if(row)faces.push((row-1)*n+i,row*n+i,row*n+next,(row-1)*n+i,row*n+next,(row-1)*n+next)
      })
    }
    const tray=new T.BufferGeometry();tray.setAttribute('position',new T.Float32BufferAttribute(verts,3));
    tray.setIndex(faces);tray.computeVertexNormals();obj(tray,rim,mouse,0,0,0);
    shellPatch(0,1,0,Math.PI,rim,-.0012).scale.set(.997,1,.997);
    shellPatch(.002,.528,0,Math.PI/2-.018,polymer);
    shellPatch(.002,.528,Math.PI/2+.018,Math.PI,polymer);
    shellPatch(.537,.999,0,Math.PI,polymer);
    const wheelAt=shellPoint(.315,Math.PI/2);
    const slot=rounded(mouse,wheelAt[0],wheelAt[1]+.0006,wheelAt[2],.0098,.024,.002,.004,black);
    slot.rotation.x=-Math.PI/2-.23;
    const tread=new T.CylinderGeometry(.0083,.0083,.0064,72),wp=tread.attributes.position;
    for(let i=0;i<wp.count;i++){
      const x=wp.getX(i),z=wp.getZ(i),a=Math.atan2(z,x);
      const relief=1+.045*Math.cos(24*a);wp.setXYZ(i,x*relief,wp.getY(i),z*relief)
    }
    tread.computeVertexNormals();
    obj(tread,black,mouse,wheelAt[0],wheelAt[1]-.003,wheelAt[2]).rotation.z=Math.PI/2;
    const boot=obj(new T.CylinderGeometry(.0024,.0045,.016,24),rim,mouse,0,.008,-.059);
    boot.rotation.x=-Math.PI/2;
    const endPort=mouse.worldToLocal(desk.localToWorld(new T.Vector3(.231,D.h+.002,-.305)));
    tube(mouse,[[0,.008,-.066],[.002,.006,-.077],[.019,.001,-.105],[.061,-.002,-.166],
      [.075,-.001,-.214],[.050,0,-.303],[-.013,0,-.425],
      [endPort.x+.008,endPort.y+.007,endPort.z+.02],[endPort.x,endPort.y+.007,endPort.z],endPort.toArray()],.0025,black,40);
    const tower=node(-D.w*.35,.02,-.025,0,desk);
    rounded(tower,0,.25,0,.214,.48,.394,.012,black);
    for(let i=0;i<9;i++)rounded(tower,0,.112+i*.013,.198,.158,.004,.004,.001,frame);
    rounded(tower,0,.409,.197,.168,.032,.008,.006,frame);box(tower,0,.41,.203,.139,.003,.003,black);
    cyl(tower,.065,.335,.202,.011,.006,trim).rotation.x=Math.PI/2;
    box(tower,.04,.334,.204,.008,.003,.003,M.diode);
    // Кабель: от задней горловины CRT по столешнице и за её кромкой к задней панели ПК.
    const cableX=-D.w*.35,cableZ=-.025-.197;
    tube(desk,[[monX,monY-.037,monZ-.258],[monX+.025,D.h+.12,-.38],
      [.09,D.h+.025,-.407],[.18,D.h+.005,-.415],[.20,.63,-.425],[.15,.28,-.425],
      [.02,.064,-.421],[-.23,.042,-.407],[-.43,.067,-.381],[cableX,.15,-.34],[cableX,.24,cableZ-.007]],.006,black,80);
    rounded(desk,cableX,.24,cableZ-.006,.025,.019,.019,.003,black);
    const seat=node(0,0,chairZ,0,desk);
    const weave=canvasTexture(128,128,(g,w,h)=>{
      const im=g.createImageData(w,h);
      const warpTone=Array.from({length:32},()=>range(-8,8));
      const weftTone=Array.from({length:43},()=>range(-7,7));
      for(let y=0;y<h;y++)for(let x=0;x<w;x++){
        const warp=(Math.floor(x/4)+Math.floor(y/3))%2===0;
        const thread=warp?Math.sin((x%4+.5)*Math.PI/4):Math.sin((y%3+.5)*Math.PI/3);
        const yarn=warp?warpTone[Math.floor(x/4)]:weftTone[Math.floor(y/3)];
        const shade=Math.round((thread-.6)*41+yarn+(rnd()-.5)*14),i=(y*w+x)*4;
        im.data.set([128+shade,63+shade*.62,78+shade*.73,255],i)
      }
      g.putImageData(im,0,0)
    });
    weave.wrapS=weave.wrapT=T.RepeatWrapping;weave.repeat.set(7.5,7.5);
    const cloth=material('#fff',0,.99,{map:weave,bumpMap:weave,bumpScale:.00032});
    const chairFrame=material('#513b40',.21,.73);
    const piping=material('#874554',0,.96);
    function welt(panel,w,h,d,r){
      const a=w/2-.004,b=h/2-.004,shape=new T.Shape();
      shape.moveTo(a-r,b);shape.lineTo(-a+r,b);shape.quadraticCurveTo(-a,b,-a,b-r);
      shape.lineTo(-a,-b+r);shape.quadraticCurveTo(-a,-b,-a+r,-b);shape.lineTo(a-r,-b);
      shape.quadraticCurveTo(a,-b,a,-b+r);shape.lineTo(a,b-r);shape.quadraticCurveTo(a,b,a-r,b);
      const path=shape.getSpacedPoints(144).slice(0,-1).map(p=>new T.Vector3(p.x,p.y,d/2-.004));
      obj(new T.TubeGeometry(new T.CatmullRomCurve3(path,true),144,.0018,8,true),piping,panel,0,0,0)
    }
    const pad=rounded(seat,0,.493,0,.448,.421,.054,.042,cloth);pad.rotation.x=-Math.PI/2;
    welt(pad,.448,.421,.054,.040);
    const back=rounded(seat,0,.784,.202,.411,.228,.045,.038,cloth);back.rotation.x=.09;welt(back,.411,.228,.045,.037);
    for(const x of [-.155,.155]){
      // Крепёж полностью ниже нижней плоскости подушки (0.466 м).
      box(seat,x,.453,0,.034,.022,.314,chairFrame);
      for(const dir of [-1,1]){
        const foot=[x*1.08,.013,dir*.177],socket=[x,.453,dir*.132];
        bar(seat,foot,socket,.011,chairFrame);cyl(seat,foot[0],.014,foot[2],.013,.026,rim)
      }
      tube(seat,[[x,.448,.129],[x,.448,.183],[x,.46,.213],[x,.50,.222],[x,.71,.230],[x,.80,.222]],.0095,chairFrame,36)
    }
    box(seat,0,.446,-.13,.322,.02,.026,chairFrame);contact(seat,0,0,.74,.72);
    const lamp=node(.537,D.h,-.062,0,desk),enamel=material('#48554b',.31,.40);
    const nickel=material('#868b80',.53,.40),lining=material('#d5d0bb',.09,.66,{side:T.DoubleSide});
    lathe(lamp,'lamp-foot',[[.001,.002],[.082,.002],[.099,.005],[.103,.011],[.102,.017],
      [.095,.022],[.074,.031],[.042,.037],[.027,.039],[0,.039]],enamel,true);
    lathe(lamp,'lamp-felt',[[.001,.001],[.096,.001],[.099,.004],[.096,.007]],black);
    const lower=[.006,.072,.002],elbow=[.084,.296,.002],hinge=[-.092,.492,.034];
    function hingePin([x,y,z],r,width){
      const pin=obj(new T.CylinderGeometry(r,r,width,36),enamel,lamp,x,y,z);pin.rotation.x=Math.PI/2;
      for(const side of [-1,1]){
        const cz=z+side*(width/2+.002);
        const washer=obj(new T.CylinderGeometry(r*.70,r*.70,.004,32),nickel,lamp,x,y,cz);
        washer.rotation.x=Math.PI/2;
        box(lamp,x,y,cz+side*.0022,r*.6,.0015,.001,black).rotation.z=-.55
      }
    }
    for(const side of [-1,1]){
      const z=side*.021;
      rounded(lamp,lower[0],.050,z,.036,.041,.008,.006,enamel);
      for(const [a,b] of [[lower,elbow],[elbow,hinge]]){
        const arm=rounded(lamp,(a[0]+b[0])/2,(a[1]+b[1])/2,(a[2]+b[2])/2+z,
          .016,Math.hypot(b[0]-a[0],b[1]-a[1],b[2]-a[2]),.008,.004,enamel);
        arm.quaternion.setFromUnitVectors(new T.Vector3(0,1,0),new T.Vector3(...b).sub(new T.Vector3(...a)).normalize())
      }
    }
    hingePin(lower,.020,.057);hingePin(elbow,.023,.058);hingePin(hinge,.017,.058);
    const spring=[];for(let i=0;i<=90;i++){
      const t=i/90;spring.push([.013+.060*t+.005*Math.cos(t*TAU*9),.096+.165*t,.016+.005*Math.sin(t*TAU*9)])
    }
    tube(lamp,spring,.0016,nickel,100);
    const head=node(...hinge,0,lamp),axis=new T.Vector3(-.20,-.53,.14).normalize();
    head.quaternion.setFromUnitVectors(new T.Vector3(0,-1,0),axis);
    cyl(head,0,-.026,0,.017,.052,nickel);
    lathe(head,'lamp-vent-collar',[[.014,-.078],[.031,-.076],[.032,-.063],[.024,-.050],[.021,-.042]],enamel);
    for(let j=0;j<10;j++){
      const a=j*TAU/10,gap=box(head,.0318*Math.cos(a),-.069,.0318*Math.sin(a),.0012,.006,.007,black,false);
      gap.rotation.y=-a
    }
    lathe(head,'lamp-shade',[[.103,-.174],[.110,-.175],[.113,-.172],[.112,-.168],[.105,-.161],
      [.080,-.136],[.054,-.109],[.041,-.091],[.031,-.080],[.021,-.077]],enamel,true);
    lathe(head,'lamp-lining',[[.024,-.081],[.045,-.101],[.071,-.132],[.100,-.160],[.109,-.171],[.104,-.174]],lining,true);
    cyl(head,0,-.102,0,.019,.027,ivory);
    const bulb=obj(geometry('lamp-bulb',()=>new T.SphereGeometry(1,32,18)),M.lamp,head,0,-.131,0,false);
    bulb.scale.set(.024,.032,.024);M.lamp.color.multiplyScalar(.42);
    const pool=new T.SpotLight(C.light.lamp,C.light.desk,1.85,.94,.82,2);
    head.add(pool);pool.position.y=-.176;pool.target=node(0,-.72,0,0,head);
    const bulbBase=M.lamp.color.clone();deskLamp={light:pool,setBulb(factor){M.lamp.color.copy(bulbBase).multiplyScalar(Math.min(2,Math.sqrt(factor)));invalidate()}};
    // Рассеянный свет кинескопа направлен от стекла к посетителю, а не прямо в столешницу.
    const screenFill=new T.SpotLight(0xcde3cf,C.light.monitor,2.2,1.12,.95,2);
    desk.add(screenFill);screenFill.position.set(monX,monY+.016,monZ+.19);
    screenFill.target=node(monX,monY-.17,monZ+.95,0,desk);
    const screenBounce=new T.PointLight(0xc1d1b9,C.light.monitor*.065,.9,2);
    desk.add(screenBounce);screenBounce.position.set(monX,monY-.06,monZ+.43);
    // Кабель-канал и накладная двойная розетка примыкают к стене за рабочим столом.
    const wall=node(half-.025,.79,4.98,-Math.PI/2);
    box(wall,.59,.015,.001,1.08,.030,.018,ivory);
    rounded(wall,0,0,.018,.13,.079,.043,.013,ivory);
    for(const x of [-.03,.03]){
      const ring=lathe(wall,'socket-rounded-rim',[[0,-.002],[.020,-.002],[.025,-.001],[.026,.001],[.024,.003],[.021,.004],[.019,.002]],trim,false,40);ring.position.set(x,0,.041);ring.rotation.x=Math.PI/2;
      for(const side of [-1,1])cyl(wall,x+side*.008,.002,.044,.003,.003,black).rotation.x=Math.PI/2
    }
  }
  function entranceDoor(){
    const w=R.entranceWidth,h=2.10,d=.032;
    const door=node(0,h/2,R.length/2-.016,Math.PI);
    const laminate=canvasTexture(384,640,(g,w,h)=>{
      const im=g.createImageData(w,h);let s=0xD00A;
      const r=()=>{s=(Math.imul(s,1664525)+1013904223)>>>0;return s/4294967296};
      const streaks=Array.from({length:w},()=>r()*5-2.5);
      for(let y=0;y<h;y++)for(let x=0;x<w;x++){
        const n=streaks[x]+Math.sin(x*.062+y*.005)*1.5+(r()-.5)*7,i=(y*w+x)*4;
        im.data.set([34+n,34+n,32+n,255],i);
      }g.putImageData(im,0,0);
    });
    const leaf=material('#fff',0,.86,{map:laminate,bumpMap:laminate,bumpScale:.00018});
    const frame=material('#30312e',.08,.79),hardware=material('#777971',.28,.48),dark=material('#292b29',.1,.8);
    const pivot=node(-w/2+.026,0,0,0,door);excluded.add(pivot);
    const movingLeaf=node(w/2-.026,0,0,0,pivot);
    box(movingLeaf,0,0,0,w-.052,h-.034,d,leaf,true);
    for(const s of [-1,1])box(door,s*(w/2-.012),0,.012,.026,h,.055,frame);
    box(door,0,h/2-.012,.012,w,.026,.055,frame);
    const hx=.46,hy=1.01-h/2;
    rounded(movingLeaf,hx,hy-.015,.025,.049,.143,.015,.012,hardware);
    cyl(movingLeaf,hx,hy,.044,.018,.027,hardware).rotation.x=Math.PI/2;
    tube(movingLeaf,[[hx,hy,.045],[hx,hy,.071],[hx-.012,hy,.081],[hx-.055,hy-.002,.081],[hx-.113,hy-.006,.078]],.011,hardware,32);
    obj(new T.SphereGeometry(.011,16,10),hardware,movingLeaf,hx-.113,hy-.006,.078);
    rounded(movingLeaf,hx,hy-.055,.035,.012,.023,.003,.003,dark);
    for(const y of [-.75,0,.75]){
      const x=-w/2+.028;
      rounded(door,x+.015,y,.024,.044,.077,.005,.004,frame);
      for(let j=0;j<3;j++)obj(geometry('door-hinge-barrel',()=>new T.CylinderGeometry(.009,.009,.023,24)),hardware,door,x-.013,y+(j-1)*.025,.038);
    }
    return pivot;
  }
  function poster(a){
    const {x,y,z,w,h,angle,rotation,opacity,url,style}=a,g=node(x,y,z,angle);
    // Воспроизводимый индивидуальный перекос, не меняющий остальные процедурные объекты.
    let hsh=0x811c9dc5;for(const c of a.id)hsh=Math.imul(hsh^c.charCodeAt(0),0x01000193)>>>0;
    const tilt=a.id==='aboveBin'?0:((hsh%1001)/1000-.5)*.105;
    g.rotateZ(rotation+tilt);excluded.add(g);
    const mat=prints[style].clone();mat.side=T.DoubleSide;mat.transparent=opacity<1;mat.opacity=opacity;
    const geo=new T.PlaneGeometry(w,h,12,16),pos=geo.attributes.position;
    for(let i=0;i<pos.count;i++){
      const u=pos.getX(i)/w+.5,v=pos.getY(i)/h+.5;
      pos.setZ(i,.0015+.019*u**10*(1-v)**7+.008*(1-u)**8*v**6+.001*Math.sin(u*21+v*9)*Math.sin(v*Math.PI))
    }
    geo.computeVertexNormals();obj(geo,mat,g,0,0,0,false);
    if(a.id==='aboveBin')for(const s of [-1,1])box(g,s*(w*.5-.035),h*.5-.018,.011,.068,.026,.001,M.paper,false).rotation.z=s*.15;
    loadAsset(url,t=>{const factor=(t.image.width/t.image.height)/(w/h);g.scale.set(Math.min(1,factor),Math.min(1,1/factor),1);mat.transparent=true;mat.depthWrite=false;mat.map=t;mat.needsUpdate=true})
  }
  function tag(g,w,h,a){
    const n=Array.from(a.id).reduce((v,c)=>v+c.charCodeAt(0),0),ink=a.parent==='bin'?'#c4c2ad':'#44463e';
    g.save();g.fillStyle=ink;
    if(a.id==='binMain'){
      g.translate(w*.045,h*.68);g.rotate(-.025);g.font='italic bold 68px Arial';g.fillText('НЕ ВЕРЬ МАШИНАМ',0,0,w*.92);
      stroke(g,[[-2,-5],[40,-34],[91,-53]],'#282d27',8)
    }else{
      const marks=[[[1,53],[13,11],[29,2],[35,15],[30,47],[21,58],[13,51],[17,31],[30,20]],
        [[-4,54],[20,6],[10,48],[30,18],[25,49],[51,1],[34,57]],
        [[-5,41],[31,1],[44,9],[13,28],[32,32],[35,45],[8,57],[-1,52]],
        [[-3,55],[21,4],[36,3],[38,17],[11,36],[36,55],[53,49]],
        [[0,43],[21,8],[37,4],[10,38],[35,28],[21,50],[45,46]]];
      g.translate(.055*w,.15*h);g.scale(w/211,h/82);g.transform(1,-.046,-.14,1,0,0);
      g.lineCap='round';g.lineJoin='round';
      for(let i=0;i<4;i++){g.save();g.translate(7+i*41,i%2*4);stroke(g,marks[(n+i*(n%3+1))%5],ink,3.1+(n+i)%3*.56);g.restore()}
      stroke(g,[[3,65],[59,59],[138,54],[188,49],[158,65]],ink,2.7)
    }
    g.restore()
  }
  function divider(){
    const l=R.holeX-R.holeWidth/2,r=l+R.holeWidth,h=R.holeHeight,sh=new T.Shape();
    // Небольшой нахлёст на пол и примыкающие стены, но не на сам лаз.
    sh.moveTo(-half-.015,-.06);sh.lineTo(l,-.06);sh.lineTo(l,0);
    for(let j=1;j<=11;j++)sh.lineTo(l+(j===11?0:range(-.023,.01)),h*j/11);
    for(let j=1;j<=22;j++)sh.lineTo(l+(r-l)*j/22,h+(j===22?0:range(-.013,.024)));
    for(let j=10;j>=0;j--)sh.lineTo(r+(j?range(-.01,.022):0),h*j/11);
    sh.lineTo(r,-.06);sh.lineTo(half+.015,-.06);sh.lineTo(half+.015,R.height+.025);sh.lineTo(-half-.015,R.height+.025);sh.closePath();
    const geo=new T.ExtrudeGeometry(sh,{depth:R.wallDepth,bevelEnabled:false}),pos=geo.attributes.position,n=geo.attributes.normal,uv=geo.attributes.uv;
    const raw=canvasTexture(384,384,(g,w,h)=>paintedWall(g,w,h,.68,.68,17,'raw'));
    raw.wrapS=raw.wrapT=T.RepeatWrapping;
    // Сохраняем RNG-позицию остальных объектов, не рисуя старую текстуру.
    for(let i=0;i<39268;i++)rnd();
    geo.clearGroups();let start=0,prev=-1;
    for(let i=0;i<pos.count;i+=3){
      const id=n.getZ(i)>.9?0:n.getZ(i)<-.9?1:2;
      if(i&&id!==prev){geo.addGroup(start,i-start,prev);start=i}prev=id;
      // На боковой грани ось U идёт вдоль её касательной, V — по толщине стены.
      // Одинаковый масштаб в метрах по обеим осям, без вытягивания на весь лаз.
      const nx=n.getX(i),ny=n.getY(i);
      for(let j=i;j<i+3;j++)uv.setXY(j,id===2?(-ny*pos.getX(j)+nx*pos.getY(j))/.68:(pos.getX(j)+half)/R.width,id===2?pos.getZ(j)/.68:pos.getY(j)/R.height)
    }
    geo.addGroup(start,pos.count-start,prev);obj(geo,[M.concrete,M.white,material('#fff',0,.95,{map:raw,bumpMap:raw,bumpScale:.003})],scene,0,0,hallWall,true)
  }
  function fence(){
    const cx=R.fenceOpeningX,h=R.fenceOpeningHeight,w=R.fenceOpeningWidth,z=R.fenceZ;
    // Контур выреза, затем разогнутые кромки. Координаты привязаны к доступной траектории прохода.
    const cut=[[-.47,-.12],[-.53,.17],[-.42,.33],[-.59,.50],[-.51,.66],[-.43,.76],
      [-.42,.91],[-.24,.94],[-.10,1.10],[.06,1.015],[.20,1.035],[.25,.91],[.42,.88],
      [.37,.73],[.53,.64],[.41,.48],[.49,.38],[.38,.23],[.47,.06],[.44,-.12]]
      .map(([x,y])=>({x:cx+x*w,y:y*h}));
    function inside(x,y){
      let hit=false;
      for(let i=0,j=cut.length-1;i<cut.length;j=i++){
        const a=cut[i],b=cut[j];if((a.y>y)!==(b.y>y)&&x<(b.x-a.x)*(y-a.y)/(b.y-a.y)+a.x)hit=!hit
      }
      return hit
    }
    const vertices=[],normals=[],indices=[],sides=8,r=F.wireRadius;
    function addStrand(left,right,slope,intercept,dir,k,cutLeft,cutRight){
      const steps=Math.max(2,Math.ceil((right-left)/(F.wirePitch*.43)));
      const phase=Math.sin(k*12.381+dir*4.7),points=[];
      for(let j=0;j<=steps;j++){
        const x=left+(right-left)*j/steps,y=slope*x+intercept;
        const t=Math.max(cutLeft?1-(x-left)/.23:0,cutRight?1-(right-x)/.23:0,0);
        const bend=t*t;
        const away=T.MathUtils.clamp((x-cx)/(w*.34),-1,1);
        points.push(new T.Vector3(x+away*bend*(.036+.024*phase),
          y+bend*(y>h*.82?.036+.032*phase:.009*phase),
          z+dir*F.wireWeave*Math.cos(TAU*x/F.wirePitch)+bend*(.044+.083*phase)))
      }
      const base=vertices.length/3;
      for(let j=0;j<points.length;j++){
        const point=points[j],axis=points[Math.min(steps,j+1)].clone().sub(points[Math.max(0,j-1)]).normalize();
        const normal=new T.Vector3(-axis.y,axis.x,0).normalize(),cross=new T.Vector3().crossVectors(axis,normal);
        for(let s=0;s<sides;s++){
          const a=TAU*s/sides,dx=normal.x*Math.cos(a)+cross.x*Math.sin(a),
            dy=normal.y*Math.cos(a)+cross.y*Math.sin(a),dz=normal.z*Math.cos(a)+cross.z*Math.sin(a);
          vertices.push(point.x+r*dx,point.y+r*dy,point.z+r*dz);normals.push(dx,dy,dz);
          if(j<steps){const u=base+j*sides+s,v=base+j*sides+(s+1)%sides;indices.push(u,v,u+sides,v,v+sides,u+sides)}
        }
      }
      // Заглушки только у перерезанных концов, без дополнительных пересекающихся прутьев.
      for(const [cap,j] of [[cutLeft,0],[cutRight,steps]])if(cap){
        for(let s=1;s<sides-1;s++){const i=base+j*sides;
          if(j===0)indices.push(i,i+s+1,i+s);else indices.push(i,i+s,i+s+1)}
      }
    }
    for(const dir of [-1,1]){
      const slope=dir*F.wireRise/F.wirePitch,max=R.height-.10,min=.035;
      for(let k=Math.floor((min-Math.abs(slope)*half)/F.wireRise);k<=Math.ceil((max+Math.abs(slope)*half)/F.wireRise);k++){
        const b=k*F.wireRise,a=(min-b)/slope,e=(max-b)/slope;
        const lo=Math.max(-half,Math.min(a,e)),hi=Math.min(half,Math.max(a,e));if(hi-lo<.001)continue;
        const cuts=[lo,hi];
        if(lo<cx+w*.7&&hi>cx-w*.7)for(let i=0;i<cut.length;i++){
          const p=cut[i],q=cut[(i+1)%cut.length],dx=q.x-p.x,dy=q.y-p.y,den=dy-slope*dx;
          if(Math.abs(den)<1e-8)continue;
          const t=(slope*p.x+b-p.y)/den,x=p.x+t*dx;
          if(t>=0&&t<1&&x>lo&&x<hi)cuts.push(x)
        }
        cuts.sort((a,b)=>a-b);
        for(let i=1;i<cuts.length;i++){
          const left=cuts[i-1],right=cuts[i],mid=(left+right)/2;
          if(right-left>.001&&!inside(mid,slope*mid+b))addStrand(left,right,slope,b,dir,k,i>1,i<cuts.length-1)
        }
      }
    }
    const geo=new T.BufferGeometry();geo.setAttribute('position',new T.Float32BufferAttribute(vertices,3));
    geo.setAttribute('normal',new T.Float32BufferAttribute(normals,3));geo.setIndex(indices);
    M.wire.roughness=.78;M.wire.metalness=.26;M.wire.color.set('#73796e');
    const mesh=obj(geo,M.wire,scene,0,0,0,false);mesh.receiveShadow=false;
    const rightPost=cx+w*.5+.46;
    for(const x of [-half+.03,rightPost,.05,2.13,half-.03]){
      cyl(scene,x,R.height/2,z,.025,R.height,M.iron);
      for(const y of [.38,1.72,2.79])cyl(scene,x,y,z,.030,.018,steel)
    }
    bar(scene,[-half,R.height-.09,z],[half,R.height-.09,z],.025,M.iron);
    bar(scene,[rightPost,.061,z],[half,.061,z],.014,M.iron)
  }
  function container(p,B){
    contact(p,0,0,B.w*1.43,B.d*1.72);
    // Мягкий отражённый свет со стороны входной стены проявляет маркировку на теневой стороне.
    const bounce=new T.PointLight(0xd7c7a8,.25,2.65,2);p.add(bounce);bounce.position.set(-.12,.95,1.70);
    const map=canvasTexture(512,384,(g,w,h)=>{
      g.fillStyle='#596256';g.fillRect(0,0,w,h);
      for(let i=0;i<120;i++)stain(g,rnd()*w,range(.25,1)*h,range(5,72),range(4,42),range(.04,.14));
      for(let i=0;i<140;i++){const x=rnd()*w,y=rnd()*h;stroke(g,[[x,y],[x+range(3,17),y-2]],pick(['#788073','#454c42','#929180']),range(.4,1.5))}grain(g,w,h,6)
    });
    const shell=material('#fff',.18,.81,{map,side:T.DoubleSide});
    const verts=[],uv=[],indices=[],n=52;
    // Полый корпус, конусность у днища и двойной завальцованный верхний кант.
    const levels=[[.18,.86,.80],[.23,.89,.86],[.53,1,1],[B.h-.16,1,1],[B.h-.14,1.024,1.025],[B.h-.106,1.024,1.025],[B.h-.10,.98,.97],[B.h-.21,.98,.97]];
    levels.forEach(([y,sw,sd],k)=>{
      const r=.081,arc=Math.PI*r/2,flatX=B.w*sw-2*r,flatZ=B.d*sd-2*r;
      const offsets=[0,arc+flatX,2*arc+flatX+flatZ,3*arc+2*flatX+flatZ];
      const perimeter=4*arc+2*(flatX+flatZ);
      for(let j=0;j<=n;j++){
        const c=Math.floor(j%n/13),fraction=(j%13)/12,t=(c+fraction)*Math.PI/2;
        verts.push(Math.cos(t)*r+([1,2].includes(c)?-1:1)*(B.w*.5*sw-r),y,Math.sin(t)*r+(c<2?1:-1)*(B.d*.5*sd-r));
        uv.push(j===n?1:(offsets[c]+fraction*arc)/perimeter,y/B.h);
        if(k&&j){const v=k*(n+1)+j;indices.push(v-n-2,v-1,v,v-n-2,v,v-n-1)}
      }
    });
    const geo=new T.BufferGeometry();geo.setAttribute('position',new T.Float32BufferAttribute(verts,3));geo.setAttribute('uv',new T.Float32BufferAttribute(uv,2));geo.setIndex(indices);geo.computeVertexNormals();obj(geo,shell,p,0,0,0);
    for(const s of [-1,1]){
      const leaf=node(s*(B.w*.25+.002),B.h-.078,0,0,p);
      const lidSurface=material('#414b40',.14,.70);
      const lid=housing(leaf,0,0,0,[[-.019,B.w*.5-.004,B.d+.039,.044],
        [-.009,B.w*.5+.002,B.d+.05,.045],[.017,B.w*.5+.002,B.d+.05,.045],
        [.027,B.w*.5-.015,B.d+.034,.042],[.049,B.w*.5-.108,B.d-.056,.052]],lidSurface);
      lid.rotation.x=-Math.PI/2;
      for(let i=-1;i<=1;i++){
        const rib=rounded(leaf,i*.19,.052,-.006,.052,B.d*.74,.015,.024,lidSurface);
        rib.rotation.x=-Math.PI/2
      }
      const f=B.d/2+.027;
      tube(p,[[s*.49,B.h-.11,f],[s*.49,B.h-.15,f+.021],[s*.31,B.h-.15,f+.021],[s*.31,B.h-.11,f]],.013,metal);
      const hinge=cyl(p,s*.59,B.h-.105,-B.d*.5,.026,.19,steel);hinge.rotation.z=Math.PI/2;
      for(const sz of [-1,1]){
        const x=s*(B.w/2-.13),z=sz*(B.d/2-.12);box(p,x,.194,z,.12,.025,.12,metal);
        for(const offset of [-.044,.044])box(p,x+offset,.143,z,.015,.105,.08,metal);
        const tire=lathe(p,'bin-tire-rounded',[[.039,-.0365],[.074,-.0365],[.085,-.034],[.091,-.026],[.094,-.014],[.094,.014],[.091,.026],[.085,.034],[.074,.0365],[.039,.0365],[.039,-.0365]],M.rubber,false,48);
        tire.position.set(x,.097,z);tire.rotation.z=Math.PI/2;
        const hub=lathe(p,'bin-hub-rounded',[[0,-.0495],[.032,-.0495],[.040,-.044],[.040,.044],[.032,.0495],[0,.0495]],steel,false,40);
        hub.position.set(x,.097,z);hub.rotation.z=Math.PI/2;
        rounded(p,s*(B.w/2-.09),.846,sz*(B.d*.5-.001),.048,.63,.023,.011,shell)
      }
    }
  }
  function debris(){
    const pcb=['#475844','#69523c','#405b4b'].map(c=>material(c,.13,.83)),copper=material('#bc955e',.32,.65);
    const sh=new T.Shape();[[-.071,-.04],[.052,-.04],[.073,-.025],[.068,.009],[.046,.006],[.037,.027],[.017,.017],[-.011,.049],[-.071,.046]].forEach(([x,y],i)=>i?sh.lineTo(x,y):sh.moveTo(x,y));sh.closePath();
    const board=new T.ExtrudeGeometry(sh,{depth:.0025,bevelEnabled:false});board.rotateX(-Math.PI/2);
    const traces=new T.PlaneGeometry(.104,.060);traces.rotateX(-Math.PI/2);
    const ink=material('#fff',.17,.7,{transparent:true,alphaTest:.3,map:canvasTexture(256,160,(g,w,h)=>{
      for(let j=0;j<12;j++){
        const u=6+j*8;stroke(g,[[u,130],[u,82],[u+28,54],[u+100,54],[u+117,36],[u+117,12]],'#bc9b61',2);
        g.fillStyle='#d3b986';g.fillRect(u-2,124,6,10)
      }
    })});
    for(let i=0;i<47;i++){
      const aisle=i<16,bin=i<32;
      const x=aisle?range(-half+.15,half-.15):bin?C.bin.x+range(-1.4,1.15):(i%2?1:-1)*(half-range(.15,.70));
      const z=aisle?aisleZ+range(-.19,.2):bin?C.bin.z+range(-.82,.88):range(R.fenceZ+.16,R.length/2-.20);
      const g=node(x,.008,z,rnd()*TAU);g.scale.setScalar(range(.73,1.23));
      switch(i%5){
        case 0:case 1:
          obj(board,pcb[i%3],g,0,0,0,false);obj(traces,ink,g,-.011,.003,.001,false);
          box(g,-.024,.009,.009,.036,.012,.024,black,false);
          for(const s of [-1,1])for(let j=0;j<5;j++)box(g,-.039+j*.007,.005,.009+s*.015,.002,.003,.007,copper,false);
          break;
        case 2:
          rounded(g,0,.008,0,.029,.014,.054,.003,M.black);box(g,0,.008,.036,.019,.008,.023,M.steel,false);
          for(const s of [-1,1])box(g,s*.004,.0123,.036,.003,.0006,.004,black,false);
          break;
        case 3:
          box(g,0,.007,0,.034,.012,.029,M.lid,false).rotation.y=.28;
          box(g,.026,.004,.013,.017,.006,.012,M.black,false);break;
        default:
          tube(g,[[-.031,.003,.028],[-.021,.004,.002],[-.007,.006,-.012],[.019,.004,-.026],[.043,.003,-.030]],.0027,M.rubber,18);bar(g,[.043,.003,-.030],[.055,.003,-.031],.0015,copper)
      }
    }
  }
  const fiber=canvasTexture(384,256,(g,w,h)=>{
    const grad=g.createLinearGradient(0,0,0,h);
    for(const [stop,c] of [[0,'#706c62'],[.24,'#a39e91'],[.69,'#c0bbab'],[1,'#807d70']])grad.addColorStop(stop,c);
    g.fillStyle=grad;g.fillRect(0,0,w,h);
    for(let i=0;i<11000;i++){const x=rnd()*w,y=rnd()*h;stroke(g,[[x,y],[x+range(.6,2.3),y+range(-1.4,1.4)]],pick(['#2f30292e','#ddd8cc29']),.65)}
    grain(g,w,h,13)
  });
  const paper=material('#848374',.01,.92,{map:fiber,side:T.DoubleSide});
  const cap=material('#555750',.08,.68,{side:T.DoubleSide});
  const rubber=material('#31342f',.04,.69,{side:T.DoubleSide});
  const basket=material('#515550',.43,.52,{side:T.DoubleSide});
  const bolt=material('#93958c',.40,.49);
  function lathe(p,key,profile,mat,smooth=false,segments=smooth?128:96){
    const geo=geometry(key,()=>{
      const curve=profile.map(([r,h])=>new T.Vector3(r,h,0));
      const points=smooth?new T.CatmullRomCurve3(curve,false,'centripetal').getPoints(profile.length*2):curve;
      return new T.LatheGeometry(points.map(v=>new T.Vector2(Math.max(0,v.x),v.y)),segments)
    });
    return obj(geo,mat,p,0,0,0)
  }
  function subwoofer(parent){
    // Мембрана утоплена относительно фланца, вся лицевая поверхность открыта перед панелью.
    subCone=node(0,0,0,0,parent);excluded.add(subCone);
    lathe(subCone,'sub-paper',[[.062,.014],[.087,.012],[.124,.021],[.161,.032],[.194,.040],[.207,.044]],paper,true);
    lathe(subCone,'sub-cap',[[0,.038],[.026,.036],[.047,.027],[.062,.014]],cap,true);
    lathe(parent,'sub-roll',[[.205,.044],[.210,.050],[.219,.056],[.227,.055],[.234,.048],[.238,.039]],rubber,true);
    lathe(parent,'sub-frame',[[.233,.038],[.239,.041],[.252,.041],[.255,.036],[.255,.004],[.249,0]],basket);
    for(let j=0;j<8;j++){
      const a=(j+.5)*TAU/8;cyl(parent,.246*Math.cos(a),.042,.246*Math.sin(a),.005,.003,bolt)
    }
  }
  function driver(parent,i,height){
    const r=F.speakerRadius,k=r/.145,assembly=node(0,height,0,0,parent);assembly.scale.setScalar(k);
    const cone=node(0,0,0,0,assembly);cone.name='Диффузор '+(i+1);excluded.add(cone);
    // Наружный профиль в тех же локальных метрах, что и обод, корзина и магнит ниже.
    const outline=[[-.010,.121],[-.006,.129],[-.004,.143],[-.001,.145],[.004,.145],
      [.007,.140],[.013,.128],[.069,.065],[.079,.074],[.089,.074],[.090,.063],[.113,.059]];
    const bands=outline.slice(1).map(([y,r],j)=>({
      lo:height+outline[j][0]*k,hi:height+y*k,r0:outline[j][1]*k,r1:r*k
    }));
    cones[i]={cone,k,x:parent.position.x,z:parent.position.z,bands};
    // В покое подвижная часть имеет нулевое смещение. Дальше меняется только её локальная Y.
    lathe(cone,'cap',[[0,.011],[.010,.012],[.019,.015],[.026,.020],[.030,.028],[.032,.033]],cap,true);
    lathe(cone,'paper',[[.032,.033],[.044,.030],[.05,.027],[.053,.028],[.063,.023],[.071,.020],[.074,.0205],[.083,.013],[.094,.008],[.098,.0078],[.114,-.003]],paper,true);
    lathe(assembly,'roll',[[.112,-.003],[.115,-.006],[.118,-.009],[.121,-.010],[.124,-.008],[.128,-.003],[.131,-.002]],rubber,true);
    lathe(assembly,'rim',[[.128,.003],[.129,-.004],[.143,-.004],[.145,-.001],[.145,.004],[.14,.007],[.132,.007]],basket);
    lathe(assembly,'magnet',[[.036,.074],[.054,.07],[.062,.073],[.063,.079],[.063,.108],[.059,.113],[0,.113]],black);
    lathe(assembly,'magnet-plate',[[.041,.068],[.061,.068],[.064,.072],[.064,.077],[.044,.077]],bolt);
    for(let j=0;j<8;j++){
      const a=j*TAU/8,x=.138*Math.cos(a),z=.138*Math.sin(a);
      const spoke=node(0,0,0,a,assembly);rounded(spoke,0,.039,.092,.022,.097,.010,.003,basket).rotation.x=-.83;
      cyl(assembly,x,-.0045,z,.0041,.0028,bolt);box(assembly,x,-.006,z,.005,.0007,.001,black,false).rotation.y=a
    }
    for(let j=0;j<3;j++){
      const a=(j+.21)*TAU/3,x=Math.cos(a)*r*.93,z=Math.sin(a)*r*.93;
      bar(parent,[x,height+.006*k,z],[x*.67,R.height-.023,z*.67],.0025,M.steel);
      cyl(parent,x*.67,R.height-.016,z*.67,.015,.031,M.iron);cyl(parent,x,height+.011*k,z,.006,.017,bolt)
    }
    // Красный 4-мм индикатор на неподвижном ободе, обращён вниз к слушателю.
    const led=obj(geometry('speaker-led',()=>new T.SphereGeometry(.0024,12,8)),speakerLED,assembly,.137,-.006,0,false);
    led.name='Индикатор аудиосигнала '+(i+1);
    box(assembly,.061,.079,0,.023,.020,.036,black);
    tube(parent,[[.068*k,height+.075*k,.009],[.16*k,height+.145,.022],[.14*k,height+.28,.051],[.093*k,R.height-.049,.048]],.0031,M.rubber,64)
  }
  function blocksVisitor(x,z,eye){
    const headRadius=.102,shoulderRadius=.15,shoulderY=eye-.17;
    const headY=eye+C.camera.stepHeight,top=headY+headRadius;
    for(const {x:sx,z:sz,k,bands} of cones){
      if(top<bands[0].lo)continue;
      const d=Math.hypot(x-sx,z-sz);
      if(d>.145*k+shoulderRadius)continue;
      for(const {lo,hi,r0,r1} of bands){
        if(top<lo)break;
        // Проверяем наружный профиль на высоте плеч и головы.
        const rAt=y=>r0+(r1-r0)*T.MathUtils.clamp((y-lo)/(hi-lo),0,1);
        if(shoulderY>=lo&&d<Math.max(r0,rAt(shoulderY))+shoulderRadius)return true;
        if(headY>=lo&&d<Math.max(r0,rAt(headY))+headRadius)return true;
        if(headY>=hi)continue;
        // Сферическая верхушка головы может коснуться кромки под углом.
        const dr=r1-r0,dh=hi-lo;
        const t=T.MathUtils.clamp(((d-r0)*dr+(headY-lo)*dh)/(dr*dr+dh*dh),0,1);
        if(Math.hypot(Math.max(0,d-r0-t*dr),headY-lo-t*dh)<headRadius)return true;
        if(headY<lo&&Math.hypot(Math.max(0,d-r0),lo-headY)<headRadius)return true
      }
    }
    return false
  }
  function setConeAmplitude(i,sample){
    if(!Number.isFinite(sample))return;
    if(i===-1){if(subCone){const y=T.MathUtils.clamp(sample,-1,1)*.0035;if(y!==subCone.position.y){subCone.position.y=y;invalidate()}}return}
    const item=cones[i];if(!item)return;
    const y=T.MathUtils.clamp(sample,-1,1)*.0018/item.k;
    if(y!==item.cone.position.y){item.cone.position.y=y;invalidate()}
  }
  function faceMap(kind){
    return canvasTexture(640,104,(g,w,h)=>{
      g.fillStyle=kind===1?'#53554e':'#3e423d';g.fillRect(0,0,w,h);
      if(kind===0){
        g.fillStyle='#202420';
        for(let y=18;y<89;y+=9)for(let x=58+(y%2)*4;x<520;x+=9){g.beginPath();g.arc(x,y,2.9,0,TAU);g.fill()}
      }else if(kind===1){
        for(let i=0;i<6;i++){
          const x=41+i*84;g.fillStyle='#242722';g.fillRect(x,12,77,78);g.fillStyle='#75766b';g.fillRect(x+3,15,70,5);
          for(let j=0;j<6;j++){g.fillStyle='#474b43';g.fillRect(x+9,30+j*6,53,2)}
        }
      }else{
        for(let i=0;i<20;i++){const x=60+i%10*36,y=i<10?17:54;g.fillStyle='#252823';g.fillRect(x,y,30,25);g.fillStyle='#999580';g.fillRect(x+4,y+18,22,3)}
        g.fillStyle='#243431';g.fillRect(447,26,72,35);g.fillStyle='#9eafa1';g.font='14px monospace';g.fillText('LINK',455,49)
      }
      g.fillStyle='#b7b7aa';g.font='11px monospace';g.fillText(['I/O','SAS','ETH'][kind],550,77);
      for(const x of [14,w-14])for(const y of [18,h-18]){g.fillStyle='#919487';g.beginPath();g.arc(x,y,4,0,TAU);g.fill();stroke(g,[[x-2,y+2],[x+2,y-2]],'#44463f',1.5)}
      grain(g,w,h,6)
    })
  }
  function server(p,S){
    rounded(p,0,S.base+S.h/2,0,S.w,S.h,S.d,.015,material('#343835',.13,.9));
    const faces=[0,1,2].map(i=>{
      const map=faceMap(i);return material('#b9bcb5',.09,.87,{map})
    }),panel=new T.PlaneGeometry(S.w-.065,.087);
    for(const x of [-1,1])for(const z of [-1,1])box(p,x*(S.w/2-.014),S.base+S.h/2,z*(S.d/2+.003),.023,S.h-.025,.024,basket);
    const leds=new T.InstancedMesh(new T.BoxGeometry(.010,.005,.003),new T.MeshBasicMaterial({color:0xffffff}),15);p.add(leds);
    for(let i=0;i<15;i++){
      const y=S.base+.083+i*(S.h-.15)/15,z=S.d/2+.011;
      obj(panel,faces[i<4?1:i%4===0?2:0],p,0,y,z,false);
      for(const s of [-1,1])rounded(p,s*(S.w/2-.051),y,z+.008,.014,.044,.018,.004,basket);
      leds.setMatrixAt(i,new T.Matrix4().makeTranslation(.215,y+.015,z+.003));leds.setColorAt(i,new T.Color('#617956'));
      lamps.push({mesh:leds,index:i,next:range(0,3),on:false});
      box(p,0,y,-z,S.w-.068,.086,.012,basket);
      for(let j=0;j<5;j++)box(p,-.18+j*.072,y,-z-.008,.055,.024,.007,black,false);
      for(let j=0;j<2;j++)box(p,.166+j*.04,y,-z-.009,.03,.038,.008,M.rubber,false)
    }
    for(const s of [-1,1]){
      for(let k=0;k<17;k++)for(const z of [-.18,.15])box(p,s*(S.w/2+.002),S.base+.31+.052*k,z,.004,.010,.22,M.iron,false);
      for(const z of [-.31,.31])for(const y of [.09,S.h-.09])cyl(p,s*(S.w/2+.002),S.base+y,z,.006,.004,steel).rotation.z=Math.PI/2
    }
    for(let i=0;i<8;i++){
      const x=-.18+i%4*.068,y=S.base+.083+(i+4)*(S.h-.15)/15,z=-S.d/2-.025;
      tube(p,[[x,y,z],[x,y-.04,z-.057],[-.20+i*.008,y-.21,z-.085],[-.20+i*.007,S.base+.17,z-.07],[-.16+i*.012,S.base+.11,z-.025]],.004,i%3?M.rubber:M.iron)
    }
  }
  const on=new T.Color('#82a57a'),off=new T.Color('#425942');
  function indicators(time){
    let changed=false;
    for(const l of lamps)if(time>=l.next){
      l.on=!l.on;l.next=time+(l.on?range(.14,.64):range(.48,4.2));l.mesh.setColorAt(l.index,l.on?on:off);
      l.mesh.instanceColor.needsUpdate=true;changed=true
    }
    return changed
  }
  return {workstation,entranceDoor,get deskLamp(){return deskLamp},subwoofer,blocksVisitor,poster,tag,divider,fence,container,debris,driver,server,setConeAmplitude,updateSpeakerLEDs,indicators,excluded}
};
