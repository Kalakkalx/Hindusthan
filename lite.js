import {routes} from './roads.js'
import * as T from 'three'
const atlas=new Image()
atlas.src='./Kovai.webp'
const sheet=new Image();sheet.src='./poses.webp'
const vector=new T.Vector3(),matrix=new T.Matrix4(),color=new T.Color()
export function lite(canvas){
 const ctx=canvas.getContext('2d')
 return {setPixelRatio(){},setSize(w,h){canvas.width=w;canvas.height=h},
 render(scene,camera,people,hero,clock,title,gun){
 const w=canvas.width,h=canvas.height
 const sky=ctx.createLinearGradient(0,0,0,h*.55);sky.addColorStop(0,'#78ccea');sky.addColorStop(1,'#ffe3bc')
 ctx.fillStyle=sky;ctx.fillRect(0,0,w,h)
 const horizon=h*(.5+Math.tan(camera.rotation.x)*camera.projectionMatrix.elements[5]/2)
 ctx.fillStyle='#89945d';ctx.fillRect(0,horizon,w,h)
 function project(x,y,z){
  vector.set(x,y,z).applyMatrix4(camera.matrixWorldInverse)
  const d=-vector.z;vector.applyMatrix4(camera.projectionMatrix)
  return [(1+vector.x)*w/2,(1-vector.y)*h/2,d]
 }
 const queue=[]
 function sprite(row,angle,left,top,width){
  if(!atlas.naturalWidth)return
  const frame=(Math.round(angle*4/Math.PI)%8+8)%8
  ctx.drawImage(atlas,frame*256,row*256,256,256,left,top,width,width)
 }
 function prop(o,x,y,z,rotation){
  const [u,v,d]=project(x,y,z)
  if(d<.5||d>camera.far)return
  const [row,size,mid]={Moto:[0,2.35,.68],Auto:[1,3.2,1],Palm:[6,6.6,3],Chai:[7,4,1.2]}[o.userData.asset]
  const scale=h*camera.projectionMatrix.elements[5]/(2*d)
  queue.push([d,()=>{
   ctx.fillStyle='#100e203d';ctx.beginPath();ctx.ellipse(u,v,.89*scale,.14*scale,0,0,7);ctx.fill()
   sprite(row,camera.rotation.y-rotation,u-size*scale/2,v-(mid+size/2)*scale,size*scale)
  }])
 }
 for(const auto of scene.children.filter(o=>o.userData.traffic&&o.visible)){
  prop(auto,auto.position.x,0,auto.position.z,auto.rotation.y)
 }
 function polygon(points,fill){
  if(points.some(p=>p[2]<.06))return
  ctx.fillStyle=fill;ctx.beginPath();for(const p of points)ctx.lineTo(p[0],p[1]);ctx.closePath();ctx.fill()
 }
 const stripes=[]
 for(const route of routes){
  for(let i=0;i<route.length;i++){
   const a=route[i],b=route[(i+1)%route.length]
   if(Math.hypot(a.x-camera.position.x,a.z-camera.position.z)>camera.far+3)continue
   const edge=(p,s)=>project(p.x+p.dz*s,0,p.z-p.dx*s)
   const strip=(l,r)=>[edge(a,l),edge(b,l),edge(b,r),edge(a,r)]
   const corners=strip(-6,6)
   if(corners.every(p=>p[2]<0))continue
   const clipped=[]
   for(let j=0;j<4;j++){
    const p=corners[j],q=corners[(j+1)%4]
    if(p[2]>.1)clipped.push(p)
    if((p[2]>.1)!==(q[2]>.1)){
     const t=(.1-p[2])/(q[2]-p[2])
     clipped.push([0,1].map(k=>((1-t)*p[k]*p[2]+t*q[k]*q[2])/.1).concat(.1))
    }
   }
   if(clipped.length){polygon(clipped,'#56555c');ctx.strokeStyle='#56555c';ctx.lineWidth=1;ctx.stroke()}
   if(i%2===0)stripes.push(strip(-.074,.074))
  }
 }
 for(const marking of stripes)polygon(marking,'#fff5c8')
 const sides=[[0,1,3,2],[4,5,7,6],[0,2,6,4],[1,3,7,5],[2,3,7,6]]
 for(const chunk of scene.children.filter(o=>o.isGroup&&o.visible&&o.userData.street)){
  for(const arm of chunk.children){
   if(!arm.visible||!arm.userData.arm)continue
   const ox=chunk.position.x+arm.position.x,oz=chunk.position.z+arm.position.z
   const sin=Math.sin(arm.rotation.y),cos=Math.cos(arm.rotation.y)
   const place=(a,b,c)=>[ox+a*cos*arm.scale.x+c*sin,b*arm.scale.y,oz+c*cos-a*sin*arm.scale.x]
   for(const o of arm.children){
   if(!o.visible)continue
   if(o.userData.asset){
    prop(o,...place(o.position.x,o.position.y,o.position.z),arm.rotation.y+o.rotation.y)
   }else if(o.isInstancedMesh){
    for(let i=0;i<o.count;i++){
     o.getMatrixAt(i,matrix);const m=matrix.elements.slice()
     const [x,y,depth]=place(m[12],m[13],m[14]),a=Math.abs(cos?m[0]:m[10])/2,b=Math.abs(m[5])/2,c=Math.abs(cos?m[10]:m[0])/2
     const [u,v,d]=project(x,y,depth)
     if(d<.1||d>40||u< -h*4/d||u>w+h*4/d)continue
     o.getColorAt(i,color);const fill=color.getStyle(),shade=color.multiplyScalar(.65).getStyle()
     queue.push([d,()=>{
      if(o.geometry.type==='IcosahedronGeometry'){
       ctx.fillStyle=fill;ctx.beginPath();ctx.ellipse(u,v,h*a*1.6/d,h*b*1.6/d,0,0,7);ctx.fill();return
      }
      const pts=Array.from({length:8},(_,k)=>project(...place(m[12]+(k&1?1:-1)*m[0]/2,m[13]+(k&2?b:-b),m[14]+(k&4?1:-1)*m[10]/2)))
      polygon(sides[(camera.position.z-depth)*cos+(camera.position.x-x)*sin>0?1:0].map(j=>pts[j]),shade)
      polygon(sides[(camera.position.x-x)*cos-(camera.position.z-depth)*sin>0?3:2].map(j=>pts[j]),fill)
      if(camera.position.y>y+b)polygon(sides[4].map(j=>pts[j]),fill)
     }])
    }
   }else if(o.position.y>2){
    const [u,v,d]=project(...place(o.position.x,o.position.y,o.position.z))
    if(d>1)queue.push([d-2,()=>ctx.drawImage(o.material.map.image,u-h*1.52/d,v-h*.45/d,h*3.04/d,h*.9/d)])
   }
  }
 }
 }
 function person(root,head,fall,rider,main){
  const {x,y,z}=root.position,[u,v,d]=project(x,y,z)
  if(d<=.1||!sheet.naturalWidth)return
  const size=h*2*camera.projectionMatrix.elements[5]/2/d,angle=root.rotation.y-camera.rotation.y
  const col=a=>(Math.round(a*4/Math.PI)%8+8)%8
  const row=title&&main||rider?0:Math.floor(clock*6)%4
  queue.push([d,()=>{
   ctx.save();ctx.translate(u,v);ctx.rotate(Math.min(1,fall*1.6)*1.52);ctx.scale(size/320,size/320)
   ctx.fillStyle='#14132466';ctx.beginPath();ctx.ellipse(0,0,59,12,0,0,7);ctx.fill()
   ctx.drawImage(sheet,col(angle)*144,row*320+68,144,252,-72,-241,144,252)
   ctx.drawImage(sheet,col(angle+head)*144,row*320,144,68,-72,-309,144,68)
   if(rider&&!main)sprite(0,-angle,-188,-297,376)
   if(main&&gun.visible){
    const weapon=gun.userData.index
    ctx.lineCap='round'
    ctx.strokeStyle='#912f40';ctx.lineWidth=17;ctx.beginPath();ctx.moveTo(34,-229);ctx.lineTo(46,-181);ctx.stroke()
    ctx.strokeStyle='#ac7056';ctx.lineWidth=12;ctx.beginPath();ctx.moveTo(46,-181);ctx.lineTo(58,-210);ctx.stroke()
    const width=[80,117,151,158][weapon]
    if(weapon===4){
     ctx.fillStyle='#859d44';ctx.beginPath();ctx.arc(60,-212,15,0,7);ctx.fill()
    }else if(weapon===5){
     ctx.strokeStyle='#35442c';ctx.lineWidth=22;ctx.beginPath();ctx.moveTo(12,-194);ctx.lineTo(130,-247);ctx.stroke()
    }else sprite(2+weapon,-2.36,52-width*.32,-216-width*.5,width)
   }
   ctx.restore()
  }])
 }
 for(const p of people)if(p.root.visible)person(p.root,p.b.Head.rotation.y,p.root.userData.tilt*.625||p.fall,p.rider,false)
 if(hero.visible)person(hero,0,hero.userData.tilt*.625,hero.userData.riding,true)
 for(const o of scene.children.filter(o=>o.userData.round)){
  const [u,v,d]=project(o.position.x,o.position.y,o.position.z)
  if(d>.1)queue.push([d,()=>{
   ctx.fillStyle=o.material.color.getStyle()
   ctx.globalAlpha=o.material.opacity
   ctx.beginPath();ctx.arc(u,v,h*o.scale.x/d,0,7);ctx.fill()
  }])
 }
 queue.sort((a,b)=>b[0]-a[0]);for(const [d,draw] of queue){ctx.globalAlpha=Math.max(0,Math.min(1,(camera.far-d)/14));draw()}ctx.globalAlpha=1
 }}
}
