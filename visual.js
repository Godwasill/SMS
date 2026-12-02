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
    for(let i=0;i<85;i++)stain(g,rnd()*w,rnd()*h,range(38,239),range(20,143),range(.025,.10));
    for(let i=0;i<11;i++){
      const x=rnd()*w,y=range(.18,.84)*h;
      for(let j=0;j<5;j++){
        g.beginPath();g.moveTo(x+j*12,y+range(-6,6));g.bezierCurveTo(x+57,y-58,x-22,y+35,x+62+j*11,y-8);
        g.lineWidth=range(2,5);g.strokeStyle='rgba(64,63,55,.095)';g.stroke()
      }
      g.save();g.filter='blur(3px)';g.globalAlpha=.70;
      g.fillStyle=pick(['#bab8aa','#bdbbad','#b2b3a5']);
      g.beginPath();g.moveTo(x-18,y-57);g.bezierCurveTo(x+25,y-62,x+89,y-56,x+140,y-57);
      g.lineTo(x+138,y+13);g.bezierCurveTo(x+79,y+9,x+12,y+17,x-17,y+11);g.fill();g.restore()
    }
    const bottom=g.createLinearGradient(0,h*.62,0,h);bottom.addColorStop(0,'#534e4200');bottom.addColorStop(1,'#534e424f');
    g.fillStyle=bottom;g.fillRect(0,h*.62,w,h*.38);
    for(let i=0;i<110;i++){
      const x=rnd()*w,y=range(.55,1)*h;stain(g,x,y,range(5,41),range(6,25),.16);
      if(i%3===0)stroke(g,[[x,y],[x+.6,y+10],[x+1,y+range(18,64)]],'#665c4433',range(1,2.5))
    }
    for(let i=0;i<290;i++){
      const x=rnd()*w,y=rnd()**.67*h,d=range(.7,3.5);
      g.fillStyle=pick(['#9e9987','#c7c2b2','#a9a38e']);g.beginPath();g.moveTo(x,y);g.lineTo(x+d,y-1);g.lineTo(x+d*.3,y+d*.43);g.fill()
    }
    grain(g,w,h,4)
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
  finish(M.plaster,painted,ASSETS.textures.wall,.00025);finish(M.concrete,painted,ASSETS.textures.wall,.00025);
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
    const wood=material('#fff',0,.75,{map:veneer});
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
    rounded(desk,monX,D.h+.018,monZ-.015,.34,.036,.245,.018,trim);
    cyl(desk,monX,D.h+.059,monZ-.04,.096,.058,ivory);
    housing(desk,monX,monY,monZ,[
      [-.257,.265,.248,.035,.021],[-.247,.287,.265,.038,.019],[-.188,.336,.300,.042,.012],
      [-.055,.49,.393,.034],[-.017,.524,.411,.029],[.079,.532,.414,.028],
      [.100,.528,.41,.028],[.111,.517,.402,.028]],ivory);
    rounded(desk,monX,monY+.016,monZ+.114,.478,.343,.022,.022,trim);
    rounded(desk,monX,monY+.016,monZ+.127,.456,.318,.006,.016,black);
    const legends=canvasTexture(384,80,(g,w,h)=>{
      g.fillStyle='#565c51';g.fillRect(0,0,w,h);g.fillStyle='#dcddc9';g.font='bold 32px Arial';g.fillText('ОСМ',13,54);
      g.font='18px monospace';g.fillText('ВИДЕОТЕРМИНАЛ',115,48)
    });
    obj(new T.PlaneGeometry(.117,.023),material('#fff',.1,.68,{map:legends}),desk,monX-.158,monY-.167,monZ+.1125,false);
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
    tube(desk,[[monX+.12,D.h+.031,.15],[monX+.16,D.h+.009,.11],[.18,D.h+.010,-.10],[.10,D.h+.012,-.23]],.003,black,36);
    // Проводная мышь на тканевой подложке, отдельное колесо и шов между клавишами.
    rounded(desk,.302,D.h+.003,.193,.168,.185,.004,.009,blue).rotation.x=-Math.PI/2;
    const mouse=node(.293,D.h+.008,.215,-.073,desk);
    housing(mouse,0,.013,0,[[-.054,.039,.019,.007],[-.04,.058,.026,.011],[-.008,.066,.037,.016,.005],[.025,.064,.038,.016,.006],[.051,.041,.025,.01]],ivory);
    tube(mouse,[[0,.023,-.054],[0,.030,-.032],[0,.035,-.010],[0,.037,.004]],.0009,trim,20);
    cyl(mouse,0,.035,-.021,.009,.007,black).rotation.z=Math.PI/2;
    tube(desk,[[.292,D.h+.025,.160],[.309,D.h+.010,.114],[.361,D.h+.008,.05],[.337,D.h+.009,-.08],[.244,D.h+.009,-.24]],.0028,black,36);
    const tower=node(-D.w*.35,.02,-.025,0,desk);
    rounded(tower,0,.25,0,.214,.48,.394,.012,black);
    for(let i=0;i<9;i++)rounded(tower,0,.112+i*.013,.198,.158,.004,.004,.001,frame);
    rounded(tower,0,.409,.197,.168,.032,.008,.006,frame);box(tower,0,.41,.203,.139,.003,.003,black);
    cyl(tower,.065,.335,.202,.011,.006,trim).rotation.x=Math.PI/2;
    box(tower,.04,.334,.204,.008,.003,.003,M.diode);
    tube(desk,[[monX,D.h+.13,-.27],[.035,D.h+.03,-.33],[.21,D.h+.013,-.365],[.231,.65,-.396],[.20,.20,-.410],[.09,.029,-.411],[-.4,.021,-.33],[-.49,.17,-.228]],.006,black,54);
    const seat=node(0,0,chairZ,0,desk);
    const cushion=material('#4f5950',.02,.86);
    rounded(seat,0,.454,0,.448,.421,.045,.038,cushion).rotation.x=-Math.PI/2;
    const back=rounded(seat,0,.738,.189,.411,.215,.036,.037,cushion);back.rotation.x=.085;
    for(const x of [-.174,.174]){
      tube(seat,[[x,.016,.195],[x,.45,.136],[x,.466,.09],[x,.466,-.13],[x,.019,-.195]],.0115,frame,36);
      tube(seat,[[x,.429,.123],[x,.5,.155],[x,.74,.197]],.012,frame,22)
    }
    contact(seat,0,0,.74,.72);
    const lamp=node(.537,D.h,-.062,0,desk),enamel=material('#475849',.30,.42);
    cyl(lamp,0,.014,0,.1,.026,enamel);cyl(lamp,0,.032,0,.087,.013,enamel);
    const joint=(x,y,z)=>{const j=cyl(lamp,x,y,z,.024,.071,metal);j.rotation.x=Math.PI/2};
    for(const z of [-.021,.021]){
      bar(lamp,[.008,.058,z],[.086,.295,z],.008,enamel);
      bar(lamp,[.086,.295,z],[-.096,.465,z+.032],.008,enamel)
    }
    joint(.008,.06,0);joint(.086,.295,0);joint(-.096,.465,.032);
    const spring=[];for(let i=0;i<=96;i++){const t=i/96;spring.push([.016+.055*t+.007*Math.cos(t*TAU*10),.077+.178*t,.027+.007*Math.sin(t*TAU*10)])}
    tube(lamp,spring,.0018,metal,110);
    const head=node(-.102,.423,.042,0,lamp);head.rotation.z=-.41;head.rotation.x=-.18;
    lathe(head,'lamp-shade',[[.001,.081],[.030,.08],[.040,.058],[.051,.025],[.084,-.013],[.112,-.046],[.113,-.052],[.109,-.053]],enamel);
    const shadeInside=material('#e0d9ba',.08,.62,{side:T.DoubleSide});
    lathe(head,'lamp-lining',[[.109,-.052],[.081,-.013],[.047,.027],[.026,.054]],shadeInside);
    const bulb=obj(geometry('lamp-bulb',()=>new T.SphereGeometry(1,32,16)),M.lamp,head,0,.004,0,false);bulb.scale.set(.027,.041,.027);
    const target=node(-.33,-.009,.23,0,lamp);
    const pool=new T.SpotLight(C.light.lamp,C.light.desk,2.15,1.07,.84,2);head.add(pool);pool.position.y=-.059;pool.target=target;
    const screenFill=new T.PointLight(0xc5dbbe,C.light.monitor,1.55);desk.add(screenFill);screenFill.position.set(monX,monY+.015,monZ+.226);
    // Кабель-канал и накладная двойная розетка примыкают к стене за рабочим столом.
    const wall=node(half-.025,.79,4.98,-Math.PI/2);
    box(wall,.59,.015,.001,1.08,.030,.018,ivory);
    rounded(wall,0,0,.018,.13,.079,.043,.008,ivory);
    for(const x of [-.03,.03]){
      cyl(wall,x,0,.041,.026,.005,trim).rotation.x=Math.PI/2;
      for(const side of [-1,1])cyl(wall,x+side*.008,.002,.044,.003,.003,black).rotation.x=Math.PI/2
    }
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
    const bounce=new T.PointLight(0xd7c7a8,.92,2.65,2);p.add(bounce);bounce.position.set(-.12,.95,1.70);
    const map=canvasTexture(512,384,(g,w,h)=>{
      g.fillStyle='#596256';g.fillRect(0,0,w,h);
      for(let i=0;i<120;i++)stain(g,rnd()*w,range(.25,1)*h,range(5,72),range(4,42),range(.04,.14));
      for(let i=0;i<140;i++){const x=rnd()*w,y=rnd()*h;stroke(g,[[x,y],[x+range(3,17),y-2]],pick(['#788073','#454c42','#929180']),range(.4,1.5))}grain(g,w,h,6)
    });
    const shell=material('#fff',.18,.81,{map,side:T.DoubleSide,emissive:0x54584d,emissiveMap:map,emissiveIntensity:.36});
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
        cyl(p,x,.097,z,.094,.073,M.rubber).rotation.z=Math.PI/2;cyl(p,x,.097,z,.04,.099,steel).rotation.z=Math.PI/2;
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
  const paper=material('#848374',.01,.92,{map:fiber,side:T.DoubleSide,emissive:0x928f82,emissiveIntensity:.53,emissiveMap:fiber});
  const cap=material('#555750',.08,.68,{side:T.DoubleSide,emissive:0x64615b,emissiveIntensity:.46});
  const rubber=material('#31342f',.04,.69,{side:T.DoubleSide,emissive:0x585b55,emissiveIntensity:.38});
  const basket=material('#515550',.43,.52,{side:T.DoubleSide,emissive:0x6f726a,emissiveIntensity:.38});
  const bolt=material('#93958c',.40,.49,{emissive:0x96978d,emissiveIntensity:.44});
  function lathe(p,key,profile,mat,smooth=false){
    const geo=geometry(key,()=>{
      const curve=profile.map(([r,h])=>new T.Vector3(r,h,0));
      const points=smooth?new T.CatmullRomCurve3(curve,false,'centripetal').getPoints(profile.length*2):curve;
      return new T.LatheGeometry(points.map(v=>new T.Vector2(Math.max(0,v.x),v.y)),smooth?128:96)
    });
    return obj(geo,mat,p,0,0,0)
  }
  function subwoofer(parent){
    // Мембрана утоплена относительно фланца, вся лицевая поверхность открыта перед панелью.
    lathe(parent,'sub-paper',[[.062,.014],[.087,.012],[.124,.021],[.161,.032],[.194,.040],[.207,.044]],paper,true);
    lathe(parent,'sub-cap',[[0,.038],[.026,.036],[.047,.027],[.062,.014]],cap,true);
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
    rounded(p,0,S.base+S.h/2,0,S.w,S.h,S.d,.015,material('#343835',.13,.9));
    const faces=[0,1,2].map(i=>material('#b9bcb5',.09,.87,{map:faceMap(i)})),panel=new T.PlaneGeometry(S.w-.065,.087);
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
  return {workstation,subwoofer,blocksVisitor,poster,tag,divider,fence,container,debris,driver,server,setConeAmplitude,indicators,excluded}
};
