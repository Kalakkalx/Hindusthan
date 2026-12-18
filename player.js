const lifetime = 48 * 60 * 60 * 1000
const randomId = () => Array.from(crypto.getRandomValues(new Uint8Array(16)), n => n.toString(16).padStart(2,'0')).join('')
const key = 'hindusthan.player.v1'
const endpoint = 'https://kalakkal1-d6e19-default-rtdb.asia-southeast1.firebasedatabase.app/'
const dialog = document.querySelector('#welcome')
const field = document.querySelector('#nickname')
const valid = name => typeof name === 'string' && name.length <= 32 &&
  /[\p{L}\p{N}]/u.test(name) && !/[<>\p{Cc}\u202a-\u202e\u2066-\u2069]/u.test(name)
let player, busy = false
try {
  const saved = JSON.parse(localStorage.getItem(key))
  if (valid(saved?.name) && /^[a-f0-9]{32}$/.test(saved.id)) player = saved
} catch {}

function remember() {
  try { localStorage.setItem(key, JSON.stringify(player)) }
  catch { console.warn('Browser storage unavailable. Name will be requested next visit.') }
}

async function sync() {
  if (!player || player.saved || busy) return
  busy = true
  const controller = new AbortController()
  const timer = setTimeout(() => controller.abort(), 10000)
  try {
    const path = 'hindusthanDon/players/' + player.id
    const record = {name: player.name}
    // Only registrations made with the public notice can post to General.
    const announce = player.shareUntil > Date.now() && /^[a-f0-9]{32}$/.test(player.messageId)
    const body = announce ? {
      [path]: record,
      ['messages/don_' + player.messageId]: {
        type: 'system',
        text: '🎮 ' + player.name + ' joined Hindusthan Don!',
        timestamp: player.shareUntil - lifetime,
        expiresAt: player.shareUntil
      }
    } : record
    // A single atomic update with stable keys prevents duplicate posts on retries.
    const response = await fetch(endpoint + (announce ? '' : path) + '.json?print=silent', {
      method: announce ? 'PATCH' : 'PUT', body: JSON.stringify(body), signal: controller.signal
    })
    if (!response.ok) throw Error('Firebase HTTP ' + response.status)
    player.saved = true
    remember()
  } catch (error) {
    console.warn('Chatterbox save pending', error)
    setTimeout(sync, 60000)
  } finally {
    clearTimeout(timer)
    busy = false
  }
}
window.addEventListener('online', sync)
if (player) sync()
else {
  dialog.showModal()
  dialog.oncancel = event => event.preventDefault()
  dialog.onkeydown = event => event.stopPropagation()
  field.oninput = () => field.setCustomValidity('')
  dialog.querySelector('form').onsubmit = event => {
    event.preventDefault()
    const name = field.value.trim().normalize('NFC')
    if (!valid(name)) {
      field.setCustomValidity('Include a letter or number. Avoid angle brackets and control characters.')
      field.reportValidity()
      return
    }
    player = {id: randomId(), name, messageId: randomId(), shareUntil: Date.now() + lifetime}
    remember()
    dialog.close()
    sync()
  }
}
