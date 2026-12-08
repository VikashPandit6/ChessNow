# CHESS NOW — API Contract (v1)

Track B. Base URL `https://api.chessnow.app/api/v1`. JSON only. Auth = `access_token`
HTTP-only cookie + `X-CSRF-Token` header on state-changing calls.
Errors use RFC 7807 `application/problem+json`:

```json
{ "type": "https://chessnow.app/errors/illegal-move", "title": "Illegal move",
  "status": 422, "detail": "e2e5 is not legal in this position", "instance": "/games/…/moves" }
```

Conventions: cursor pagination (`?cursor=&limit=`), `Idempotency-Key` on creating POSTs,
`429` responses carry `Retry-After`, all timestamps ISO-8601 UTC.

## Auth

| Method | Path | Purpose |
|---|---|---|
| POST | `/auth/register` | `{email,username,password}` → sets cookies, returns profile |
| POST | `/auth/login` | `{email,password}` → cookies + profile |
| POST | `/auth/refresh` | rotates refresh token family |
| POST | `/auth/logout` | revokes session family |
| POST | `/auth/password/forgot` | always 202 (no account enumeration) |
| POST | `/auth/password/reset` | `{token,newPassword}` |
| GET | `/auth/google` → `/auth/google/callback` | OAuth2 code flow |

Rate limits: login 10/15 min/IP+account, register 5/hour/IP, reset 3/hour/account.

## Users

| Method | Path | Purpose |
|---|---|---|
| GET | `/users/me` | profile + preferences + ratings |
| PATCH | `/users/me` | display name, bio, country, preferences |
| PUT | `/users/me/avatar` | multipart image (≤2 MB, jpeg/png/webp) |
| GET | `/users/{username}` | public profile + ratings + recent games |
| GET | `/users/{username}/stats` | win/draw/loss, accuracy trend, motif breakdown |

## Games

| Method | Path | Purpose |
|---|---|---|
| POST | `/games` | `{mode, color?, timeControl, engineLevel?}` → game |
| GET | `/games?status=&cursor=` | my games |
| GET | `/games/{id}` | game + participants + PGN |
| GET | `/games/{id}/moves?afterSeq=` | move list (also used for reconnect) |
| POST | `/games/{id}/resign` | `{}` |
| POST | `/games/{id}/draw/offer` · `/draw/accept` · `/draw/decline` | draw negotiation |
| POST | `/games/{id}/abort` | only before 2 plies |
| POST | `/games/{id}/rematch` | returns new game |
| GET | `/games/{id}/pgn` | `text/plain` PGN download |

## Rooms / invitations

| Method | Path | Purpose |
|---|---|---|
| POST | `/rooms` | `{color: 'white'\|'black'\|'random', timeControl}` → `{gameId, code, joinUrl, expiresAt}` |
| POST | `/rooms/{code}/join` | joins if seat free and not expired |
| GET | `/rooms/{code}` | preview (host name, time control, seats) |

## Matchmaking

| Method | Path | Purpose |
|---|---|---|
| POST | `/queue` | `{timeControl}` → queued |
| DELETE | `/queue` | cancel |
| GET | `/queue/status` | `{state: 'queued'\|'matched', gameId?, waitedMs}` |

## Analysis

| Method | Path | Purpose |
|---|---|---|
| POST | `/analysis/games/{gameId}` | enqueue full-game report → `{analysisId, status}` |
| GET | `/analysis/{analysisId}` | `{status, accuracy, counts, variations, evalGraph}` |
| POST | `/analysis/positions` | `{fen, multipv=3, depth≤22}` → lines (rate limited 30/min) |

Analysis responses always include `engine: {name, version, depth}` and
`accuracy.method` so the UI can state how numbers were produced.

## Positions (screenshot solver)

| Method | Path | Purpose |
|---|---|---|
| POST | `/positions/upload` | multipart image → `{positionId, status:'processing'}` (8 MB cap) |
| GET | `/positions/{id}` | `{detectedFen, orientation, perSquareConfidence, warnings}` |
| PATCH | `/positions/{id}` | `{confirmedFen, sideToMove, castling, epSquare}` → validated FEN |
| POST | `/positions/{id}/analyze` | engine analysis of the confirmed position |
| DELETE | `/positions/{id}` | deletes image immediately |

Server returns `warnings[]` (e.g. `no-check-plausibility`, `two-kings-missing`) and never a
recommendation while `status != confirmed`.

## Puzzles & learning

`GET /puzzles/daily`, `GET /puzzles/random?motif=&rating=`, `POST /puzzles/{id}/attempt`,
`GET /puzzles/stats`, `GET /courses`, `GET /courses/{slug}`, `GET /lessons/{id}`,
`POST /lessons/{id}/progress`.

## Social & competition

`GET/POST /friends`, `DELETE /friends/{userId}`, `POST /friends/requests`,
`POST /friends/requests/{id}/accept|decline`, `POST /users/{id}/block`,
`GET /leaderboards?pool=&period=`, `GET /tournaments`, `POST /tournaments/{id}/join`,
`GET /tournaments/{id}/standings`, `GET /notifications`, `POST /notifications/read`.

## WebSocket (STOMP over `/ws`, SockJS optional)

Handshake requires a valid session cookie; `SUBSCRIBE` authorization is enforced per game/room.

Client → server:
- `/app/game/{id}/move` `{clientMoveId, uci, expectedPly}`
- `/app/game/{id}/resign` `{}`
- `/app/game/{id}/draw` `{action:'offer'|'accept'|'decline'}`
- `/app/game/{id}/sync` `{lastSeq}`

Server → client `/topic/game/{id}` — every event has a monotonic `seq`:

```json
{ "seq": 17, "type": "move",
  "move": { "ply": 17, "color": "w", "uci": "g1f3", "san": "Nf3", "fen": "…" },
  "clocks": { "w": 178430, "b": 179880, "running": "b" },
  "status": "active" }
```

Event types: `move`, `clock`, `draw_offer`, `draw_declined`, `resign`, `game_over`, `presence`,
`rematch`. `sync` replies from stored moves ⇒ reconnect is always consistent; `expectedPly`
mismatch ⇒ `409` so the client refetches instead of corrupting the game.

## Engine adapter (internal, not HTTP)

`EngineClient` (client) and `EngineService` (server) expose the same shape so either side can serve:

```ts
init(): Promise<void>
setStrength(opts: { elo?: number; depth?: number; moveTimeMs?: number }): void
analyse(req: { fen: string; multipv?: number; depth?: number; movetimeMs?: number }): Promise<EngineLine[]>
stop(): void
quit(): void
```

```ts
type EngineLine = {
  multipv: number; depth: number; seldepth?: number;
  scoreCp?: number; scoreMate?: number; pv: string[]; nodes?: number; nps?: number;
};
```

## Fair-play rules encoded in the API

- `mode='matchmaking'` or rated `private` games: `/analysis/*` and `/positions/*/analyze` are
  rejected (`403`) for the live game's position while it is `active`.
- Assistance in unrated friend games requires both participants to set
  `assistanceConsent=true` on the game; otherwise the same `403` applies.
- Suspicious-pattern detection produces advisory flags for review — never automatic bans.
