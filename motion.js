import {road,nearest,routes,at} from './roads.js'
export const clamp=(number,low,high)=>Math.min(high,Math.max(low,number))
export const angleDiff=a=>Math.atan2(Math.sin(a),Math.cos(a))
export const distance=(a,b)=>Math.hypot(a.x-b.x,a.z-b.z)
export function move(v,dt,throttle,steering,brake){
 const bike=v.bike
 const speed=Math.abs(v.speed)
 const reversing=throttle*v.speed<0
 const accel=brake?0:throttle*(reversing?14:bike?8.3:5.4)
 const drag=brake?14:!throttle?2.6:.34
 v.speed=clamp(v.speed+accel*dt,-5,bike?23:16)
 v.speed-=Math.sign(v.speed)*Math.min(Math.abs(v.speed),dt*(drag+.009*speed*speed))
 v.steer+=(steering-v.steer)*(1-Math.exp(-8*dt))
 v.angle+=v.steer*Math.sign(v.speed)*Math.min(1,speed/3)*(bike?2.4:1.86)*dt/(1+speed*.045)
 const slip=1-Math.exp(-dt*(brake?16:bike?12:9))
 v.vx+=(Math.sin(v.angle)*v.speed-v.vx)*slip
 v.vz+=(Math.cos(v.angle)*v.speed-v.vz)*slip
 if(brake&&Math.abs(v.speed)<.2)v.speed=v.vx=v.vz=0
 const nx=v.x+v.vx*dt,nz=v.z+v.vz*dt
 if(road(nx,nz,bike?.45:.9)){v.x=nx;v.z=nz;return 0}
 // Resolve only the velocity into the kerb, preserving travel along it.
 const center=nearest(nx,nz)
 const lateral=(nx-center.x)*center.dz-(nz-center.z)*center.dx
 const normalX=Math.sign(lateral)*center.dz
 const normalZ=-Math.sign(lateral)*center.dx
 const force=Math.max(0,v.vx*normalX+v.vz*normalZ)
 v.vx-=1.15*force*normalX
 v.vz-=1.15*force*normalZ
 v.speed=v.vx*Math.sin(v.angle)+v.vz*Math.cos(v.angle)
 const tx=v.x+v.vx*dt,tz=v.z+v.vz*dt
 if(road(tx,tz,bike?.45:.9)){v.x=tx;v.z=tz}
 else{v.x+=(center.x-v.x)*.06;v.z+=(center.z-v.z)*.06}
 return force
}
export function cruise(v,dt,player,vehicles,walkers,hostile,alert=false){
 const p=nearest(v.x,v.z,routes[v.path])
 const ahead=at(p,3*v.dir,2.25*v.dir)
 const range=distance(player,v)
 const pursue=hostile&&range<22&&road((v.x+player.x)/2,(v.z+player.z)/2)
 const approach=alert&&!hostile&&range<18
 let target=pursue||approach?player:ahead
 let desired=pursue?5.8:approach?Math.min(2.6,Math.max(0,range-4)):v.bike?6.7:5.1
 if(approach)v.speed=Math.min(2.6,v.speed)
 if(pursue)v.speed=Math.min(5.8,v.speed)
 const dx=Math.sin(v.angle),dz=Math.cos(v.angle)
 for(const o of [player,...vehicles,...walkers]){
  if(o===v||o.fall||o===player&&pursue)continue
  const front=(o.x-v.x)*dx+(o.z-v.z)*dz
  const offset=(o.x-v.x)*dz-(o.z-v.z)*dx
  if(front<0||front>10||Math.abs(offset)>2.15)continue
  const side=offset>0?-1:1
  const detour={x:v.x+dx*4+dz*side*2.9,z:v.z+dz*4-dx*side*2.9}
  const canPass=!approach&&!pursue&&road(detour.x,detour.z,1)&&
    !vehicles.some(other=>other!==v&&other!==o&&distance(other,detour)<2.4)
  if(canPass)target=detour
  const clearance=o===player?2.8:2.35
  const crawl=canPass&&Math.abs(offset)>.95&&front>1.85?.95:0
  desired=Math.min(desired,Math.max(crawl,(front-clearance)*1.1))
 }
 const delta=angleDiff(Math.atan2(target.x-v.x,target.z-v.z)-v.angle)
 const turn=clamp(delta,-dt*2.35,dt*2.35)
 v.angle+=turn
 if(v.rider)v.lean=((v.lean||0)-turn*v.speed*.13)*Math.exp(-dt*6)
 if(Math.abs(delta)>1)desired=Math.min(2,desired)
 v.speed+=clamp(desired-v.speed,-dt*12,dt*4)
 const nx=v.x+Math.sin(v.angle)*v.speed*dt,nz=v.z+Math.cos(v.angle)*v.speed*dt
 if(road(nx,nz,.7)){v.x=nx;v.z=nz}
 else{v.speed=0;v.angle=Math.atan2(p.x-v.x,p.z-v.z)}
}
export function launch(person,v){
 const speed=Math.min(16,Math.abs(v.speed))
 const direction=v.angle+(v.speed<0?Math.PI:0)
 person.flight={vx:Math.sin(direction)*speed*.66,vz:Math.cos(direction)*speed*.66,vy:4.6+speed*.35,h:0,t:0}
}
export function tumble(person,dt){
 const f=person.flight
 f.t+=dt
 f.vy-=17*dt
 f.h=Math.max(0,f.h+dt*f.vy)
 const nx=person.x+f.vx*dt,nz=person.z+f.vz*dt
 if(road(nx,nz)){person.x=nx;person.z=nz}
 if(f.h===0){f.vx*=Math.exp(-dt*7);f.vz*=Math.exp(-dt*7)}
 const tilt=Math.min(1,f.t*2.6)*clamp((2-f.t)*2.5,0,1)
 if(f.t>=2)person.flight=null
 return {height:f.h+.24*tilt,tilt}
}
