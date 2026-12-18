import {lines} from './lines.js'
import {distance,angleDiff} from './motion.js'

const el=id=>document.getElementById(id)
let buffer,source,conversation,next=1,turn=0,until=0,voiceEnd=0
const clips=fetch('./tamil.mp3').then(r=>r.arrayBuffer()).catch(()=>null)
export async function prepare(audio){
 if(!buffer&&audio){
  const data=await clips
  if(data)buffer=await audio.decodeAudioData(data.slice(0)).catch(()=>null)
 }
}
export function silence(){
 if(source){const t=source.context.currentTime
  source.level.cancelScheduledValues(t)
  source.level.setTargetAtTime(0,t,.004)
  source.stop(t+.024)
  source=null}
 window.speechSynthesis?.cancel()
}
function say(i,time,audio,muted,volume=1){
 silence()
 const [words,start,length]=lines[i]
 el('speech').textContent=words
 el('speech').style.color=i%2?'#8ff7df':'#fff5cc'
 voiceEnd=time+length+.45
 if(muted||!audio)return
 const synth=window.speechSynthesis
 const voices=synth?.getVoices().filter(v=>/^ta[-_]/i.test(v.lang))
 if(!buffer&&voices?.length){
  const line=new SpeechSynthesisUtterance(words)
  line.lang='ta-IN'
  line.voice=voices[i%2]||voices[0]
  line.volume=volume
  line.pitch=i%2?1.08:.92
  synth.speak(line)
 }else if(buffer){
  source=audio.createBufferSource()
  source.buffer=buffer
  const gain=audio.createGain()
  const t=audio.currentTime
  source.level=gain.gain
  gain.gain.setValueAtTime(0,t)
  gain.gain.linearRampToValueAtTime(volume*.72,t+.012)
  gain.gain.setValueAtTime(volume*.72,t+length-.025)
  gain.gain.linearRampToValueAtTime(0,t+length)
  source.connect(gain).connect(audio.master)
  source.ends=audio.currentTime+length
  source.start(0,start,length)
 }
}
function endChat(time){
 if(conversation){
  for(const p of conversation.pair){
   p.partner=null
   p.standing=false
   p.angle=p.oldAngle
  }
  conversation=null
  silence()
  voiceEnd=0
 }
 next=time+3+Math.random()*3
}
export function chatter(people,me,time,panic,audio,muted){
 const busy=window.speechSynthesis?.speaking&&!muted
 if(time>voiceEnd&&!busy)el('speech').textContent=''
 if(panic||me.flight||conversation?.pair.some(p=>p.flight||p.fall||distance(p,me)>16||distance(p,p.partner)>4)){
  endChat(time)
  el('speech').textContent=''
  return
 }
 if(time<voiceEnd||busy||source&&audio?.currentTime<source.ends)return
 if(conversation){
  if(time<until)return
  if(conversation.reply){endChat(time);return}
  conversation.reply=true
  say(conversation.line+1,time,audio,muted,conversation.volume)
  until=voiceEnd+.6
  return
 }
 if(time<next)return
 next=time+.55
 const near=people.filter(p=>!p.rider&&!p.flight&&!p.fall&&distance(me,p)<13).sort((a,b)=>distance(me,a)-distance(me,b))
 for(const a of near){
  const b=near.find(p=>p!==a&&distance(p,a)<3.8&&distance(p,a)>.7)
  if(!b)continue
  const line=(turn*5%9)*2
  const standing=turn++%2===0
  const volume=Math.max(.2,1-distance(a,me)/17)
  conversation={pair:[a,b],line,volume}
  for(const p of [a,b]){
   p.oldAngle=p.angle
   p.partner=p===a?b:a
   p.standing=standing
   p.angle=standing?Math.atan2(p.partner.x-p.x,p.partner.z-p.z):a.angle
  }
  say(line,time,audio,muted,volume)
  until=voiceEnd+.25
  break
 }
}
export const districts=[
 ['பேருந்து நிலையம்','Bus Stand',0,13],
 ['வெற்றி திரையரங்கம்','Cinema',29,-51],
 ['மலர் சந்தை','Flower Market',67,-14],
 ['கலங்கரை விளக்கம்','Beach',135,-62],
 ['அண்ணா நகர்','Anna Nagar',-58,-94],
 ['தேநீர் கடை','Tea Stall',-8,64]
].map(([ta,name,x,z])=>({ta,name,x,z}))
const jobs=[
 ['Auto Meter',false,2,18],['Tea Run',true,5,20],
 ['Cutout',false,1,23],['Last Bus',false,0,22]
]
let active,vehicle,current=0,paid=0,area
const job=el('job')
job.onclick=()=>{
 if(!vehicle)return
 if(active){active=null;return}
 const options=jobs.filter(j=>j[1]===vehicle.bike)
 let choice=options[vehicle.bike?0:current++%options.length]
 let goal=districts[choice[2]]
 if(distance(vehicle,goal)<15)goal=districts[3]
 active={choice,goal,km:0,tea:6,last:vehicle.speed,started:false}
}
export function town(me,ride,t,dt,yaw,audio,muted,award,coach){
 area=districts.reduce((a,b)=>distance(me,a)<distance(me,b)?a:b)
 el('area').textContent=area.ta+'  ·  ₹'+paid
 vehicle=ride
 job.hidden=!ride
 if(!ride)active=null
 job.textContent=active?'CANCEL':ride?.bike?'TEA RUN':jobs.filter(j=>!j[1])[current%3][0].toUpperCase()
 const nav=el('nav')
 nav.hidden=!active
 if(!active)return
 const a=active,id=a.choice[0]
 a.km+=Math.abs(ride.speed)*dt
 const stress=Math.abs(ride.steer*ride.speed)
 if(id==='Tea Run'&&(stress>7||Math.abs(ride.speed-a.last)>3))a.tea=Math.max(0,a.tea-dt*1.6-.2*(Math.abs(ride.speed-a.last)>3))
 a.last=ride.speed
 if(!a.started){
  a.started=true
  endChat(t)
  say(a.choice[3],t,audio,muted)
 }
 if(id==='Last Bus')a.goal={x:coach.x,z:coach.z,name:'Bus'}
 const d=distance(me,a.goal)
 navigate(me,a.goal)
 const waypoint=route[5]||a.goal
 const bearing=angleDiff(Math.atan2(waypoint.x-me.x,me.z-waypoint.z)+yaw)
 const fare=id==='Tea Run'?Math.ceil(a.tea)*15:id==='Auto Meter'?Math.min(90,40+Math.floor(a.km*.35)):80
 nav.firstChild.style.transform='rotate('+bearing+'rad)'
 nav.lastChild.textContent=a.goal.name+' · '+Math.round(d)+' m · ₹'+fare+(ride.bike?' · ☕ ×'+Math.ceil(a.tea):'')
 if(d<7&&(Math.abs(ride.speed)<2||id==="Last Bus"&&a.km>10)){
  paid+=fare;award(fare);active=null
  el('speech').textContent='வந்தாச்சு!  +₹'+fare
  voiceEnd=t+2
 }else if(d<7)nav.lastChild.textContent='BRAKE TO FINISH'
 return id
}

