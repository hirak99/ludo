// Use exactly the same route and browser origin as a real game.
export function roomsUrl() {
  return (
    import.meta.env.VITE_ROOMS_URL ||
    `${location.protocol === 'https:' ? 'wss' : 'ws'}://${location.host}/rooms`
  )
}

type Result = 'ready' | 'timeout' | 'unreachable' | 'offline' | 'cancelled'

// Room IDs are random hex. Looking up an impossible ID exercises the application
// protocol without creating a room, consuming a seat or requiring a new server.
export function probe(signal: AbortSignal): Promise<Result> {
  if (signal.aborted) return Promise.resolve('cancelled')
  if (!navigator.onLine) return Promise.resolve('offline')
  return new Promise((resolve) => {
    let socket: WebSocket | undefined
    const cancel = () => finish('cancelled')
    const timeout = setTimeout(() => finish('timeout'), 5000)
    function finish(result: Result) {
      clearTimeout(timeout)
      signal.removeEventListener('abort', cancel)
      if (socket) {
        socket.onopen = socket.onclose = socket.onerror = null
        socket.close()
      }
      resolve(result)
    }
    signal.addEventListener('abort', cancel)
    try {
      socket = new WebSocket(roomsUrl())
      socket.onopen = () => socket!.send(JSON.stringify({ type: 'enter', id: 'health' }))
      socket.onclose = (event) => finish(event.code === 4001 ? 'ready' : 'unreachable')
      socket.onerror = () => finish('unreachable')
    } catch {
      finish('unreachable')
    }
  })
}

let lastSuccess = -Infinity
export function connectionMessage(result: Result = 'unreachable') {
  if (!navigator.onLine || result === 'offline') return 'This device is offline. Check your network.'
  const host = URL.canParse(roomsUrl()) ? new URL(roomsUrl()).host : 'the game server'
  return result === 'timeout'
    ? `No response from ${host} within 5 seconds.`
    : `Could not connect to ${host}. Check your network or content blocker.`
}

// The action itself becomes Retry on failure. Never retry a room creation:
// a lost response is not proof the server didn't create it.
export function monitor(button: HTMLButtonElement, setup = false) {
  const dialog = button.closest('dialog')!
  // A card button keeps its title and reports state on its status line.
  const status = button.querySelector('[data-status]') ?? button
  const label = status.textContent!
  const note = document.createElement('p')
  note.className = 'connection-note'
  note.setAttribute('role', 'status')
  if (setup) dialog.querySelector('.dialogHeader')!.append(note)
  else button.before(note)
  let controller: AbortController | undefined
  let timer: number | undefined
  let available = false
  let stopped = false
  let creating = false

  function cancel() {
    controller?.abort()
    clearTimeout(timer)
  }
  function show(result: Result) {
    available = result === 'ready'
    button.disabled = false
    button.dataset.connection = available ? 'ready' : 'failed'
    status.textContent = available ? label : setup ? 'Retry connection' : 'Server unreachable · Tap to retry'
    note.textContent = available ? '' : connectionMessage(result)
    if (available) {
      lastSuccess = performance.now()
      if (setup) timer = window.setTimeout(() => check(true), 30000)
    } else lastSuccess = -Infinity
  }
  async function check(background = false, retry = true) {
    cancel()
    if (stopped || !dialog.open || !button.isConnected) return
    controller = new AbortController()
    const { signal } = controller
    if (!background) {
      available = false
      button.disabled = true
      button.dataset.connection = 'checking'
      status.textContent = 'Checking…'
      note.textContent = ''
    }
    const result = await probe(signal)
    if (signal.aborted || stopped || !dialog.open || !button.isConnected) return
    if (retry && result === 'unreachable') {
      timer = window.setTimeout(() => check(background, false), 750)
    } else show(result)
  }
  function retryClick(e: Event) {
    if (available) return
    e.preventDefault()
    e.stopImmediatePropagation()
    check()
  }
  const offline = () => {
    if (!creating) {
      cancel()
      show('offline')
    }
  }
  const online = () => {
    if (!creating) check()
  }
  function stop() {
    stopped = true
    cancel()
    dialog.removeEventListener('close', stop)
    button.removeEventListener('click', retryClick, true)
    window.removeEventListener('offline', offline)
    window.removeEventListener('online', online)
    note.remove()
  }
  button.addEventListener('click', retryClick, true)
  window.addEventListener('offline', offline)
  window.addEventListener('online', online)
  dialog.addEventListener('close', stop, { once: true })
  if (navigator.onLine && performance.now() - lastSuccess < 10000) show('ready')
  else check()
  return {
    begin() {
      if (!available || button.disabled) return false
      cancel()
      button.disabled = true
      creating = true
      status.textContent = 'Creating…'
      return true
    },
    reset(result: 'timeout' | 'unreachable' | 'ready' = 'unreachable') {
      creating = false
      cancel()
      show(result)
    },
    stop,
  }
}
