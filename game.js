import {bindInput,axes,down,resetInput} from './controls.js'
import {guidance,town,chatter,prepare,silence} from './town.js'
import * as T from 'three'
import {GLTFLoader} from './loader.js'
import {clone} from './clone.js'
import {landmarks,bus,street,loadCity,asset,asphalt} from './street.js'
import {routes,nearest,road,at,sites,drawMap,buildRoads} from './roads.js'
import {cruise,move,launch,tumble,distance,clamp,angleDiff} from './motion.js'
const $=id=>document.getElementById(id), scene=new T.Scene(),camera=new T.PerspectiveCamera(63,1,.055,44)
if($('welcome').open)await new Promise(resolve=>$('welcome').addEventListener('close',resolve,{once:true}))
const canvas=$('view'),context=canvas.getContext('webgl2',{antialias:true})
const renderer=context?new T.WebGLRenderer({canvas,context}):(await import('./lite.js')).lite(canvas)
let quality=1
function resize(){
 renderer.setPixelRatio(Math.min(devicePixelRatio,[.8,1.2,1.7][quality]));renderer.setSize(innerWidth,innerHeight)
 camera.aspect=innerWidth/innerHeight;camera.updateProjectionMatrix()
}
resize();window.onresize=resize
scene.background=new T.Color(0x96cfeb);scene.fog=new T.Fog(0xffe2bb,24,40)
scene.add(new T.HemisphereLight(0xfff5e5,0xc7ad9f,1.68))
const sun=new T.DirectionalLight(0xffe2b7,2.45);sun.position.set(-5,9,4);scene.add(sun)
if(context){
 renderer.shadowMap.enabled=true
 renderer.shadowMap.type=T.PCFShadowMap
 sun.castShadow=true
 sun.shadow.mapSize.set(1024,1024)
 Object.assign(sun.shadow.camera,{left:-19,right:19,top:19,bottom:-19,near:.5,far:70})
 sun.shadow.camera.updateProjectionMatrix()
 sun.shadow.normalBias=.018
 sun.shadow.bias=-.00032
 scene.add(sun.target)
 const dome=new T.Mesh(new T.SphereGeometry(29,32,16),new T.ShaderMaterial({
  side:T.BackSide,depthWrite:false,depthTest:false,
  vertexShader:'varying vec3 dir;void main(){dir=position;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}',
  fragmentShader:`
    varying vec3 dir;
    float hash(vec2 p) {
      vec3 p3=fract(vec3(p.xyx)*.1031);
      p3+=dot(p3,p3.yzx+33.33);
      return fract((p3.x+p3.y)*p3.z);
    }
    float noise(vec2 p){
      vec2 i=floor(p),f=fract(p);
      f=f*f*(3.-2.*f);
      return mix(mix(hash(i),hash(i+vec2(1,0)),f.x),
                 mix(hash(i+vec2(0,1)),hash(i+vec2(1)),f.x),f.y);
    }
    void main(){
      vec3 d=normalize(dir);
      vec3 sky=mix(vec3(1.,.87,.73),vec3(.19,.59,.87),smoothstep(0.,.63,d.y));
      vec2 uv=d.xz/max(.06,d.y)*1.35;
      float n=noise(uv)*.55+noise(uv*2.4)*.26+noise(uv*5.)*.13+noise(uv*11.)*.06;
      float cloud=smoothstep(.48,.73,n)*smoothstep(.08,.36,d.y);
      sky=mix(sky,vec3(1.,.96,.87),cloud*.77);
      float light=max(dot(d,normalize(vec3(-.49,.34,-1.))),0.);
      gl_FragColor=vec4(sky+vec3(1.,.77,.44)*(pow(light,21.)*.29+pow(light,950.)),1.);
    }`
 }))
 dome.renderOrder=-100;scene.add(dome);dome.onBeforeRender=()=>dome.position.copy(camera.position)
 dome.frustumCulled=false
 scene.userData.dome=dome
}
if(context)await loadCity()
function graphics(){
 if(context){
  sun.castShadow=quality>0
  renderer.shadowMap.enabled=quality>0
  renderer.shadowMap.autoUpdate=quality===2
  renderer.shadowMap.needsUpdate=true
 }
 camera.far=[33,46,55][quality]
 camera.updateProjectionMatrix()
 scene.fog.far=camera.far+3
 $('quality').textContent='Graphics · '+['Low','Medium','High'][quality]
 resize()
}
$('quality').onclick=()=>{quality=(quality+1)%3;graphics()}
graphics()
const pi=Math.PI
const chunks=Array.from({length:5},(_,i)=>street(i))
scene.add(...chunks)
chunks.forEach(c=>c.userData.street=true)
if(context)buildRoads(scene,asphalt)
landmarks(scene)
const coach=bus()
coach.userData.arm=true
const depot=new T.Group()
depot.userData.street=true
depot.add(coach)
scene.add(depot)
let busTravel=0
coach.visible=false
const traffic=[]
const shadowPlane=new T.PlaneGeometry(1,1)
const shadowCanvas=document.createElement('canvas')
shadowCanvas.width=shadowCanvas.height=64
const brush=shadowCanvas.getContext('2d')
const gradient=brush.createRadialGradient(32,32,0,32,32,32)
gradient.addColorStop(0,'#160f1abc')
gradient.addColorStop(.5,'#160f1a78')
gradient.addColorStop(1,'#160f1a00')
brush.fillStyle=gradient
brush.fillRect(0,0,64,64)
const contact=new T.MeshBasicMaterial({map:new T.CanvasTexture(shadowCanvas),transparent:true,depthWrite:false})
function groundShadow(root,w,h){
 if(!context)return
 const shadow=new T.Mesh(shadowPlane,contact)
 shadow.rotation.x=-Math.PI/2
 shadow.position.y=.032
 shadow.scale.set(w,h,1)
 root.add(shadow)
}
groundShadow(coach,3.65,10)