// Connect nearby road samples at junctions. Recompute the route only as either endpoint moves.
import {samples,nearest,routes} from './roads.js'
const links=new Map(samples.map(p=>{
 const path=routes[p.id]
 const neighbors=[path[(p.i+1)%path.length],path[(p.i+path.length-1)%path.length]]
 for(const q of samples)if(p.id!==q.id&&distance(p,q)<2.6)neighbors.push(q)
 return [p,neighbors]
}))
let route=[]
function navigate(me,goal){
 const start=nearest(me.x,me.z),end=nearest(goal.x,goal.z)
 if(route[0]===start&&route.at(-1)===end)return
 const parent=new Map([[start,null]])
 const queue=[start]
 for(const node of queue){
  if(node===end)break
  for(const neighbor of links.get(node)){
   if(parent.has(neighbor))continue
   parent.set(neighbor,node)
   queue.push(neighbor)
  }
 }
 route=[]
 for(let p=end;p;p=parent.get(p))route.push(p)
 route.reverse()
}
export function guidance(ctx,x,z){
 if(!active||!route.length)return
 ctx.beginPath()
 for(const p of route)ctx.lineTo(90+(p.x-x)*1.65,90+(p.z-z)*1.65)
 ctx.strokeStyle='#ffcf37';ctx.lineWidth=6;ctx.stroke()
 ctx.fillStyle='#fff'
 ctx.beginPath()
 ctx.arc(90+(active.goal.x-x)*1.65,90+(active.goal.z-z)*1.65,7,0,Math.PI*2)
 ctx.fill()
}
