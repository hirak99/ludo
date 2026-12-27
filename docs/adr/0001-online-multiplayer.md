# 0001 — Online multiplayer

**Accepted · 2026-12-27 · Implementation pending at acceptance**

## Context and scope

Friends should be able to play from separate phones by sharing a link. Phones sleep, change networks and reload pages; neither the host's browser nor a persistent connection can be the source of truth. Preserve local play, including pass-and-play, without a backend dependency. Online play is optional and must never overwrite a local save.

Anyone can create a room. Joining requires an invitation, not an account. No public directory, matchmaking, free-text chat or multi-human control from one client. Seated players can send preset reactions: only an index travels, nothing is stored, and each seat is rate limited. This is casual play, not a system for wagering or preventing collaboration between players.

## Deployment

```mermaid
flowchart LR
  B[Browsers] -->|HTTPS assets| G[GitHub Pages]
  B <-->|WSS| C[Cloudflare]
  subgraph VPS
    T[Outbound tunnel] <-->|Loopback| S[Node.js service]
    S --> D[(SQLite)]
  end
  T -->|Outbound connection| C
```

Keep static hosting independent of multiplayer availability. Target a reverse tunnel with TLS at the edge and no public application port. Run the backend under a dedicated non-login account without sudo, with read-only code and a private writable state directory. Keep administrative access separate from player traffic and personal networks. Operational details and secrets do not belong in the repository.

## Software boundaries

```mermaid
flowchart TD
  UI[Board and controls] --> L[Local controller]
  UI --> C[Online client]
  C <-->|Typed WebSocket messages| R[Room controller]
  L --> E[Shared TypeScript rules and AI]
  R --> E
  R --> P[SQLite snapshots and deadlines]
  R --> A[Bounded computer jobs]
  A --> E
```

Use ordinary Node.js, TypeScript, `ws` and SQLite. Reuse the engine for legal moves, all rule variants, computer strength, hints and standings. Clients can predict presentation but cannot set state, choose die values or act for another seat. Serialize changes within each room. Do not block other rooms on expensive computer choices; discard stale results.

## Lobby and lifecycle

```mermaid
stateDiagram-v2
  [*] --> Waiting: Create
  Waiting --> Waiting: Join or configure seats
  Waiting --> Playing: Host starts resolved seats
  Playing --> Playing: Action or reconnect
  Playing --> Finished: Final standings
  Waiting --> Expired: Timeout
  Playing --> Expired: Timeout
  Finished --> Expired: Retention ends
  Expired --> [*]
```

New game offers Local and Online. Host and joiners can enter a display name, remembered locally, with a color fallback. Host chooses any active color, not necessarily Red, and configures rules and speed. Joining players choose open seats. Exactly one human seat per client; a doubles seat controls its two colors. The host explicitly fills vacant seats with computers or removes them where legal, never silently changing the game on Start. Offer copy link and native sharing. Allow read-only spectators, including after start.

```mermaid
sequenceDiagram
  participant H as Host
  participant S as Server
  participant J as Joiner
  H->>S: Create with rules, name and seat
  S-->>H: Room ID, private seat and host tokens
  H-->>J: Invite URL with room ID only
  J->>S: Inspect invitation
  S-->>J: Public lobby snapshot
  J->>S: Claim open seat with display name
  S-->>J: Private seat token
  S-->>H: Updated lobby
```

Use unpredictable room IDs (at least 128 random bits) in the URL fragment. Treat the invitation as a capability to see the room, not permission to control it. Use separate random bearer credentials for seat and host authority. Remember credentials per room in the browser, never broadcast or put them in URLs or logs. Names are untrusted text, not identity. Revoke credentials on replacement or handover.

## Rolls and latency

```mermaid
sequenceDiagram
  participant P as Roller
  participant S as Server
  participant O as Others
  S->>S: Persist one result when rolling becomes mandatory
  S-->>P: State plus private reservation
  S-->>O: State without result
  P->>S: Press
  S-->>O: Start spin
  P->>P: Release and show reserved face
  P->>S: Release
  S->>S: Consume reservation and commit
  S-->>O: Final face and state
  S-->>P: Confirm state
```

Reserve **one** result only when the next action must be a roll, using the configured odds. Never leak it in spectator snapshots. A player inspecting their client can see it early but has no intervening move choice. Persist it across disconnects, retries and restarts; no cancellation or replacement may redraw it. After a press, enforce a maximum hold even on disconnect. Quick taps, keyboard and automatic rolls must work too. Each device animates its own transient faces; if the private value hasn't arrived, keep spinning until confirmation. Do not apply subsequent actions against speculative state.

## Moves and presentation

```mermaid
sequenceDiagram
  participant P as Player
  participant S as Server
  participant O as Other clients
  P->>S: Move intent and expected revision
  S->>S: Check seat, phase, revision and legality
  alt Accepted
    S->>S: Apply engine action and persist next revision
    S-->>P: Snapshot, action and trails
    S-->>O: Snapshot, action and trails
  else Stale or illegal
    S-->>P: Reject and resync
  end
```

Broadcast complete public snapshots rather than fragile incremental deltas. Game state is small; revisions prevent replay and simplify recovery. Include the last action for animation and recent trails for context. Keep the same board orientation for everyone so spoken directions agree. Show names, turn and connectivity. Allow hints, per-device square numbers and automatic rolling; host sets shared pacing. Server controls computers. No online undo, redo, file save/load or mid-game rule edits. Keep offline tools unchanged.

## Recovery

```mermaid
sequenceDiagram
  participant P as Phone
  participant S as Server
  participant D as SQLite
  P--xS: Connection lost
  S->>S: Mark offline, retain seat
  opt Service restart
    S->>D: Load room, reservation and deadlines
    D-->>S: Last committed revision
  end
  P->>S: Resume with private credentials
  S-->>P: Current snapshot and authorized private state
```

Do not forfeit a turn merely because a phone sleeps. Allow host replacement of abandoned seats by computers and eventual transfer of host powers on prolonged absence. Expire abandoned games and retain finished rooms briefly. Resume from committed state, not client history.

## Abuse controls and provisional defaults

Validate every field and action, cap message size and connection counts, enforce per-IP and global limits before expensive work, and trust forwarding headers only from the configured proxy. Account for shared networks. A hidden API address or browser origin check is not authorization.

Initial **proposals**, not protocol guarantees: 5 creations per IP per 10 minutes, 3 active rooms per creator IP, 100 rooms total, 12 connections per IP, 4 KiB inbound messages, 10 messages/second with burst allowance. Empty lobby 10 minutes, waiting room 30 minutes, inactive game 2 hours, total lifetime 24 hours, maximum hold 10 seconds. Tune with measurements. Decide spectator cap, host succession timing, finished retention and exact replacement UX during implementation.

## Alternatives and consequences

- WebRTC depends on connectivity and a live host phone; a hosted database alone leaves authority to browsers. A server costs maintenance but supports reliable recovery and common rules.
- Workers and Durable Objects are viable, but a VPS is already available and standard Node.js avoids provider-specific room APIs. A single server and local SQLite simplify operations but require backups and limit horizontal scaling.
- Rolling on release costs a full round trip. Rolling on press hides only some latency. Sending a queue of future rolls leaks strategic information. One mandatory reservation trades a little persistence complexity for responsive release without revealing future choices.
- Shared links can be forwarded. Limit spectators and room creation, avoid collecting personal data and revisit admission controls if abuse warrants it.
