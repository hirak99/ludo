import { defaults, names, seats, mate, type Config } from '../engine/types'
import { setup, wireSetup, readConfig, dot } from '../ui/setup'
import type { Command, Reply, Snapshot } from './protocol'

const byId = (id: string) => document.getElementById(id)!
const form = byId('form') as HTMLFormElement
const nameKey = 'ludo.online.name'
const nameField =
  '<label class="control">Your name<input id="nickname" maxlength="20" placeholder="Optional"></label>'
function rememberName() {
  const name = (byId('nickname') as HTMLInputElement).value.trim()
  localStorage.setItem(nameKey, name)
  return name
}
function seatName(g: Config, c: number) {
  return g.rules.doubles ? `${names[c]} + ${names[mate(g, c)]}` : names[c]
}
export function navigate(hash: string) {
  history.replaceState(null, '', location.pathname + location.search + hash)
  location.reload()
}
export class Online {
  state?: Snapshot
  busy = true
  private id = location.hash.slice(6)
  private socket?: WebSocket
  private pending?: Command
  private error = ''
  constructor(
    private display: (state: Snapshot) => void,
    private spin: () => void,
    private refresh: () => void,
  ) {}
  get mine() {
    return !this.busy && this.state?.seat === this.state?.game.turn && !!this.state?.started
  }
  open(delay: number) {
    for (const id of [
      'save',
      'load',
      'settings',
      'undo',
      'redo',
      'autoplay',
      'rewind',
      'continue',
      'replay',
      'different',
    ])
      byId(id).hidden = true
    byId('new').textContent = 'Leave room'
    const manage = document.createElement('button')
    manage.id = 'manageSeats'
    manage.hidden = true
    manage.textContent = 'Replace offline player…'
    manage.onclick = () => this.managePlayers()
    byId('help').before(manage)
    byId('new').onclick = () => navigate('')
    window.addEventListener('hashchange', () => location.reload())
    if (location.hash === '#online') {
      this.id = ''
      const config = { ...defaults, players: [1, 0, 1, 0] }
      this.panel(
        'New online game',
        nameField +
          `<label class="control">Your seat<select id="mySeat"></select></label>` +
          setup(config).replaceAll('>Human<', '>Open<'),
        'Create room',
        () => {
          const choice = byId('mySeat') as HTMLSelectElement
          if (!choice.value) throw Error('Choose at least one open seat.')
          this.pending = {
            type: 'create',
            config: readConfig(form, config),
            name: rememberName(),
            seat: Number(choice.value),
            delay,
          }
          this.connect()
        },
      )
      wireSetup(form, config, true)
      const update = () => {
        const choice = byId('mySeat') as HTMLSelectElement
        const old = choice.value
        choice.replaceChildren()
        form.querySelectorAll<HTMLElement>('[data-seat]:not([hidden])').forEach((row) => {
          if (row.querySelector<HTMLInputElement>('input:checked')?.value === '1')
            choice.add(new Option(row.querySelector('.seat-name')!.textContent!, row.dataset.seat))
        })
        if ([...choice.options].some((o) => o.value === old)) choice.value = old
      }
      form.onchange = update
      update()
    } else {
      this.panel('Joining room', '<p>Connecting…</p>')
      this.connect()
    }
  }
  private panel(title: string, body: string, label?: string, submit?: () => void) {
    const dialog = document.querySelector('dialog')!
    const oldName = (byId('nickname') as HTMLInputElement | null)?.value
    byId('title').textContent = title
    byId('content').innerHTML = body
    byId('error').textContent = this.error
    byId('buttons').innerHTML =
      `<button type="button" id="leave">Leave</button>${label ? `<button class="primary">${label}</button>` : ''}`
    byId('leave').onclick = byId('close').onclick = () => navigate('')
    dialog.oncancel = (e) => {
      e.preventDefault()
      navigate('')
    }
    if (byId('nickname'))
      (byId('nickname') as HTMLInputElement).value = oldName ?? localStorage.getItem(nameKey) ?? ''
    form.onsubmit = (e) => {
      e.preventDefault()
      this.error = ''
      try {
        submit?.()
      } catch (err) {
        byId('error').textContent = (err as Error).message
      }
    }
    if (!dialog.open) dialog.showModal()
  }
  private replace(s: Snapshot, c: number) {
    if (
      window.confirm(
        `Replace ${s.names[c]} (${seatName(s.game, c)}) with a computer? They won’t be able to reclaim this seat.`,
      )
    )
      this.send({ type: 'replace', seat: c, revision: s.revision })
  }
  private managePlayers() {
    const s = this.state!
    const dialog = document.querySelector('dialog')!
    byId('title').textContent = 'Offline players'
    byId('content').replaceChildren()
    byId('buttons').replaceChildren()
    byId('error').textContent = ''
    for (const c of s.replaceable) {
      const b = document.createElement('button')
      b.className = 'option'
      b.type = 'button'
      b.textContent = `Replace ${s.names[c]} (${seatName(s.game, c)}) with a computer`
      b.onclick = () => {
        dialog.close()
        this.replace(s, c)
      }
      byId('content').append(b)
    }
    dialog.showModal()
  }
  private updatePresence(s: Snapshot) {
    byId('manageSeats').hidden = s.seat !== s.host || !s.replaceable.length
    byId('status').textContent =
      this.error ||
      (s.seat === null
        ? 'Spectating'
        : `Online · You: ${seatName(s.game, s.seat)}${s.host === s.seat ? ' · Host' : ''}`)
  }
  private lobby(s: Snapshot) {
    const previous = new FormData(form)
    const host = s.seat === s.host
    let open = false
    const rows = seats(s.game)
      .map((c) => {
        let content = ''
        if (s.game.players[c] === 2) content = 'Computer'
        else if (s.names[c]) content = `<span id="label${c}"></span>`
        else {
          open = true
          if (host)
            content = `<select name="vacant${c}" aria-label="${names[c]}"><option value="">Waiting…</option><option value="2">Computer</option>${s.game.rules.partner ? '' : '<option value="0">Off</option>'}</select>`
          else if (s.seat === null) content = `<button type="button" id="join${c}">Join</button>`
          else content = 'Waiting…'
        }
        return `<div class="control"><span>${dot(c)}${seatName(s.game, c)}</span>${content}</div>`
      })
      .join('')
    this.panel(
      'Waiting room',
      (s.seat === null ? nameField : '') +
        rows +
        `<button class="option" type="button" id="copyInvite">Copy invite link</button><input readonly id="invite" hidden>${typeof navigator.share === 'function' ? '<button type="button" class="option" id="shareInvite">Share…</button>' : ''}<p>${host ? 'Wait for friends or choose how to fill each open seat.' : s.seat === null ? (open ? 'Choose a seat or stay to watch.' : 'Stay to watch the game.') : 'Waiting for the host to start.'}</p>`,
      host ? 'Start game' : undefined,
      () => {
        if (!host) return
        const vacant: Record<number, number> = {}
        for (const c of seats(s.game)) {
          const v = new FormData(form).get('vacant' + c)
          if (v === '') throw Error('Wait for friends or choose how to fill each open seat.')
          if (v !== null) vacant[c] = Number(v)
        }
        this.send({ type: 'start', revision: s.revision, vacant })
      },
    )
    for (const c of seats(s.game)) {
      const vacant = form.querySelector<HTMLSelectElement>(`select[name="vacant${c}"]`)
      if (vacant) vacant.value = String(previous.get('vacant' + c) ?? '')
      const label = byId('label' + c)
      if (label) {
        label.textContent = s.names[c] + (c === s.seat ? ' (you)' : '') + (c === s.host ? ' · Host' : '')
        if (s.offline.includes(c)) {
          label.classList.add('offline')
          label.append(' · Offline')
          if (host && s.replaceable.includes(c)) {
            const b = document.createElement('button')
            b.type = 'button'
            b.textContent = 'Replace…'
            b.onclick = () => this.replace(s, c)
            label.append(b)
          }
        }
      }
      if (byId('join' + c))
        byId('join' + c).onclick = () => this.send({ type: 'join', seat: c, name: rememberName() })
    }
    if (byId('shareInvite'))
      byId('shareInvite').onclick = async () => {
        try {
          await navigator.share({ title: 'Join my Ludo game', url: location.href })
        } catch (error) {
          if (!(error instanceof DOMException && error.name === 'AbortError'))
            byId('error').textContent = 'Sharing unavailable. Copy the invite link instead.'
        }
      }
    byId('copyInvite').onclick = async () => {
      try {
        await navigator.clipboard.writeText(location.href)
        byId('copyInvite').textContent = 'Copied!'
      } catch {
        const input = byId('invite') as HTMLInputElement
        input.value = location.href
        input.hidden = false
        input.select()
      }
    }
  }
  send(cmd: Command) {
    if (this.socket?.readyState !== WebSocket.OPEN) return
    this.socket.send(JSON.stringify(cmd))
    if (cmd.type !== 'press') this.busy = true
  }
  private connect() {
    if (this.socket && this.socket.readyState < 2) return
    const socket = (this.socket = new WebSocket(
      `${location.protocol === 'https:' ? 'wss' : 'ws'}://${location.host}/rooms`,
    ))
    socket.onopen = () => {
      if (this.id)
        this.send({
          type: 'enter',
          id: this.id,
          credentials: JSON.parse(localStorage.getItem('ludo.room.' + this.id) ?? 'null'),
        })
      else if (this.pending) this.send(this.pending)
    }
    socket.onclose = (event) => {
      if (socket !== this.socket) return
      this.busy = true
      byId('status').textContent = 'Disconnected'
      if (this.state?.started) this.refresh()
      else byId('error').textContent = this.id ? 'Reconnecting…' : 'Connection failed. Try again.'
      if (event.code >= 4000 || event.code === 1008) {
        if (event.code === 4002) {
          localStorage.removeItem('ludo.room.' + this.id)
          this.error = 'Your seat is no longer available. You can still watch.'
          this.connect()
          return
        }
        this.panel('Room unavailable', '<p id="roomNotice"></p>')
        byId('roomNotice').textContent = event.reason || 'Please try again later.'
        return
      }
      if (this.id) setTimeout(() => this.connect(), 1500)
    }
    socket.onmessage = (e) => {
      const reply: Reply = JSON.parse(e.data)
      if (reply.type === 'credentials') {
        this.id = reply.id
        localStorage.setItem('ludo.room.' + this.id, JSON.stringify(reply.credentials))
        history.replaceState(null, '', '#room=' + this.id)
      } else if (reply.type === 'error') {
        this.error = reply.message
        byId('error').textContent = this.error
        if (!this.id) {
          this.socket = undefined
          socket.close()
        }
      } else if (reply.type === 'presence') {
        const s = this.state
        if (!s) return
        s.host = reply.host
        s.offline = reply.offline
        s.replaceable = reply.replaceable
        if (!s.started) this.lobby(s)
        else {
          this.updatePresence(s)
          this.refresh()
        }
      } else if (reply.type === 'spin') this.spin()
      else {
        const previous = this.state
        this.state = reply
        this.busy = false
        if (!reply.started) this.lobby(reply)
        else {
          if (!previous?.started) {
            const dialog = document.querySelector('dialog')!
            dialog.oncancel = null
            byId('close').onclick = () => dialog.close()
            form.onchange = null
            dialog.close()
          }
          this.updatePresence(reply)
          this.display(reply)
          if (reply.spinning) this.spin()
        }
        this.error = ''
      }
    }
  }
}