let driving=null,stopping=false,anger=0,invulnerable=0
const me={x:0,z:13}
function vehicle(bike,x,z,parked=true){
 const root=asset(bike?'Moto':'Auto')
 groundShadow(root,bike?1.2:3.15,bike?2.8:4.3)
 if(context){
  const plate=new T.Mesh(new T.PlaneGeometry(bike?.22:.49,bike?.115:.16),registration(traffic.length))
  plate.position.set(0,bike?.62:.6,bike?-1.025:-1.35)
  plate.rotation.y=pi
  root.add(plate)
 }
 root.userData.traffic=true;scene.add(root)
 const v={x,z,bike,root,parked,angle:pi,speed:0,steer:0,vx:0,vz:0,path:0,dir:1}
 traffic.push(v);return v
}
function registration(id){
 const plate=document.createElement('canvas')
 plate.width=256;plate.height=80
 const paint=plate.getContext('2d')
 paint.fillStyle=id===0?'#efeee2':'#ffc833'
 paint.fillRect(0,0,256,80)
 paint.fillStyle='#242226'
 paint.font='900 35px Arial'
 paint.textAlign='center'
 paint.fillText('TN 31  AD '+(2307+id*811),128,52,239)
 const map=new T.CanvasTexture(plate)
 map.colorSpace=T.SRGBColorSpace
 return new T.MeshBasicMaterial({map})
}
vehicle(true,-3,11)
vehicle(false,3,11)
for(let i=0;i<6;i++){
 const p=nearest(0,13),q=at(p,7+i*9,i%2?-2.3:2.3)
 const v=vehicle(false,q.x,q.z,false)
 v.dir=i%2?-1:1;v.angle=Math.atan2(p.dx*v.dir,p.dz*v.dir)
}
function nearestRide(){
 return traffic.filter(v=>v.parked&&distance(me,v)<5.5).sort((a,b)=>distance(me,a)-distance(me,b))[0]
}
function enter(v,forced=false){
 if(mode!=='play'||me.flight||!v)return
 if(driving){
  if(Math.abs(v.speed)>1.5){stopping=true;return}
  const exits=[pi/2,-pi/2,pi,0,pi*.75,-pi*.75].map(offset=>({
   x:v.x+1.96*Math.sin(v.angle+offset),
   z:v.z+1.96*Math.cos(v.angle+offset)
  })).filter(point=>road(point.x,point.z,.18))
  const spot=exits.find(point=>traffic.every(other=>other===v||distance(point,other)>1.68)
    &&people.every(p=>p.fall||distance(point,p)>(p.rider?1.15:.6))
    &&distance(point,coach.position)>4) || (forced&&(exits[0]||v))
  if(!spot){$('hud').classList.add('blocked');hint=2;$('tip').textContent='Move to a clear spot to exit';return}
  x=spot.x;z=spot.z;v.speed=v.vx=v.vz=0;v.parked=true;driving=null
 }else{
  driving=v;v.parked=false;x=v.x;z=v.z;yaw=v.angle-pi
  if(!v.bike)v.root.add(passenger,cargo)
  if(zoom)$('zoom').click()
 }
 Object.assign(me,{x,z});resetInput();stopping=false;orbit=0;pitch=0;jump=0;hint=4
 $('hud').classList.toggle('driving',!!driving)
 $('hud').classList.remove('blocked')
 $('tip').textContent=driving?'Steer left or right · Hold GAS to drive':'Walk near a vehicle to drive'
 sound(330,.19)
}
$('ride').onclick=()=>enter(driving||nearestRide())
$('beep').onclick=horn
let lastSkid=-1
function skid(){
 if(!audio||muted||clock-lastSkid<.65)return
 lastSkid=clock
 const source=audio.createOscillator(),volume=audio.createGain()
 const t=audio.currentTime
 source.type='sine';source.frequency.setValueAtTime(850,t)
 source.frequency.exponentialRampToValueAtTime(320,t+.3)
 volume.gain.setValueAtTime(0,t).linearRampToValueAtTime(.025,t+.012);volume.gain.exponentialRampToValueAtTime(.001,t+.31)
 source.connect(volume).connect(audio.master);source.start();source.stop(t+.32)
}
function hit(person,v){
 if(person.flight||person.fall)return
 launch(person,v)
 sound(112,.39)
 if(person===me){invulnerable=3;resetInput();jump=0}
}
function relocate(v){
 const p=nearest(x,z),dir=Math.random()<.5?1:-1
 const q=at(p,dir*(15+Math.floor(Math.random()*5)),-dir*2.2)
 Object.assign(v,q,{path:p.id,dir:-dir,speed:3})
 const t=nearest(q.x,q.z,routes[p.id])
 v.angle=Math.atan2(t.dx*v.dir,t.dz*v.dir)
}
function simulate(dt){
 Object.assign(me,{x,z})
 const riders=people.filter(p=>p.rider&&!p.fall&&!p.flight)
 const vehicles=traffic.concat(riders)
 if(coach.visible){
  for(const offset of [-2.5,0,2.5]){
   const angle=coach.rotation.y
   vehicles.push({x:coach.position.x+offset*Math.sin(angle),z:coach.position.z+offset*Math.cos(angle),parked:true,speed:busTravel?6:0,angle})
  }
 }
 const walkers=people.filter(p=>!p.rider&&!p.flight&&!p.fall)
 const hostile=ramming>0
 for(const v of vehicles){
  if(v.parked||v===driving)continue
  if(distance(v,me)>45)relocate(v)
  cruise(v,dt,me,vehicles,walkers,hostile,anger>0)
 }
 for(const v of vehicles){
  const radius=v.bike?.76:1.27
  if(v!==driving&&!driving&&!me.flight&&distance(v,me)<radius+.36){
   if(hostile&&Math.abs(v.speed)>3&&invulnerable<=0&&jump<.4){hit(me,v);v.speed*=.26}
   else{
    const away=Math.atan2(x-v.x,z-v.z)
    const nx=v.x+Math.sin(away)*(radius+.38),nz=v.z+Math.cos(away)*(radius+.38)
    if(road(nx,nz)){x=me.x=nx;z=me.z=nz}
    else if(!v.parked){v.x-=Math.sin(v.angle)*.2;v.z-=Math.cos(v.angle)*.2}
    v.speed=0
   }
  }
  for(const p of walkers){
   const gap=distance(v,p)
   if(gap>=radius+.32||p.flight)continue
   if(Math.abs(v.speed)>2.8)hit(p,v)
   else{
    const away=Math.atan2(p.x-v.x,p.z-v.z)
    p.x=v.x+Math.sin(away)*(radius+.36);p.z=v.z+Math.cos(away)*(radius+.36)
    p.angle=away
   }
  }
 }
 for(let i=0;i<vehicles.length;i++)for(let j=i+1;j<vehicles.length;j++){
  const a=vehicles[i],b=vehicles[j],d=distance(a,b),limit=(a.bike?.65:1.08)+(b.bike?.65:1.08)
  if(d>=limit||a.parked&&b.parked)continue
  const dx=d?(a.x-b.x)/d:1,dz=d?(a.z-b.z)/d:0
  const impact=Math.hypot(Math.sin(a.angle)*a.speed-Math.sin(b.angle)*b.speed,Math.cos(a.angle)*a.speed-Math.cos(b.angle)*b.speed)
  for(const [v,other,sign] of [[a,b,1],[b,a,-1]]){
   if(v.parked)continue
   const shift=(limit-d+.015)*(other.parked?1:.5)
   const nx=v.x+sign*dx*shift,nz=v.z+sign*dz*shift
   if(road(nx,nz,v.bike?.36:.77)){v.x=nx;v.z=nz}
   if(impact>4&&v.rider)hit(v,other.speed>3?other:v)
   if(impact>5&&v===driving){
    sound(125,.37)
    if(v.bike){
     const velocity={...v};v.speed=0;enter(v,true);hit(me,velocity)
    }
   }
   v.speed*=.22;v.vx=0;v.vz=0
  }
 }
 for(const v of traffic){
  v.root.position.set(v.x,0,v.z)
  v.root.rotation.set(0,v.angle,v.bike?-v.steer*v.speed*.018:0,'YXZ')
  v.root.visible=distance(v,me)<camera.far
 }
 const nearby=nearestRide()
 $('ride').hidden=!!me.flight||(!driving&&!nearby)
 $('ride').textContent=driving?(Math.abs(driving.speed)>1.5?'STOP':'EXIT'):nearby?.bike?'RIDE BIKE':'DRIVE AUTO'
 $('speed').textContent=driving?Math.round(Math.abs(driving.speed)*3.6)+' km/h':''
 $('danger').hidden=anger<=0
 $('danger').textContent=hostile?'RAMMING!':('DRIVERS ALERT · '+recentHits.size+'/4')
}
let mode='title',x=0,z=13,yaw=0,pitch=0,hint=5,score=0,panic=0,flash=0,clock=0,audio
const arsenal=[
 {name:'PISTOL',capacity:12,delay:.23,pitch:370,tint:'#ffb535',length:.31},
 {name:'SMG',capacity:32,delay:.085,pitch:510,tint:'#35d8c8',length:.47},
 {name:'SHOTGUN',capacity:6,delay:.73,pitch:140,tint:'#fc684a',length:.81},
 {name:'RIFLE',capacity:24,delay:.155,pitch:245,tint:'#80b7ff',length:.74},
 {name:'GRENADE',capacity:3,delay:1.2,pitch:180,tint:'#bcdd65'},
 {name:'RPG',capacity:1,delay:1.5,pitch:94,tint:'#ff8844'}
]
let weapon=0,cooldown=0,muted=false,engine,hum,nextStep=0
const magazines=arsenal.map(g=>g.capacity)
let ammo=12,reload=0,jump=0,sprint=false,zoom=false
const radar=$('map').getContext('2d')
function drawHud(){
 $('ammo').textContent=reload>0?'RELOADING':ammo+' / ∞'
 const degrees=((Math.round(-yaw*180/pi)%360)+360)%360
 $('compass').textContent=['N','NE','E','SE','S','SW','W','NW'][Math.round(degrees/45)%8]+'  '+degrees+'°'
 drawMap(radar,x,z)
 guidance(radar,x,z)
 for(const v of traffic){
  radar.fillStyle=v.parked?'#63ffbd':anger?'#ff3724':'#ffc452'
  radar.fillRect(87+(v.x-x)*1.65,87+(v.z-z)*1.65,6,6)
 }
 for(const p of people){
  if(p.fall)continue
  radar.fillStyle=p.rider?'#ffd35b':'#ff7868'
  radar.beginPath();radar.arc(90+(p.x-x)*1.65,90+(p.z-z)*1.65,4,0,7);radar.fill()
 }
 radar.save();radar.translate(90,90);radar.rotate(-yaw)
 radar.fillStyle='#6ee8ff';radar.beginPath();radar.moveTo(0,-14);radar.lineTo(10,10);radar.lineTo(0,6);radar.lineTo(-10,10);radar.fill();radar.restore()
}
$('jump').onclick=()=>{if(!jump&&!me.flight)jump=.65}
$('reload').onclick=()=>{if(ammo<arsenal[weapon].capacity&&!reload)beginReload()}
$('sprint').onclick=()=>{sprint=!sprint;$('sprint').classList.toggle('active',sprint)}
$('zoom').onclick=()=>{zoom=!zoom;camera.fov=zoom?43:63;camera.updateProjectionMatrix();$('zoom').classList.toggle('active',zoom)}
const people=[],shadowMat=new T.MeshBasicMaterial({color:0x201827,opacity:.36,transparent:true,depthWrite:false})
const model=await new GLTFLoader().loadAsync('./Crimson.glb').catch(e=>{$('start').textContent='Reload to retry';throw e})
const hero=model.scene;hero.traverse(o=>{if(o.isMesh)o.castShadow=true});scene.add(hero)
function pose(root){
 const bones={}
 root.traverse(o=>{if(o.isBone)bones[o.name.replaceAll('.','')]=o;if(o.isSkinnedMesh)o.frustumCulled=false})
 for(const bone of Object.values(bones))bone.rest=bone.quaternion.clone()
 return bones
}
const player=pose(hero)
const footShadow=new T.Group()
scene.add(footShadow)
groundShadow(footShadow,1.05,.86)
function spawn(p,i,initial=false){
 const point=nearest(x,z),dir=i%2?1:-1
 const pos=at(point,initial?3+i:(Math.random()>.5?14:-14),p.rider?dir*2.3:dir*(3.5+Math.random()))
 if(initial&&(i===0||i===3))Object.assign(pos,{x:-4.7,z:i===0?7.5:5.9})
 const q=nearest(pos.x,pos.z,routes[point.id])
 Object.assign(p,pos,{angle:Math.atan2(q.dx*dir,q.dz*dir),path:q.id,dir,bike:p.rider,speed:2,fall:0,flight:null})
 if(initial&&(i===0||i===3))p.angle=pi
 p.escape=p.angle;p.root.visible=true
}
for(let i=0;i<14;i++){
 const root=new T.Group(),body=clone(hero),rider=i%4===2||i===7
 root.add(body)
 const shade=new T.Mesh(new T.CircleGeometry(1,16),shadowMat)
 shade.rotation.x=-pi/2;shade.scale.set(.41,rider?1.08:.34,1);shade.position.y=.022;root.add(shade)
 if(rider){const vehicle=asset("Moto");vehicle.rotation.y=0;root.add(vehicle);body.position.y=.08}
 scene.add(root)
 const p={root,body,b:pose(body),rider,i};people.push(p);spawn(p,i,true)
}
function walk(b,t,ride=false){
 for(const side of ['L','R']){
  const a=Math.sin(t)*(side==='L'?1:-1)
  for(const [part,angle] of [['Thigh',ride?1.32:a*.57],['Shin',ride?-1.4:-Math.max(0,-a)*.78],['UpperArm',ride?1.19:-a*.51],['Forearm',ride?.4:.33]]){
   const bone=b[part+side];bone.quaternion.copy(bone.rest);bone.rotateX(-angle)
  }
 }
}
const cargo=clone(hero),passenger=clone(hero),tray=new T.Group()
for(const v of traffic.filter(v=>!v.parked)){
 v.driver=clone(hero)
 walk(pose(v.driver),0,true)
 v.driver.scale.setScalar(.84)
 v.driver.position.set(0,.17,.45)
 v.root.add(v.driver)
}
const passengerBones=pose(passenger)
walk(passengerBones,0,true)
passenger.position.set(0,.12,-.52)
cargo.scale.set(1.52,1.52,.11)
cargo.position.set(0,1.82,0)
traffic[1].root.add(cargo,passenger)
traffic[0].root.add(tray)
tray.position.set(0,.94,-.72)
const platter=new T.Mesh(new T.BoxGeometry(.66,.05,.4),new T.MeshStandardMaterial({color:0xdddddd}))
tray.add(platter)
for(let i=0;i<6;i++){
 const glass=new T.Mesh(new T.CylinderGeometry(.075,.054,.16,10),new T.MeshStandardMaterial({color:0xb06934}))
 glass.position.set((i%3-1)*.2,.105,i<3?-.1:.1)
 tray.add(glass)
}
cargo.visible=passenger.visible=tray.visible=false
function horn(){
 if(!audio||muted)return
 for(const frequency of [345,425]){
  const voice=audio.createOscillator(),gain=audio.createGain()
  voice.type='triangle';voice.frequency.value=frequency
  const now=audio.currentTime
  gain.gain.setValueAtTime(0,now).linearRampToValueAtTime(.03,now+.01)
  gain.gain.setTargetAtTime(.0001,now+.13,.025)
  voice.connect(gain).connect(audio.master);voice.start();voice.stop(now+.3)
 }
}
function sound(freq,duration){
 if(!audio||muted)return
 const osc=audio.createOscillator(),gain=audio.createGain()
 osc.type='triangle';osc.frequency.value=freq;osc.frequency.exponentialRampToValueAtTime(38,audio.currentTime+duration)
 gain.gain.setValueAtTime(0,audio.currentTime).linearRampToValueAtTime(freq===85?.07:.24,audio.currentTime+.005);gain.gain.exponentialRampToValueAtTime(.001,audio.currentTime+duration)
 osc.connect(gain).connect(audio.master);osc.start();osc.stop(audio.currentTime+duration)
}
function beginReload(){
 reload=weapon===2?1.42:.94
 sound(430,.1)
}
function report(spec){
 if(!audio||muted)return
 const duration=weapon===2?.36:.14
 const buffer=audio.createBuffer(1,Math.floor(audio.sampleRate*duration),audio.sampleRate)
 const wave=buffer.getChannelData(0)
 for(let i=0;i<wave.length;i++)wave[i]=Math.min(1,i/(audio.sampleRate*.003))*(Math.random()*2-1)*Math.pow(1-i/wave.length,5)*.48
 const source=audio.createBufferSource(),filter=audio.createBiquadFilter()
 filter.frequency.value=spec.pitch*8
 source.buffer=buffer;source.connect(filter).connect(audio.master);source.start()
 sound(spec.pitch,duration)
}
let streak=0,deadline=0,bestScore=0
try{bestScore=Number(localStorage.getItem('don.v3.best'))||0}catch{}
function award(points){
 streak=clock<deadline?Math.min(5,streak+1):1
 deadline=clock+3
 const total=points*streak
 score+=total
 if(score>bestScore){
  bestScore=score
  try{localStorage.setItem('don.v3.best',String(score))}catch{}
 }
 return total
}
const recentHits=new Map()
let ramming=0
function targets(){
 return people.concat(traffic.filter(v=>v.driver&&v.driver.visible&&!v.parked&&v!==driving))
}
function knockOut(p){
 for(const [person,time] of recentHits)if(clock-time>20)recentHits.delete(person)
 recentHits.set(p,clock)
 anger=8
 if(recentHits.size>=4)ramming=8
 if(p.driver){
  p.driver.visible=false
  p.speed=p.vx=p.vz=0
  p.parked=true
 }else p.fall=.001
}
const rounds=[]
const ball=new T.IcosahedronGeometry(1,1)
function projectile(cx,cy,target){
 const ray=new T.Raycaster()
 ray.setFromCamera(new T.Vector2(cx*2/innerWidth-1,1-cy*2/innerHeight),camera)
 const grenade=weapon===4
 const range=grenade?16:36
 const aim=target?new T.Vector3(target.x,1,target.z):ray.ray.at(Math.min(range,1.65/Math.max(.01,-ray.ray.direction.y)),new T.Vector3())
 const from=new T.Vector3(x,1.4,z)
 const length=from.distanceTo(aim)
 if(length>range)aim.lerpVectors(from,aim.clone(),range/length)
 if(grenade)aim.y=.12
 const mesh=new T.Mesh(ball,new T.MeshBasicMaterial({color:grenade?0x96ba49:0xff9332,transparent:true}))
 mesh.userData.round=true
 mesh.position.copy(from)
 mesh.scale.setScalar(.16)
 scene.add(mesh)
 rounds.push({mesh,from,aim,grenade,time:0,duration:grenade?1.12:from.distanceTo(aim)/32,radius:grenade?4.5:6})
}
function explosives(dt){
 for(let i=rounds.length-1;i>=0;i--){
  const r=rounds[i],m=r.mesh
  r.time+=dt
  if(!r.burst){
   const f=Math.min(1,r.time/Math.max(.01,r.duration))
   m.position.lerpVectors(r.from,r.aim,f)
   if(r.grenade)m.position.y+=12*f*(1-f)
   if(f<1&&road(m.position.x,m.position.z))continue
   r.burst=true
   r.time=0
   sound(69,.62)
   let points=0
   for(const p of targets()){
    if(p.flight||p.fall||distance(p,m.position)>r.radius)continue
    knockOut(p)
    points+=p.driver||p.rider?20:10
   }
   if(points)award(points)
   m.material.color.set(0xffae31)
  }
  const f=r.time/.45
  m.scale.setScalar(.2+r.radius*Math.sqrt(f))
  m.material.opacity=Math.max(0,.76-f*.76)
  if(f>=1){
   scene.remove(m)
   m.material.dispose()
   rounds.splice(i,1)
  }
 }
}
const marker=new T.Vector3()
function shoot(cx=innerWidth/2,cy=innerHeight/2){
 if(driving||me.flight||mode!=='play'||cooldown>0||reload>0)return
 anger=8
 const spec=arsenal[weapon]
 if(--ammo===0)beginReload()
 cooldown=spec.delay;flash=.16;report(spec)
 $('spark').animate([{opacity:1,transform:'scale(1)'},{opacity:0,transform:'scale(.15)'}],130)
 if(panic<2.9){
  panic=3.7
  for(const p of people)p.escape=Math.atan2(p.x-x,p.z-z)+(Math.random()-.5)*1.7
 }
 let target=null,best=Infinity;const spread=[]
 for(const p of targets()){
  if(p.fall||p.flight||!p.root.visible)continue
  marker.set(p.x,p.driver?1.34:1,p.z).project(camera)
  if(Math.abs(marker.z)>1)continue
  if(![.2,.4,.6,.8].every(t=>road(x+(p.x-x)*t,z+(p.z-z)*t)))continue
  const d=Math.hypot(x-p.x,z-p.z),size=innerHeight/d
  const error=Math.hypot((marker.x+1)*innerWidth/2-cx,((1-marker.y)*innerHeight/2-cy)*.5)
  if(weapon===2&&d<18&&error<Math.max(40,innerHeight*.105))spread.push(p)
  if(error<Math.max(21,size*.46)&&error<best){best=error;target=p}
 }
 $('msg').textContent='ஓடுங்கடா!'
 if(weapon>=4){projectile(cx,cy,target);return}
 if(spread.length){
  const points=spread.reduce((sum,p)=>sum+(p.rider?20:10),0)
  for(const p of spread)knockOut(p)
  $('msg').textContent='அடப்பாவி!  +'+award(points)
 }else if(target){
  knockOut(target)
  $('msg').textContent=(target.driver?'AUTO STOP +':target.rider?'அடப்பாவி!  +':'ஐயையோ!  +')+award(target.rider?20:10)
  sound(1450,.28)
 }
}
function update(p,dt){
 const {root,body,b,rider,i}=p
 const distance=Math.hypot(p.x-x,p.z-z)
 const facing=-(p.x-x)*Math.sin(yaw)-(p.z-z)*Math.cos(yaw)
 root.userData.tilt=0
 if(p.flight){
  const state=tumble(p,dt);root.position.y=state.height;root.rotation.z=-state.tilt*1.52;root.userData.tilt=state.tilt
 }else if(p.fall){
  if(rider&&p.fall<.48&&p.fall+dt>=.48)sound(185,.34)
  p.fall+=dt
  const f=Math.min(1,p.fall/.64)
  if(rider){body.position.x=-f*.65;body.rotation.z=-f*.23;body.position.y=.08+Math.sin(f*pi)*.36}
  root.rotation.z=-f*f*1.53;root.position.y=f*(rider?.35:.22)
  if(rider){p.z+=Math.cos(p.angle)*dt*3*(1-f);p.x+=Math.sin(p.angle)*dt*3*(1-f)}
  b.Head.rotation.y=2*pi*f
  if(facing<(driving?-6:-2)||distance>36||(p.fall>5&&people.every(q=>q.fall))){spawn(p,i);root.visible=false;return}
 }else{
  root.rotation.z=rider?p.lean||0:0;root.position.y=0
  if(rider){body.position.set(0,.08,0);body.rotation.z=0}
  const running=panic>0&&panic<3.25
  if(!rider){
  if(running)p.angle=p.escape
  const speed=p.standing||panic>3.25?0:running?3.65:1.02
  if(!running&&!p.standing&&!p.partner){
   const lane=nearest(p.x,p.z)
   const ahead=at(lane,p.dir*2,p.dir*(3.85+.26*(p.i%4)))
   const desired=Math.atan2(ahead.x-p.x,ahead.z-p.z)
   p.angle+=clamp(angleDiff(desired-p.angle),-dt*2,dt*2)
  }
  const nx=p.x+Math.sin(p.angle)*speed*dt,nz=p.z+Math.cos(p.angle)*speed*dt
  if(!road(nx,nz)&&!running){const q=nearest(p.x,p.z);p.angle=Math.atan2(q.dx*p.dir,q.dz*p.dir)}
  if(road(nx,p.z))p.x=nx
  else p.angle=-p.angle
  if(road(p.x,nz))p.z=nz
  else p.angle=pi-p.angle
  if(running)p.escape=p.angle
  for(const other of people){
   if(other===p||other.rider||other.flight||other.fall)continue
   const dx=p.x-other.x,dz=p.z-other.z
   const gap=Math.hypot(dx,dz)
   if(gap>=.73)continue
   const push=Math.min(dt*1.7,.73-gap)
   const tx=p.x+push*(gap?dx/gap:1),tz=p.z+push*(gap?dz/gap:0)
   if(road(tx,tz)){p.x=tx;p.z=tz}
  }
  if(distance>35){spawn(p,i);root.visible=false;return}
  }
  walk(b,p.standing?0:clock*(running?12:5)+i,rider)
  if(!rider&&!p.standing)root.position.y=.035*Math.abs(Math.sin(clock*(running?12:5)+i))
  const look=Math.atan2(x-p.x,z-p.z)-p.angle
  b.Head.rotation.y=panic>3.25?(3.7-panic)/.45*(2*pi+Math.atan2(Math.sin(look),Math.cos(look))):running?look:p.partner?clamp(angleDiff(Math.atan2(p.partner.x-p.x,p.partner.z-p.z)-p.angle),-.85,.85):Math.sin(clock+i)*.25
 }
 root.position.x=p.x;root.position.z=p.z;root.rotation.y=p.angle
 body.rotation.y=0;root.visible=facing>(driving?-5:-1.5)&&distance<camera.far-1
}
const gun=new T.Group();hero.add(gun)
const weapons=['Pistol','SMG','Pump','Rifle'].map(name=>{
 const weaponModel=asset(name)
 weaponModel.position.set(-.23,1.31,.56)
 gun.add(weaponModel)
 return weaponModel
})
const grenade=new T.Mesh(ball,new T.MeshStandardMaterial({color:0x657637}))
grenade.position.set(-.23,1.32,.68)
grenade.scale.set(.09,.115,.09)
const launcher=new T.Group()
launcher.position.set(-.23,1.38,.34)
for(const [z,radius,length,color] of [[0,.068,1.25,0x293330],[.27,.078,.37,0xa37545],[.68,.12,.28,0x647538],[-.62,.11,.12,0x10181a]]){
 const tube=new T.Mesh(new T.CylinderGeometry(radius,radius,length,12),new T.MeshStandardMaterial({color}))
 tube.rotation.x=pi/2
 tube.position.z=z
 launcher.add(tube)
}
weapons.push(grenade,launcher)
gun.add(grenade,launcher)
function equip(index){
 magazines[weapon]=ammo
 weapon=index
 const spec=arsenal[index]
 ammo=magazines[index];reload=0
 if(!ammo)beginReload()
 gun.userData.tint=spec.tint
 gun.userData.index=index
 weapons.forEach((model,i)=>model.visible=i===index)
 $('weapon').textContent=spec.name+'  ⇄'
 $('weapon').style.borderBottomColor=spec.tint
 sound(710,.075)
}
equip(0)
$('weapon').onclick=()=>equip((weapon+1)%arsenal.length)
$('mute').onclick=()=>{
 muted=!muted;$('mute').textContent=muted?'OFF':'SFX'
 if(muted)silence()
 setVolume()
}
function setVolume(){
 audio?.master.gain.setTargetAtTime(muted||mode!=='play'?0:.8,audio.currentTime,.008)
}
function run(){
 if(!audio&&window.AudioContext){
  try{
   audio=new AudioContext()
   audio.master=audio.createGain()
   audio.master.gain.value=0
   audio.master.connect(audio.destination)
  }catch{audio=null}
 }
 audio?.resume().catch(console.warn);prepare(audio)
 if(audio&&!engine){
  engine=audio.createOscillator();engine.type='sawtooth';hum=audio.createGain();hum.gain.value=0
  const low=audio.createBiquadFilter();low.frequency.value=180
  engine.connect(low).connect(hum).connect(audio.master);engine.start()
 }
 if(mode!=='pause'){
  hint=5;score=panic=flash=x=yaw=pitch=0;z=13
  people.forEach((p,i)=>spawn(p,i,true))
 }
 mode='play';setVolume();$('menu').hidden=true;$('hud').hidden=false
}
function stop(){
 if(mode!=='play')return
 silence();mode='pause';setVolume();$('hud').hidden=true;$('menu').hidden=false
 setTimeout(()=>{if(mode==='pause')audio?.suspend().catch(console.warn)},80)
 $('label').textContent='PAUSED  •  '+score+' POINTS'
 $('start').textContent='RESUME ▶'
 resetInput();stopping=false
}
$('start').disabled=false;$('start').textContent='PLAY  ▶';$('start').onclick=run
$('pause').onclick=()=>stop();window.onblur=()=>stop()
let gait=0,orbit=0,lookTime=0
bindInput({
 playing:()=>mode==='play',
 driving:()=>!!driving,
 fire:shoot,
 pause:()=>mode==='pause'?run():stop(),
 equip,
 look(dx,dy){
  const sensitivity=(zoom?.65:1)*2.7/Math.max(350,innerHeight)
  if(driving){
   orbit=angleDiff(orbit-dx*sensitivity)
   lookTime=clock+.8
  }else{
   yaw-=dx*sensitivity
   pitch=clamp(pitch-dy*sensitivity,-.57,.42)
  }
 }
})
let last=performance.now()
function frame(now){
 requestAnimationFrame(frame)
 const elapsed=(now-last)/1000,dt=Math.min(.08,elapsed);last=now
 if(mode==='pause'||mode==='end')return
 const title=mode==='title'
 clock+=dt
 if(title)for(const v of traffic){v.root.position.set(v.x,0,v.z);v.root.rotation.y=v.angle}
 if(!title){
  hint-=dt
  jump=Math.max(0,jump-dt)
  if(reload>0){reload-=dt;if(reload<=0){ammo=arsenal[weapon].capacity;sound(940,.09)}}
  cooldown=Math.max(0,cooldown-dt)
  if((down('fire')||down('Space'))&&(weapon===1||weapon===3))shoot()
  drawHud()
  panic=Math.max(0,panic-dt);flash=Math.max(0,flash-dt)
  const {forward,right}=axes(!!driving)
  if(!driving)yaw+=dt*2*(Number(down('ArrowLeft'))-Number(down('ArrowRight')))
  if(hum&&!muted){
   const nearest=people.reduce((v,p)=>p.rider&&!p.fall?Math.min(v,Math.hypot(p.x-x,p.z-z)):v,18)
   const hz=driving?48+Math.abs(driving.speed)*(driving.bike?9:5):65+Math.sin(clock*4)*6+18-nearest
   hum.gain.setTargetAtTime(driving?.07:(18-nearest)*.003,audio.currentTime,.045)
   engine.frequency.setTargetAtTime(hz,audio.currentTime,.045)
   if(!driving&&!me.flight&&clock>nextStep&&!jump&&Math.hypot(right,forward)>.2){sound(85,.072);nextStep=clock+(sprint?.24:.39)}
  }
  invulnerable=Math.max(0,invulnerable-dt)
  anger=Math.max(0,anger-dt)
  ramming=Math.max(0,ramming-dt)
  for(const [p,time] of recentHits)if(clock-time>20)recentHits.delete(p)
  explosives(dt)
  if(driving){
   const control=clamp(right,-1,1)
   if(stopping&&Math.abs(driving.speed)<.1)stopping=false
   const brake=stopping||down('brake')||down('Space')
   const impact=move(driving,dt,clamp(forward,-1,1),-control,brake)
   x=driving.x;z=driving.z
   if(clock>lookTime&&!down('view'))orbit*=Math.exp(-dt*4)
   yaw+=angleDiff(driving.angle-pi+orbit-yaw)*(1-Math.exp(-9*dt))
   if(Math.abs(driving.speed)>6&&(brake||Math.abs(control)>.9))skid()
   if(impact>4)sound(110,.31)
   if(impact>8&&driving.bike){
    const v={angle:driving.angle,speed:impact};driving.speed=0;enter(driving,true);hit(me,v)
   }
  }else if(!me.flight){
  const stride=dt*((sprint||down("ShiftLeft"))?7:4)/Math.max(1,Math.hypot(right,forward))
  const nx=x+stride*(right*Math.cos(yaw)-forward*Math.sin(yaw))
  const nz=z-stride*(forward*Math.cos(yaw)+right*Math.sin(yaw))
  if(road(nx,z))x=nx
  if(road(x,nz))z=nz
  }
  simulate(dt)
  Object.assign(me,{x:driving?.x??x,z:driving?.z??z})
  chatter(people,me,clock,panic,audio,muted)
  const jobName=town(me,driving,clock,dt,yaw,audio,muted,award,coach.position)
  if(jobName==='Last Bus')busTravel+=dt*3
  else if(busTravel)busTravel=(busTravel+dt*3)%routes[0].length
  const route=routes[0],index=(12+Math.floor(busTravel))%route.length
  const a=at(route[index],0,-3.8),b=at(route[index],1,-3.8)
  coach.position.set(a.x+(b.x-a.x)*(busTravel%1),0,a.z+(b.z-a.z)*(busTravel%1))
  coach.rotation.y=Math.atan2(b.x-a.x,b.z-a.z)
  coach.visible=Math.hypot(x-a.x,z-a.z)<camera.far
  cargo.visible=jobName==='Cutout'
  tray.visible=jobName==='Tea Run'
  passenger.visible=jobName==='Auto Meter'||jobName==='Last Bus'
  if(driving){
   cargo.rotation.z=driving.steer*.24+Math.sin(clock*5)*.04
   tray.rotation.z=driving.steer*.22
   passengerBones.Head.rotation.y=Math.sin(clock*3)*1.25
  }
  if(driving){x=driving.x;z=driving.z}
  const previousHeight=me.flight?.h
  const landing=me.flight?tumble(me,dt):null
  if(previousHeight>0&&me.flight?.h===0)sound(94,.26)
  if(landing){x=me.x;z=me.z}
  hero.rotation.z=driving?.bike?-driving.steer*driving.speed*.018:-(landing?.tilt||0)*1.49
  hero.userData.tilt=landing?.tilt||0
  hero.visible=!driving||driving.bike
  hero.userData.riding=!!driving
  const pace=Math.min(1,Math.hypot(forward,right))
  gait+=(sprint||down('ShiftLeft')?11:7.8)*pace*dt
  walk(player,pace>.1?gait:0)
  if(driving)walk(player,0,true)
  else{
  player.UpperArmR.quaternion.copy(player.UpperArmR.rest);player.UpperArmR.rotateX(-1.43-flash*.56-pitch*.75)
  player.ForearmR.quaternion.copy(player.ForearmR.rest);player.ForearmR.rotateX(-.15)
  }
  const bob=pace>.1?.034*Math.abs(Math.sin(gait)):0
  hero.position.set(x,landing?landing.height:driving?.bike?.11:Math.sin(jump*pi/.65)*.78+bob,z)
  hero.rotation.y=driving?driving.angle:yaw+pi
  let back=driving?5.55:landing?4:zoom?1.65:2.1
  const side=driving?0:.55
  // Keep the camera inside the street when backing up against a storefront.
  if(driving){
   while(back>2.6&&!road(x+back*Math.sin(yaw),z+back*Math.cos(yaw),-1.3))back-=.3
  }
  camera.position.set(x+back*Math.sin(yaw)+side*Math.cos(yaw),driving?3.15:landing?2.55:1.63,z+back*Math.cos(yaw)-side*Math.sin(yaw))
  camera.rotation.set(driving?-Math.atan2(1.65,back):landing?-.24:pitch-.07,yaw,0,'YXZ')
  $('stats').textContent='★ '+score+(clock<deadline&&streak>1?'   ×'+streak:'')
  $('record').textContent='BEST '+bestScore
  const lowerWeapon=Math.sin(Math.min(1,reload/1.05)*pi)*.55
  if(!driving)player.UpperArmR.rotateX(lowerWeapon)
  // The character's armature uses a downward local Y axis. Track the wrist in model space.
  player.HandR.getWorldPosition(marker)
  hero.worldToLocal(marker)
  gun.rotation.x=lowerWeapon-pitch*.75-flash*.72
  gun.position.set(.23,-1.31,-.54).applyQuaternion(gun.quaternion).add(marker)
  gun.position.y+=.04
  gun.position.z+=.055
  $('msg').hidden=flash<=0&&panic<3.14;$('tip').hidden=hint<=0
  $('aim').style.color=flash?'orange':'white'
 }else{
  const tall=camera.aspect<.85
  camera.position.set(0,1.4,13);camera.rotation.set(tall?-.31:-.12,0,0)
  hero.position.set(tall?.08:.42*camera.aspect,0,tall?11.58:11.47)
  hero.rotation.y=-.32;player.Head.rotation.y=.22+Math.sin(clock)*.12
 }
 footShadow.position.set(hero.position.x,0,hero.position.z)
 footShadow.visible=!driving
 gun.visible=!title&&!driving&&!me.flight
 if(!title&&people.filter(p=>!p.fall).length<7&&people.length<25){
  const body=clone(people[0].body),root=new T.Group()
  const original=people[0].b
  body.traverse(o=>{if(o.isBone)o.quaternion.copy(original[o.name.replaceAll('.','')].rest)})
  root.add(body);scene.add(root)
  const extra={root,body,b:pose(body),rider:false,i:people.length,escape:pi}
  spawn(extra,extra.i);people.push(extra)
 }
 const sorted=sites.map(p=>({p,d:(p.x-x)**2+(p.z-z)**2})).sort((a,b)=>a.d-b.d).slice(0,20)
 for(const tile of chunks)for(const arm of tile.children){
  const kept=sorted.findIndex(entry=>entry.p===arm.userData.site)
  if(kept>=0)arm.userData.slot=sorted.splice(kept,1)[0]
  else arm.userData.slot=null
 }
 let n=0
 for(const tile of chunks){
  for(const arm of tile.children){
   const {p,d}=arm.userData.slot||sorted[n++]
   arm.userData.site=p
   const depth=-(p.x-camera.position.x)*Math.sin(camera.rotation.y)-(p.z-camera.position.z)*Math.cos(camera.rotation.y)
   arm.visible=depth>-16&&d<(camera.far+16)**2
   if(!arm.visible)continue
   arm.userData.decorate(p)
   arm.position.set(p.x,0,p.z)
   arm.rotation.y=Math.atan2(p.dx,p.dz)
  }
 }
 if(context){
  scene.userData.dome.position.copy(camera.position)
  sun.target.position.set(x,0,z);sun.position.set(x-15,16,z-12)
 }
 camera.updateMatrixWorld()
 for(const p of people)update(p,dt)

 if(context&&quality===1&&Math.floor(clock*12)!==Math.floor((clock-dt)*12))renderer.shadowMap.needsUpdate=true
 if(context)renderer.render(scene,camera)
 else renderer.render(scene,camera,people,hero,clock,title,gun)
}
requestAnimationFrame(frame)