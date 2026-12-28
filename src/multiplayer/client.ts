import { defaults, names, seats, mate, takeable, type Config, type Theme } from '../engine/types'
import { setup, wireSetup, readConfig, readOnlineSeat, dot } from '../ui/setup'
import type { Command, Reply, Snapshot } from './protocol'
import { reactions } from './reactions'
import { connectionMessage, monitor, roomsUrl } from './health'
import { icon } from '../ui/icons'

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
function inviteRow(kind: 'play' | 'watch', label: string, note: string) {
  const share = typeof navigator.share === 'function' ? '<button type="button" class="option">Share…</button>' : ''
  return `<div class="invite" data-kind="${kind}"><span>${label}<small>${note}</small></span><button type="button" class="option">Copy</button>${share}<input readonly hidden aria-label="${label}"></div>`
}
export function navigate(hash: string) {
  history.replaceState(null, '', location.pathname + location.search + hash)
  location.reload()
}
export class Online {
  state?: Snapshot
  busy = true
  private watching = location.hash.startsWith('#watch=')
  private id = location.hash.replace(/^#(room|watch)=/, '')
  private socket?: WebSocket
  private pending?: Command
  private availability?: ReturnType<typeof monitor>
  private error = ''
  private offered = false
  private joining = false
  private reactions?: ReturnType<typeof reactions>
  constructor(
    private display: (state: Snapshot) => void,
    private spin: () => void,
    private refresh: () => void,
  ) {}
  get mine() {
    return !this.busy && this.state?.seat === this.state?.game.turn && !!this.state?.started
  }
  open(delay: number, theme: Theme) {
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
    this.reactions = reactions((id) => this.send({ type: 'react', id }))
    const manage = document.createElement('button')
    manage.id = 'manageSeats'
    manage.hidden = true
    manage.textContent = 'Replace offline player…'
    manage.onclick = () => this.managePlayers()
    byId('help').before(manage)
    const share = document.createElement('button')
    share.id = 'shareGame'
    share.type = 'button'
    share.innerHTML = `${icon('share')}Share`
    share.hidden = true
    share.onclick = () => this.shareGame()
    const join = document.createElement('button')
    join.id = 'takeover'
    join.type = 'button'
    join.textContent = 'Join'
    join.hidden = true
    join.onclick = () => this.offerSeats()
    byId('tools').prepend(join, byId('react'), share)
    byId('new').onclick = () => navigate('')
    window.addEventListener('hashchange', () => location.reload())
    if (location.hash === '#online') {
      this.id = ''
      const config = { ...defaults, players: [1, 0, 1, 0] }
      this.panel(
        'New online game',
        nameField + setup(config, true, theme),
        'Create room',
        () => {
          this.pending = {
            type: 'create',
            config: readConfig(form, config),
            name: rememberName(),
            seat: readOnlineSeat(form),
            delay,
            theme: new FormData(form).get('theme') as Theme,
            reactions: true,
          }
          if (!this.availability?.begin()) return
          byId('error').textContent = ''
          this.connect()
        },
      )
      wireSetup(form, config, true)
      this.availability = monitor(form.querySelector<HTMLButtonElement>('#buttons .primary')!, true)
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
  private canJoin(s: Snapshot) {
    return s.started && s.seat === null && !this.watching && takeable(s.game).length > 0
  }
  private offerSeats() {
    const s = this.state!
    const dialog = document.querySelector('dialog')!
    this.offered = this.joining = true
    byId('title').textContent = 'Join this game'
    byId('content').innerHTML = nameField
    ;(byId('nickname') as HTMLInputElement).value = localStorage.getItem(nameKey) ?? ''
    for (const c of takeable(s.game)) {
      const b = document.createElement('button')
      b.className = 'option'
      b.type = 'button'
      b.innerHTML = `${dot(c)} Take over ${seatName(s.game, c)}`
      b.onclick = () => this.send({ type: 'join', seat: c, name: rememberName() })
      byId('content').append(b)
    }
    byId('buttons').innerHTML = '<button type="button">Just watch</button>'
    byId('buttons').querySelector('button')!.onclick = () => dialog.close()
    byId('error').textContent = ''
    form.onsubmit = (e) => e.preventDefault()
    dialog.addEventListener('close', () => (this.joining = false), { once: true })
    dialog.showModal()
  }
  private updatePresence(s: Snapshot) {
    byId('takeover').hidden = !this.canJoin(s)
    byId('shareGame').hidden = !s.started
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
          else if (s.seat === null && !this.watching) content = `<button type="button" id="join${c}">Join</button>`
          else content = 'Waiting…'
        }
        return `<div class="control"><span>${dot(c)}${seatName(s.game, c)}</span>${content}</div>`
      })
      .join('')
    this.panel(
      'Waiting room',
      (s.seat === null && !this.watching ? nameField : '') +
        rows +
        (this.watching ? '' : inviteRow('play', 'Invite to play', 'Can take a seat')) +
        inviteRow('watch', 'Invite to watch', 'Watch only') +
        `<p>${host ? 'Wait for friends or choose how to fill each open seat.' : s.seat === null ? (open && !this.watching ? 'Choose a seat or stay to watch.' : 'Stay to watch the game.') : 'Waiting for the host to start.'}</p>`,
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
    this.wireInvites(s)
  }
  private wireInvites(s: Snapshot) {
    for (const row of form.querySelectorAll<HTMLElement>('.invite')) {
      const watch = row.dataset.kind === 'watch'
      const hash = watch ? `#watch=${s.watchId}` : `#room=${s.id}`
      const url = new URL(hash, location.href).href
      const input = row.querySelector('input')!
      const [copy, share] = row.querySelectorAll('button')
      copy.onclick = async () => {
        try {
          await navigator.clipboard.writeText(url)
          copy.textContent = 'Copied!'
        } catch {
          input.value = url
          input.hidden = false
          input.select()
        }
      }
      if (share)
        share.onclick = async () => {
          try {
            await navigator.share({ title: watch ? 'Watch this Ludo game' : 'Join my Ludo game', url })
          } catch (error) {
            if (!(error instanceof DOMException && error.name === 'AbortError'))
              byId('error').textContent = 'Sharing unavailable. Copy the link instead.'
          }
        }
    }
  }
  private shareGame() {
    const s = this.state!
    const dialog = document.querySelector('dialog')!
    byId('title').textContent = 'Share this game'
    byId('content').innerHTML =
      (!this.watching && takeable(s.game).length
        ? inviteRow('play', 'Invite to play', 'Can take over a computer')
        : '') + inviteRow('watch', 'Invite to watch', 'Watch only')
    byId('buttons').innerHTML = '<button type="button">Close</button>'
    byId('buttons').querySelector('button')!.onclick = () => dialog.close()
    byId('error').textContent = ''
    this.wireInvites(s)
    dialog.showModal()
  }
  send(cmd: Command) {
    if (this.socket?.readyState !== WebSocket.OPEN) return
    this.socket.send(JSON.stringify(cmd))
    if (cmd.type !== 'press' && cmd.type !== 'react') this.busy = true
  }
  private connect() {
    if (this.socket && this.socket.readyState < 2) return
    let socket: WebSocket
    try {
      socket = this.socket = new WebSocket(roomsUrl())
    } catch {
      if (this.availability) this.availability.reset()
      else byId('error').textContent = connectionMessage()
      return
    }
    const timeout = window.setTimeout(() => {
      if (this.socket !== socket) return
      if (this.availability) {
        this.socket = undefined
        this.availability.reset('timeout')
      }
      socket.close()
    }, 5000)
    socket.onopen = () => {
      if (this.id)
        this.send({
          type: 'enter',
          id: this.id,
          reactions: true,
          credentials: JSON.parse(localStorage.getItem('ludo.room.' + this.id) ?? 'null'),
        })
      else if (this.pending) this.send(this.pending)
    }
    socket.onclose = (event) => {
      clearTimeout(timeout)
      if (socket !== this.socket) return
      if (this.availability) {
        this.availability.reset()
        return
      }
      this.busy = true
      byId('status').textContent = 'Disconnected'
      if (this.state?.started) this.refresh()
      else byId('error').textContent = `${connectionMessage()} Retrying…`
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
      clearTimeout(timeout)
      if (socket !== this.socket) return
      const reply: Reply = JSON.parse(e.data)
      if (reply.type === 'credentials') {
        this.availability?.stop()
        this.availability = undefined
        this.id = reply.id
        localStorage.setItem('ludo.room.' + this.id, JSON.stringify(reply.credentials))
        history.replaceState(null, '', '#room=' + this.id)
      } else if (reply.type === 'error') {
        this.error = reply.message
        byId('error').textContent = this.error
        if (!this.id) {
          this.availability?.reset('ready')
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
      else if (reply.type === 'react') {
        if (this.state) this.reactions!.show(this.state, reply.seat, reply.id)
      }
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
          if (this.joining && !this.canJoin(reply)) document.querySelector('dialog')!.close()
          else if (!this.offered && this.canJoin(reply)) this.offerSeats()
          this.display(reply)
          this.reactions!.update(reply)
          if (reply.spinning) this.spin()
        }
        this.error = ''
      }
    }
  }
}
