const get = id => document.getElementById(id)
const stick = get('stick')
const knob = stick.firstElementChild
const view = get('view')
const pressed = new Set()
const owners = new Map()
let axisX = 0
let axisY = 0
let drag = null

export const down = key => pressed.has(key) || owners.has(key)

export function resetInput() {
  pressed.clear()
  for (const [id, pointer] of owners) {
    const node = get(id)
    if (node.hasPointerCapture(pointer)) node.releasePointerCapture(pointer)
    node.classList.remove('pressed')
  }
  owners.clear()
  axisX = axisY = 0
  knob.style.transform = ''
  drag = null
}

export function axes(driving) {
  const left = down('KeyA') || (driving && down('ArrowLeft'))
  const right = down('KeyD') || (driving && down('ArrowRight'))
  const up = down('KeyW') || down('ArrowUp') || down('gas')
  const back = down('KeyS') || down('ArrowDown') || down('reverse')
  return {
    right: axisX + Number(right) - Number(left),
    forward: Number(up) - Number(back) - (driving ? 0 : axisY)
  }
}

function hold(id, start, move, release) {
  const node = get(id)
  node.onpointerdown = e => {
    if (owners.has(id) || e.button !== 0) return
    node.setPointerCapture(e.pointerId)
    node.classList.add('pressed')
    owners.set(id,e.pointerId)
    start?.(e)
  }
  node.onpointermove = e => {
    if (owners.get(id) === e.pointerId) move?.(e)
  }
  node.onpointerup = node.onpointercancel = node.onlostpointercapture = e => {
    if (owners.get(id) !== e.pointerId) return
    owners.delete(id)
    node.classList.remove('pressed')
    release?.(e)
  }
}

export function bindInput({playing, driving, fire, look, pause, equip}) {
  function steer(e) {
    const r = stick.getBoundingClientRect()
    const dx = e.clientX - r.left - r.width / 2
    const dy = driving() ? 0 : e.clientY - r.top - r.height / 2
    const travel = (r.width - knob.offsetWidth) / 2
    const length = Math.hypot(dx,dy)
    const strength = Math.max(0, Math.min(1, (length / travel - .11) / .89))
    axisX = strength * dx / (length || 1)
    axisY = strength * dy / (length || 1)
    knob.style.transform = 'translate('+axisX*travel+'px,'+axisY*travel+'px)'
  }
  hold('stick',steer,steer,()=>{
    axisX = axisY = 0
    knob.style.transform = ''
  })
  for (const id of ['gas','brake','reverse']) hold(id)
  hold('fire',()=>fire())
  hold('view',e=>{
    drag = {x:e.clientX, y:e.clientY, distance:0, time:e.timeStamp}
  },e=>{
    if (!drag) return
    const dx = e.clientX-drag.x
    const dy = e.clientY-drag.y
    drag.distance += Math.hypot(dx,dy)
    drag.x = e.clientX
    drag.y = e.clientY
    if (drag.distance>4) look(dx,dy)
  },e=>{
    if (drag && e.type==='pointerup' && drag.distance<7 && e.timeStamp-drag.time<350) fire(e.clientX,e.clientY)
    drag = null
  })
  view.oncontextmenu = e => e.preventDefault()
  window.onkeydown = e=>{
    if (e.code==='Escape' && !e.repeat) return pause()
    if (!playing() || e.ctrlKey || e.metaKey || e.altKey) return
    if (e.code==='Space'||e.code.startsWith('Arrow')) e.preventDefault()
    if (e.repeat) return
    pressed.add(e.code)
    if (e.code==='KeyE') get('ride').click()
    if (driving()) {
      if (e.code==='KeyH') get('beep').click()
      return
    }
    if (e.code==='Space') fire()
    if (e.code==='KeyR') get('reload').click()
    if (e.code==='KeyQ') get('weapon').click()
    if (e.code==='KeyJ') get('jump').click()
    if (e.code==='KeyZ') get('zoom').click()
    if (/^Digit[1-6]$/.test(e.code)) equip(Number(e.code.slice(-1))-1)
  }
  window.onkeyup = e=>pressed.delete(e.code)
  document.onvisibilitychange = ()=>{if(document.hidden && playing()) pause()}
  window.addEventListener('orientationchange',resetInput)
}
