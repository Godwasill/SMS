'use strict';
// Визуальный слой ОСМ. Получает объекты сцены v3 и её единый ASSETS.
window.createOSMVisual=function createOSMVisual({T,C,ASSETS,M,scene,canvasTexture,material,node,obj,box,bar,cyl,contact,loadAsset,geometry,prints,frontWall,hallWall,aisleZ,invalidate}){
  const R=C.room,F=C.fittings,half=R.width/2,TAU=2*Math.PI,excluded=new Set(),cones=[],lamps=[];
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
  function paint(g,w,h){
    g.fillStyle='#b8b4a7';g.fillRect(0,0,w,h);
    for(let i=0;i<85;i++)stain(g,rnd()*w,rnd()*h,range(38,239),range(20,143),range(.03,.16));
    for(let i=0;i<11;i++){
      const x=rnd()*w,y=range(.18,.84)*h;
      for(let j=0;j<5;j++){
        g.beginPath();g.moveTo(x+j*12,y+range(-6,6));g.bezierCurveTo(x+57,y-58,x-22,y+35,x+62+j*11,y-8);
        g.lineWidth=range(2,5);g.strokeStyle='rgba(64,63,55,.17)';g.stroke()
      }
      g.fillStyle=pick(['#b4b5a8ce','#c2beadce','#adae9ece']);
      for(let j=0;j<6;j++)g.fillRect(x-15+j*26,y-57+range(-6,5),28,range(63,75))
    }
    const bottom=g.createLinearGradient(0,h*.62,0,h);bottom.addColorStop(0,'#534e4200');bottom.addColorStop(1,'#534e424f');
    g.fillStyle=bottom;g.fillRect(0,h*.62,w,h*.38);
    for(let i=0;i<110;i++){
      const x=rnd()*w,y=range(.55,1)*h;stain(g,x,y,range(5,41),range(6,25),.16);
      if(i%3===0)stroke(g,[[x,y],[x+.6,y+10],[x+1,y+range(18,64)]],'#665c4433',range(1,2.5))
    }
    for(let i=0;i<520;i++){
      const x=rnd()*w,y=rnd()**.67*h,d=range(1,6);
      g.fillStyle=pick(['#9e9987','#c7c2b2','#a9a38e']);g.beginPath();g.moveTo(x,y);g.lineTo(x+d,y-1);g.lineTo(x+d*.3,y+d*.43);g.fill()
    }
    grain(g,w,h,9)
  }
  function floor(g,w,h){
    g.fillStyle='#928d80';g.fillRect(0,0,w,h);
    for(let i=0;i<154;i++)stain(g,rnd()*w,rnd()*h,range(8,152),range(6,82),range(.04,.23));
    for(let i=0;i<260;i++){
      const x=rnd()*w,y=rnd()*h;
      stroke(g,[[x,y],[x+9,y+.7],[x+range(18,62),y+range(-3,4)]],pick(['#a8a39166','#63625455']),range(.5,2))
    }
    for(let i=1;i<4;i++)stroke(g,[[w*i/4,0],[w*i/4+2,h]],'#5a564833',2);
    stroke(g,[[0,h*.49],[w,h*.49+2]],'#5a564833',2);grain(g,w,h,13)
  }
  function finish(mat,map,url,bump){
    mat.map?.dispose();mat.map=map;mat.bumpMap=map;mat.bumpScale=bump;mat.needsUpdate=true;
    loadAsset(url,t=>{mat.map=t;mat.bumpMap=t;mat.needsUpdate=true})
  }
  const painted=canvasTexture(1536,704,paint);painted.wrapS=T.RepeatWrapping;
  finish(M.plaster,painted,ASSETS.textures.wall,.0022);finish(M.concrete,painted,ASSETS.textures.wall,.0022);
  finish(M.floor,canvasTexture(1280,640,floor),ASSETS.textures.floor,.0027);
  scene.traverse(m=>{
    if(m.material!==M.plaster)return;
    m.updateWorldMatrix(true,false);
    const geo=m.geometry.clone(),pos=geo.attributes.position,uv=geo.attributes.uv,v=new T.Vector3(),side=m.scale.x<m.scale.z;
    for(let i=0;i<pos.count;i++){
      v.fromBufferAttribute(pos,i).applyMatrix4(m.matrixWorld);
      uv.setXY(i,(side?v.z+R.length/2:v.x+half)/R.width,v.y/R.height)
    }
    m.geometry=geo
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
  function tube(p,points,r,mat,steps=14){
    const curve=new T.CatmullRomCurve3(points.map(q=>new T.Vector3(...q)));
    return obj(new T.TubeGeometry(curve,steps,r,6,false),mat,p,0,0,0)
  }
  function poster(a){
    const {x,y,z,w,h,angle,rotation,opacity,url,style}=a,g=node(x,y,z,angle);
    g.rotateZ(rotation);excluded.add(g);
    const mat=prints[style].clone();mat.side=T.DoubleSide;mat.transparent=opacity<1;mat.opacity=opacity;
    const geo=new T.PlaneGeometry(w,h,12,16),pos=geo.attributes.position;
    for(let i=0;i<pos.count;i++){
      const u=pos.getX(i)/w+.5,v=pos.getY(i)/h+.5;
      pos.setZ(i,.0015+.019*u**10*(1-v)**7+.008*(1-u)**8*v**6+.001*Math.sin(u*21+v*9)*Math.sin(v*Math.PI))
    }
    geo.computeVertexNormals();obj(geo,mat,g,0,0,0,false);
    for(const s of [-1,1])box(g,s*(w*.5-.035),h*.5-.018,.011,.068,.026,.001,M.paper,false).rotation.z=s*.15;
    loadAsset(url,t=>{const factor=(t.image.width/t.image.height)/(w/h);g.scale.set(Math.min(1,factor),Math.min(1,1/factor),1);mat.map=t;mat.needsUpdate=true})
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
    sh.moveTo(-half,0);sh.lineTo(l,0);
    for(let j=1;j<=11;j++)sh.lineTo(l+(j===11?0:range(-.023,.01)),h*j/11);
    for(let j=1;j<=22;j++)sh.lineTo(l+(r-l)*j/22,h+(j===22?0:range(-.013,.024)));
    for(let j=10;j>=0;j--)sh.lineTo(r+(j?range(-.01,.022):0),h*j/11);
    sh.lineTo(half,0);sh.lineTo(half,R.height);sh.lineTo(-half,R.height);sh.closePath();
    const geo=new T.ExtrudeGeometry(sh,{depth:R.wallDepth,bevelEnabled:false}),pos=geo.attributes.position,n=geo.attributes.normal,uv=geo.attributes.uv;
    const raw=canvasTexture(256,128,(g,w,h)=>{g.fillStyle='#a69c89';g.fillRect(0,0,w,h);grain(g,w,h,38);for(let j=0;j<1300;j++){g.fillStyle=pick(['#7b786a','#bfb5a4','#a19889']);g.fillRect(rnd()*w,rnd()*h,range(1,4),range(1,3))}});
    geo.clearGroups();let start=0,prev=-1;
    for(let i=0;i<pos.count;i+=3){
      const id=n.getZ(i)>.9?0:n.getZ(i)<-.9?1:2;
      if(i&&id!==prev){geo.addGroup(start,i-start,prev);start=i}prev=id;
      for(let j=i;j<i+3;j++)uv.setXY(j,id===2?(pos.getX(j)+pos.getY(j))*2:(pos.getX(j)+half)/R.width,id===2?pos.getZ(j)/R.wallDepth:pos.getY(j)/R.height)
    }
    geo.addGroup(start,pos.count-start,prev);obj(geo,[M.concrete,M.white,material('#fff',0,.95,{map:raw,bumpMap:raw,bumpScale:.003})],scene,0,0,hallWall,false)
  }
  function fence(){
    const l=R.fenceOpeningX-R.fenceOpeningWidth/2,r=l+R.fenceOpeningWidth,h=R.fenceOpeningHeight,z=R.fenceZ;
    for(const [edge,side] of [[l,1],[r,-1]])for(const dir of [-1,1]){
      const base=dir*F.wireRise*edge/F.wirePitch;
      for(let k=Math.ceil((.065-base)/F.wireRise);base+k*F.wireRise<h-.01;k++){
        const y=base+k*F.wireRise,b=range(.018,.058);bar(scene,[edge,y,z],[edge+side*b,y+side*dir*b*.8,z+range(.012,.034)],F.wireRadius,M.wire)
      }
    }
    for(let x=l+.04;x<r-.02;x+=F.wirePitch*.5)bar(scene,[x,h+.006,z],[x+range(-.026,.026),h-range(.02,.063),z+.021],F.wireRadius,M.wire);
    for(const x of [r,.05,2.13])for(const y of [.39,1.73,2.79]){cyl(scene,x,y,z,.03,.021,steel);box(scene,x+.028,y,z,.018,.016,.028,M.iron)}
  }
  function container(p,B){
    contact(p,0,0,B.w*1.43,B.d*1.72);
    const map=canvasTexture(512,384,(g,w,h)=>{
      g.fillStyle='#596256';g.fillRect(0,0,w,h);
      for(let i=0;i<120;i++)stain(g,rnd()*w,range(.25,1)*h,range(5,72),range(4,42),range(.05,.28));
      for(let i=0;i<140;i++){const x=rnd()*w,y=rnd()*h;stroke(g,[[x,y],[x+range(3,17),y-2]],pick(['#788073','#454c42','#929180']),range(.4,1.5))}grain(g,w,h,11)
    });
    const shell=material('#fff',.18,.81,{map,side:T.DoubleSide,emissive:0x54584d,emissiveMap:map,emissiveIntensity:.36});
    const verts=[],uv=[],indices=[],n=28;
    // Полый корпус, конусность у днища и двойной завальцованный верхний кант.
    const levels=[[.18,.86,.80],[.23,.89,.86],[.53,1,1],[B.h-.16,1,1],[B.h-.14,1.024,1.025],[B.h-.106,1.024,1.025],[B.h-.10,.98,.97],[B.h-.21,.98,.97]];
    levels.forEach(([y,sw,sd],k)=>{
      for(let j=0;j<=n;j++){
        const c=Math.floor(j%n/7),t=c*Math.PI/2+(j%7)*Math.PI/12,r=.071;
        verts.push(Math.cos(t)*r+([1,2].includes(c)?-1:1)*(B.w*.5*sw-r),y,Math.sin(t)*r+(c<2?1:-1)*(B.d*.5*sd-r));uv.push(j/n,y/B.h);
        if(k&&j){const v=k*(n+1)+j;indices.push(v-n-2,v-1,v,v-n-2,v,v-n-1)}
      }
    });
    const geo=new T.BufferGeometry();geo.setAttribute('position',new T.Float32BufferAttribute(verts,3));geo.setAttribute('uv',new T.Float32BufferAttribute(uv,2));geo.setIndex(indices);geo.computeVertexNormals();obj(geo,shell,p,0,0,0);
    for(const s of [-1,1]){
      rounded(p,s*B.w*.25,B.h-.058,0,B.w*.5+.014,.085,B.d+.053,.034,M.lid).rotation.z=-s*.012;
      for(let i=0;i<3;i++)rounded(p,s*(.15+i*.21),B.h-.002,-.018,.046,.031,B.d*.76,.012,M.lid);
      const f=B.d/2+.027;
      tube(p,[[s*.49,B.h-.11,f],[s*.49,B.h-.15,f+.021],[s*.31,B.h-.15,f+.021],[s*.31,B.h-.11,f]],.013,metal);
      const hinge=cyl(p,s*.59,B.h-.105,-B.d*.5,.026,.19,steel);hinge.rotation.z=Math.PI/2;
      for(const sz of [-1,1]){
        const x=s*(B.w/2-.13),z=sz*(B.d/2-.12);box(p,x,.194,z,.12,.025,.12,metal);
        for(const offset of [-.044,.044])box(p,x+offset,.143,z,.015,.105,.08,metal);
        cyl(p,x,.097,z,.094,.073,M.rubber).rotation.z=Math.PI/2;cyl(p,x,.097,z,.04,.099,steel).rotation.z=Math.PI/2;
        rounded(p,s*(B.w/2-.09),.75,sz*(B.d*.5+.004),.044,.79,.028,.012,shell)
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
          bar(g,[-.031,.003,.028],[-.007,.006,-.012],.0027,M.rubber);bar(g,[-.007,.006,-.012],[.043,.003,-.030],.0027,M.rubber);bar(g,[.043,.003,-.030],[.055,.003,-.031],.0015,copper)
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
  const paper=material('#848374',.01,.92,{map:fiber,side:T.DoubleSide,emissive:0x928f82,emissiveIntensity:.53,emissiveMap:fiber});
  const cap=material('#555750',.08,.68,{side:T.DoubleSide,emissive:0x64615b,emissiveIntensity:.46});
  const rubber=material('#31342f',.04,.69,{side:T.DoubleSide,emissive:0x585b55,emissiveIntensity:.38});
  const basket=material('#515550',.43,.52,{side:T.DoubleSide,emissive:0x6f726a,emissiveIntensity:.38});
  const bolt=material('#93958c',.40,.49,{emissive:0x96978d,emissiveIntensity:.44});
  function lathe(p,key,profile,mat){
    const geo=geometry(key,()=>new T.LatheGeometry(profile.map(([r,h])=>new T.Vector2(r,h)),80));
    return obj(geo,mat,p,0,0,0)
  }
  function driver(parent,i,height){
    const r=F.speakerRadius,k=r/.145,assembly=node(0,height,0,0,parent);assembly.scale.setScalar(k);
    const cone=node(0,0,0,0,assembly);cone.name='Диффузор '+(i+1);cones[i]={cone,k};excluded.add(cone);
    // В покое подвижная часть имеет нулевое смещение. Дальше меняется только её локальная Y.
    lathe(cone,'cap',[[0,.011],[.010,.012],[.019,.015],[.026,.020],[.030,.028],[.032,.033]],cap);
    lathe(cone,'paper',[[.032,.033],[.044,.030],[.05,.027],[.053,.028],[.063,.023],[.071,.020],[.074,.0205],[.083,.013],[.094,.008],[.098,.0078],[.114,-.003]],paper);
    lathe(assembly,'roll',[[.112,-.003],[.115,-.006],[.118,-.009],[.121,-.010],[.124,-.008],[.128,-.003],[.131,-.002]],rubber);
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
    box(assembly,.061,.079,0,.023,.020,.036,black);
    tube(parent,[[.068*k,height+.075*k,.009],[.16*k,height+.145,.022],[.14*k,height+.28,.051],[.093*k,R.height-.049,.048]],.0031,M.rubber)
  }
  function setConeAmplitude(i,sample){
    const item=cones[i];if(!item||!Number.isFinite(sample))return;
    const y=T.MathUtils.clamp(sample,-1,1)*.00065/item.k;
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
    rounded(p,0,S.base+S.h/2,0,S.w,S.h,S.d,.015,M.rack);
    const faces=[0,1,2].map(i=>material('#fff',.23,.62,{map:faceMap(i)})),panel=new T.PlaneGeometry(S.w-.065,.087);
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
  return {poster,tag,divider,fence,container,debris,driver,server,setConeAmplitude,indicators,excluded}
};
