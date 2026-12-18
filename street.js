import * as T from 'three'
const cube=new T.BoxGeometry(), globe=new T.IcosahedronGeometry(1,1)
const paint=new T.MeshLambertMaterial(), dummy=new T.Object3D()
function batch(parent,geometry,parts){
 if(!parts.length)return
 const mesh=new T.InstancedMesh(geometry,paint,parts.length)
 parts.forEach(([x,y,z,w,h,d,color,angle=0,tilt=0],i)=>{
  dummy.position.set(x,y,z);dummy.scale.set(w,h,d);dummy.rotation.set(tilt,0,angle);dummy.updateMatrix()
  mesh.setMatrixAt(i,dummy.matrix);mesh.setColorAt(i,new T.Color(color))
 })
 mesh.castShadow=true;mesh.receiveShadow=true;parent.add(mesh)
}
import {GLTFLoader} from './loader.js'
import {mergeGeometries} from './utils.js'
const models=new Map()
export async function loadCity(){
 const library=await new GLTFLoader().loadAsync('./Kovai.glb')
 const material=new T.MeshStandardMaterial({vertexColors:true,roughness:.67})
 for(const item of library.scene.children){
  const pieces=[]
  item.traverse(part=>{
   if(!part.isMesh)return
   const geometry=part.geometry.clone()
   const colors=new Float32Array(geometry.attributes.position.count*3)
   for(let i=0;i<colors.length;i+=3)part.material.color.toArray(colors,i)
   geometry.setAttribute('color',new T.BufferAttribute(colors,3))
   pieces.push(geometry)
  })
  const merged=mergeGeometries(pieces)
  const model=new T.Mesh(merged,material)
  model.castShadow=true;model.receiveShadow=true
  models.set(item.name,model)
 }
}
export function asset(name){
 const mesh=models.has(name)?models.get(name).clone():new T.Group()
 mesh.userData.asset=name
 return mesh
}
function texture(w,h,draw){
 const c=document.createElement('canvas');c.width=w;c.height=h;draw(c.getContext('2d'))
 const t=new T.CanvasTexture(c);t.colorSpace=T.SRGBColorSpace
 return new T.MeshBasicMaterial({map:t})
}
const roadSurface=texture(512,512,c=>{
 c.fillStyle='#635f62';c.fillRect(0,0,512,512)
 for(let i=0;i<40000;i++){c.fillStyle=Math.random()<.5?'#fff1':'#0002';c.fillRect(Math.random()*512,Math.random()*512,2,1)}
 for(const x of [77,165,348,435]){
  const gradient=c.createLinearGradient(x-30,0,x+30,0)
  gradient.addColorStop(0,'#13111e00');gradient.addColorStop(.5,'#13111e33');gradient.addColorStop(1,'#13111e00')
  c.fillStyle=gradient;c.fillRect(x-30,0,60,512)
 }
 for(const edge of [0,512]){
  const dust=c.createLinearGradient(edge,0,edge?460:52,0)
  dust.addColorStop(0,'#c4926488')
  dust.addColorStop(.25,'#ccac7855')
  dust.addColorStop(1,'#93764b00')
  c.fillStyle=dust
  c.fillRect(0,0,512,512)
 }
 c.lineWidth=1.1
 c.strokeStyle='#211d1b66'
 for(let i=0;i<12;i++){
  let x=Math.random()*512,y=Math.random()*512
  c.beginPath()
  c.moveTo(x,y)
  for(let j=0;j<11;j++){x+=Math.random()*10-4;y+=Math.random()*6;c.lineTo(x,y)}
  c.stroke()
 }
 for(let x of [12,496,255])for(let y=0;y<512;y+=128){c.fillStyle='#e6d8ba';c.fillRect(x,y,4,x===255?57:128)}
})
roadSurface.map.anisotropy=4
export const asphalt=new T.MeshLambertMaterial({map:roadSurface.map,color:0xd2d5df})
const stucco=texture(256,256,c=>{
 c.fillStyle='#faf6f0'
 c.fillRect(0,0,256,256)
 for(let i=0;i<14000;i++){
  c.fillStyle=i%4?'#6837190b':'#3e2b1820'
  c.fillRect(Math.random()*256,Math.random()*256,1+Math.random()*2,1+Math.random()*4)
 }
 const grime=c.createLinearGradient(0,190,0,256)
 grime.addColorStop(0,'#3e341800')
 grime.addColorStop(1,'#30261c38')
 c.fillStyle=grime
 c.fillRect(0,190,256,66)
})
paint.map=stucco.map
await document.fonts.load('bold 57px Tamil','டான்').catch(()=>{})
const boards=['டான் டீ கடை','SRI MOBILES','கோவை மெஸ்','DON MOTORS','ராஜா ஸ்டோர்ஸ்','MURUGAN BAKERY'].map((name,i)=>texture(768,128,c=>{
 c.fillStyle=['#ab3023','#105574','#176356'][i%3];c.fillRect(0,0,768,128);c.fillStyle='#fff3c6';c.font='bold 64px Arial';c.textAlign='center';c.fillText(name,384,88,730)
 c.strokeStyle='#ffbc38';c.lineWidth=6;c.strokeRect(6,6,756,116)
}))
function avenue(index){
 const group=new T.Group(), boxes=[],leaves=[]

 const dark=0x223443
 for(let side of [-1,1]){
  const box=(x,y,z,w,h,d,c,a=0)=>boxes.push([side*x,y,z,w,h,d,c,a*side])
  box(7.55,.07,0,3,.14,16,0xcdb596)
  for(let j=0;j<16;j++)box(6.02,.12,j-7.5,.17,.24,1,j%2?0xf4e7cc:dark)
  for(let j=0;j<2;j++){
   const z=j*8-4,k=(index*4+j+(side===1?2:0))%6,h=[6,8,4,7,5,9][k]
   box(11,h/2,z,6,h,7.92,[0xf7bf76,0x8dd6cb,0xe99f8d,0xf1dcaa,0x9cb6ce,0xe9c68b][k])
   box(11,h,z,6.4,.23,8,0xfff1ce);box(10,h+.6,z,1.4,1.2,1.5,dark)
   box(7.96,1.45,z,.12,2.7,6.5,dark)
   for(let l of [-2,0,2]){
    box(7.82,1.4,z+l,.2,2.8,.12,0xb3a794)
    for(let floor=5.9;floor<h;floor+=1.7){
      box(7.91,floor,z+l,.14,1.25,1.56,dark)
      box(7.8,floor,z+l,.11,1.2,.07,0xe2d8b4)
      box(7.65,floor-.64,z+l,.7,.105,1.8,0xffe2bd)
    }
    if(h>=5){box(7.92,4.5,z+l,.15,1.15,1.35,0x365462);box(7.83,4.5,z+l,.1,1.2,.08,0xffffff)}
   }
   if(h>5){
    box(7.4,3.95,z,1.3,.15,7.4,0xe9e0ca)
    for(let i=0;i<18;i++)box(6.8,4.35,z+i*.4-3.4,.04,.8,.045,dark)
    box(6.8,4.75,z,.07,.07,7.1,dark)
   }
   box(7.38,2.74,z,1.55,.13,7,0xfbb332)
   for(let i=0;i<14;i++)box(6.63,2.61,z-3.25+i*.5,.12,.28,.5,i%2?[0xb33129,0x117877,0xcf4c23,0x304881,0x197149,0x963142][k]:0xffedca)
   const sign=new T.Mesh(new T.PlaneGeometry(6.9,1.06),boards[k]);sign.position.set(side*7.66,3.32,z);sign.rotation.y=-side*Math.PI/2;group.add(sign)
   if(k===1||k===4){
    // Glass-front provision shop with shelves and stacked packets.
    box(7.82,1.42,z,.14,2.45,6.2,0x18313b)
    for(let shelf=0;shelf<3;shelf++){
     const y=.57+.54*shelf
     box(7.58,y,z,.38,.08,5.7,0x95664a)
     for(let item=0;item<10;item++){
      const tint=[0xfcbe49,0xe06436,0xfff0c4,0x87bd88,0x4b89a2][(item+shelf*3)%5]
      box(7.57,y+.18,z-2.42+item*.54,.24,.27+.09*(item%2),.44,tint)
     }
    }
    box(7,1,z,.9,.11,5.9,0xefd291)
    box(7,.57,z,.8,.85,5.7,0x644338)
    for(let item=0;item<4;item++){
     const center=z-2.04+1.35*item
     box(6.93,1.17,center,.72,.22,1.24,0xa46f3a)
     if(models.size){
      for(let fruit=0;fruit<7;fruit++){
       leaves.push([side*(6.92+(fruit%2)*.17),1.32+.06*(fruit%2),center-.5+fruit*.16,.14,.14,.14,[0xf7a92a,0xbb452c,0xa2bf41,0xedad53][item]])
      }
     }
    }
   }else if(k===0||k===2){
    const stall=asset('Chai')
    stall.position.set(side*7.1,.15,z)
    stall.rotation.y=-side*Math.PI/2
    group.add(stall)
   }else{
    for(let n=0;n<13;n++)box(7.88,.26+n*.18,z,.12,.15,5.9,n%2?0x496278:0x425468)
   }
   if(h>5){
    box(7.4,h-.54,z+2,.82,.66,1.22,0xdedacb)
    for(let n=0;n<5;n++)box(6.98,h-.72+n*.09,z+2,.04,.035,.99,dark)
   }
  }
  // Concrete joints, drains and faded bands around utility poles.
  for(let joint=-7;joint<8;joint+=2)box(7.55,.147,joint,2.88,.012,.026,0x8b7863)
  box(6.31,.152,2,.4,.02,1.25,dark)
  for(let i=0;i<8;i++)box(6.3,.165,1.45+i*.15,.39,.01,.04,0x91857a)
  box(5.95,.78,6,.2,1.56,.2,0xeee1bd)
  for(let j=0;j<3;j++)box(5.95,.28+j*.42,6,.21,.2,.21,0xb14b39)
  box(5.95,3.6,6,.17,7.2,.17,0x685849);box(5.86,6.78,6,1.8,.11,.13,dark)
  for(let x of [5.2,6.4])box(x,6.89,0,.03,.035,16,dark)
  const palm=asset('Palm')
  palm.position.set(side*6,.15,-.1)
  group.add(palm)

 }
 batch(group,cube,boxes)
 const blocks=group.children.at(-1)
 Object.assign(blocks.userData,{blocks:true,full:boxes.length,half:boxes.filter(b=>b[0]<0).length})
 if(leaves.length){
  batch(group,globe,leaves)
  Object.assign(group.children.at(-1).userData,{blocks:true,full:leaves.length,half:leaves.filter(b=>b[0]<0).length})
 }
 return group
}
export function street(index){
 const tile=new T.Group()

 for(let side=0;side<4;side++){
  const arm=avenue(index+side)
  arm.rotation.y=side*Math.PI/2
  arm.position.set(-14*Math.sin(arm.rotation.y),0,-14*Math.cos(arm.rotation.y))
  arm.userData.arm=true
  const lines=[]
  if(index===0&&side===0)for(let j=-4;j<=4;j++)lines.push([j,.012,7,.54,.012,1.5,0xe2dcc7])
  for(let side of [-1,1]){
   lines.push([side*5.92,2.6,6.4,.09,5.2,.09,0x353644],[side*5.26,5.19,6.4,1.4,.09,.1,0x353644],[side*4.63,5.11,6.4,.55,.12,.3,0xffedbc])
  }
  batch(arm,cube,lines)
  dress(arm)
  tile.add(arm)
 }
 return tile
}

