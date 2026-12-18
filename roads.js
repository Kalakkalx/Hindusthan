import * as T from 'three'
// Closed circuits share intersections. Distances are metres.
const plans=[
 [[0,28],[0,0],[5,-24],[29,-51],[28,-86],[-9,-109],[-58,-94],[-80,-58],[-65,-18],[-76,26],[-52,62],[-8,64]],
 [[-65,-18],[-35,-10],[0,0],[36,3],[67,-14],[99,-5],[112,30],[88,64],[49,76],[20,61],[-8,64],[-38,36]],
 [[29,-51],[61,-63],[101,-84],[135,-62],[125,-27],[99,-5],[67,-14],[48,-33]]
]
export const routes=plans.map((nodes,id)=>{
 const curve=new T.CatmullRomCurve3(nodes.map(([x,z])=>new T.Vector3(x,0,z)),true)
 const count=Math.ceil(curve.getLength()/2)
 return Array.from({length:count},(_,i)=>{
  const p=curve.getPointAt(i/count),t=curve.getTangentAt(i/count)
  return {x:p.x,z:p.z,dx:t.x,dz:t.z,id,i}
 })
})
export const samples=routes.flat()
export function nearest(x,z,path=samples){
 let best=Infinity,point
 for(const p of path){
  const d=(p.x-x)**2+(p.z-z)**2
  if(d<best){best=d;point=p}
 }
 return point
}
// Index the road locally so every step and wheel update checks only nearby samples.
const cells=new Map()
const key=(x,z)=>Math.floor(x/10)*1024+Math.floor(z/10)
for(const p of samples){
 for(let x=-10;x<=10;x+=10)for(let z=-10;z<=10;z+=10){
  const id=key(p.x+x,p.z+z)
  if(!cells.has(id))cells.set(id,[])
  cells.get(id).push(p)
 }
}
export function road(x,z,margin=0){
 const nearby=cells.get(key(x,z))
 if(!nearby)return false
 const limit=(5.7-margin)**2
 for(const point of nearby){
  if((point.x-x)**2+(point.z-z)**2<limit)return true
 }
 return false
}
export function at(p,steps,lane=0){
 const path=routes[p.id],q=path[(p.i+steps+path.length)%path.length]
 return {x:q.x+lane*q.dz,z:q.z-lane*q.dx}
}
export const sites=samples.filter(p=>p.i%8===0&&routes.every((path,id)=>{
 if(p.id===id||p.id===0&&p.i===8)return true
 const q=nearest(p.x,p.z,path)
 return Math.hypot(q.x-p.x,q.z-p.z)>19
}))
export function drawMap(ctx,x,z){
 ctx.fillStyle='#10282d';ctx.fillRect(0,0,180,180)
 for(const path of routes){
  ctx.beginPath()
  for(const p of path)ctx.lineTo(90+(p.x-x)*1.65,90+(p.z-z)*1.65)
  ctx.closePath();ctx.lineWidth=19;ctx.strokeStyle='#576476';ctx.stroke()
  ctx.lineWidth=1;ctx.strokeStyle='#cad1cf';ctx.stroke()
 }
}
export function buildRoads(scene,material){
 const ground=new T.Mesh(new T.PlaneGeometry(600,600),new T.MeshLambertMaterial({color:0x819453}))
 ground.rotation.x=-Math.PI/2;ground.position.y=-.04;ground.receiveShadow=true;scene.add(ground)
 material.map.wrapT=T.RepeatWrapping
 for(const path of routes){
  const vertices=[],uv=[],indices=[]
  for(let i=0;i<=path.length;i++){
   const p=path[i%path.length]
   for(const s of [-1,1]){
    vertices.push(p.x+s*p.dz*6,p.id*.006,p.z-s*p.dx*6)
    uv.push((s+1)/2,i/8)
   }
   const j=i*2
   if(i)indices.push(j-2,j,j-1,j-1,j,j+1)
  }
  const geo=new T.BufferGeometry()
  geo.setAttribute('position',new T.Float32BufferAttribute(vertices,3))
  geo.setAttribute('uv',new T.Float32BufferAttribute(uv,2))
  geo.setIndex(indices);geo.computeVertexNormals()
  const ribbon=new T.Mesh(geo,material);ribbon.receiveShadow=true;scene.add(ribbon)
 }
}