import {districts} from './town.js'
const labels=[
 ['பேருந்து நிலையம்','பயணச் சீட்டு','மதுரை இட்லி','குளிர்பானம்'],
 ['வெற்றி திரையரங்கம்','இன்று முதல் • டான்','பால்கனி ₹50','ரசிகர் மன்றம்'],
 ['மதுரை மல்லி','காய்கறி சந்தை','பழக்கடை','பூ மாலை'],
 ['கடற்கரை சாலை','மீன் வறுவல்','சுண்டல்','இளநீர்'],
 ['அண்ணா நகர்','பால் நிலையம்','தையலகம்','சைக்கிள் கடை'],
 ['டான் டீ கடை','பரோட்டா','வடைகறி','பேக்கரி']
].map((names,i)=>names.map((name,j)=>texture(768,128,c=>{
 c.fillStyle=['#126248','#9b1d3f','#bc4822','#075978','#544278','#752715'][i]
 c.fillRect(0,0,768,128)
 c.strokeStyle='#ffc352';c.lineWidth=5;c.strokeRect(6,6,756,116)
 c.fillStyle=j%2?'#ffda76':'#fffbea'
 c.font='bold 57px Tamil,sans-serif';c.textAlign='center';c.fillText(name,384,84,725)
})))
function dress(arm){
 const signs=arm.children.filter(o=>o.isMesh&&!o.isInstancedMesh&&!o.userData.asset)
 let last
 arm.userData.decorate=p=>{
  if(last===p)return
  last=p
  const dist=a=>(a.x-p.x)**2+(a.z-p.z)**2
  const area=districts.reduce((a,b)=>dist(a)<dist(b)?a:b)
  const id=districts.indexOf(area)
  signs.forEach((s,i)=>s.material=labels[id][(i+p.i/8)%4])
  arm.scale.y=[1,1.38,.81,.89,.94,1][id]
  arm.userData.coast=id===3&&p.x>108
  const side=p.dz>0?1:-1
  if(arm.userData.coast){
   arm.scale.x=side
   arm.rotation.order='YXZ'
  }else arm.scale.x=1
  for(const o of arm.children){
   o.visible=!(arm.userData.coast&&o.position.x>0)
   if(o.userData.blocks)o.count=arm.userData.coast?o.userData.half:o.userData.full
  }
 }
}
export function landmarks(scene){
 const beach=new T.Mesh(new T.PlaneGeometry(120,150),new T.MeshBasicMaterial({color:0xf2cd89}))
 beach.rotation.x=-Math.PI/2;beach.position.set(168,-.032,-65);scene.add(beach)
 const sea=new T.Mesh(new T.PlaneGeometry(100,170),new T.MeshBasicMaterial({color:0x249eae}))
 sea.rotation.x=-Math.PI/2;sea.position.set(196,-.023,-65);scene.add(sea)
 const parts=[]
 for(let k=0;k<9;k++){
  parts.push([144,k*1.8+.9,-61,3.6-k*.19,1.8,3.6-k*.19,k%2?0xdd462a:0xfffce7])
 }
 parts.push([144,16.25,-61,3.5,.3,3.5,0x173443],[144,17,-61,1.8,1.3,1.8,0xffd354],[144,17.8,-61,2.7,.34,2.7,0xc83224])
 for(let i=0;i<14;i++)parts.push([146+Math.random()*3,0,-120+i*8,.6,.05,6,0xe2fff2])
 batch(scene,cube,parts)
}
export function bus(){
 const root=new T.Group()
 const parts=[[0,1.55,0,2.35,2.36,7.5,0xf6dd9f],[0,.95,0,2.39,1.05,7.55,0x137757],[0,2.82,0,2.45,.17,7.65,0xfdf1ca]]
 for(const s of [-1,1]){
  for(let i=0;i<7;i++)parts.push([s*1.18,2.03,i-3,.06,.94,.88,0x203849])
  parts.push([0,2,s*3.77,2.14,1,.08,0x263f46],[s*.83,.94,3.79,.45,.28,.07,0xffe990])
  for(const z of [-2.45,2.45])parts.push([s*1.04,.48,z,.4,.97,.99,0x21212b])
 }
 batch(root,cube,parts)
 const board=new T.Mesh(new T.PlaneGeometry(2.2,.38),labels[0][0])
 board.position.set(0,2.59,3.83);root.add(board)
 return root
}
