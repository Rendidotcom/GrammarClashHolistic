# Security Summary

**Reviewed Files**: 9
**Issues Resolved**: 5

### Issues Resolved
| Area | File | Line | What Was Happening | Impact | Status | How It Was Fixed |
|---|---|---|---|---|---|---|
| Client-Trusted Economy & Coins | `server.ts` | 780 | Clients could submit arbitrary coin balances and unvalidated item quantities via `lobby:join` and `economy:sync`. | High | Fixed | Removed client coin authority (`coins` only change via server-verified minting, tech fees, market, and trades) and enforced item allowlists plus per-sync gain rate limits. |
| Account Impersonation | `server.ts` | 730 | Any WebSocket client could join with another player's `personalId` without proof of ownership. | High | Fixed | Added per-profile cryptographic `accountSecret` verified by SHA-256 hash on the server during `lobby:join` and closed stale duplicate sockets. |
| Missing Admin Brute-Force Protection | `server.ts` | 583 | `/api/admin/login` and `/api/admin/claim` accepted unlimited passcode guesses per IP. | Medium | Fixed | Added a per-IP sliding-window rate limiter (8 attempts per 5 minutes) returning HTTP 429 on excess retries. |
| Unbounded WebSocket Payloads & Spam | `server.ts` | 693 | The `/ws` server accepted default 100 MiB messages with no per-socket message rate cap. | Medium | Fixed | Added `maxPayload: 16 * 1024` (16 KB) on `WebSocketServer` and a per-socket message/chat rate limiter. |
| Spreadsheet Formula Injection | `src/services/driveSheets.ts` | 80 | Player IDs, names, and question text were appended with `valueInputOption=USER_ENTERED`, allowing leading `=` or `+` characters to evaluate as formulas. | Medium | Fixed | Escaped leading formula characters (`=`, `+`, `-`, `@`, tab, CR), switched Sheets writes to `valueInputOption=RAW`, and restricted Drive folder IDs to safe characters. |

### Safeguards Verified
| Area | File | How It's Protected |
|---|---|---|
| Developer & Admin Secrets | `server.ts`, `.env.example` | Admin passcode (`ADMIN_INPUT_CODE`), DB URL (`DATABASE_URL`), and signing secrets stay strictly in server `process.env` and memory, never in client bundles. |
| Firebase & Google OAuth | `firebase-applet-config.json`, `src/services/googleAuth.ts` | Only public Firebase web app identifiers are bundled in the browser; OAuth access tokens remain strictly in JS memory (never `localStorage`). |
| Database Queries | `src/server/database.ts` | All PostgreSQL queries use parameterized `$1..$N` bindings and fall back safely to in-memory storage if unreachable. |
| UI Rendering | `src/components/TechOnlineGame.tsx` | All player chat, names, and marketplace entries render via React text bindings without `innerHTML` or raw HTML injection. |

## PoC Verification

### 1. Client-Side Coin & Inventory Tampering (`economy:sync`)

#### Summary
| Field | Value |
|---|---|
| Issue Type | Client-Side Economy Tampering |
| Impact | High |
| Affected File | `server.ts:822` |
| Test Scenario | WebSocket client sends `{"type":"economy:sync","coins":9999999,"inventory":{"panel_surya":9999,"fake_admin_item":500}}` |

#### How It Was Fixed
Removed coin authority from `economy:sync`, restricted items to the `VALID_ITEM_IDS` allowlist from `src/gameData.ts`, and capped item gains to at most 8 units per item per sync and 40 units per 10-second window.

#### Step-by-Step Trace
| Step | What Happens in the Code | Outcome |
|---|---|---|
| 1 | Payload arrives at `wss.on('message')` in `server.ts` | Parsed safely under 16 KB `maxPayload` |
| 2 | Reaches `type === 'economy:sync'` handler at `server.ts:822` | `msg.coins` is completely ignored; `fake_admin_item` is dropped by `sanitizeInventory` (`VALID_ITEM_IDS`) |
| 3 | Inventory delta check caps `panel_surya` gain from `0` to `<= 8` within the 40-item window | **Handled Safely** |

#### Conclusion
**Fix Verified** — A malicious client can no longer mint coins or inject arbitrary items via WebSocket messages.

---

### 2. Player Account Hijacking (`lobby:join`)

#### Summary
| Field | Value |
|---|---|
| Issue Type | Missing Session Ownership Check |
| Impact | High |
| Affected File | `server.ts:724` |
| Test Scenario | Second client sends `{"type":"lobby:join","personalId":"TO-RENDI","accountSecret":"wrong-secret-000000"}` |

#### How It Was Fixed
Clients generate a persistent random `accountSecret` per profile and the server registers its SHA-256 digest on first join, rejecting mismatched subsequent joins for that `personalId`.

#### Step-by-Step Trace
| Step | What Happens in the Code | Outcome |
|---|---|---|
| 1 | Hijack attempt enters `type === 'lobby:join'` at `server.ts:710` | Reads `personalId` and hashes `accountSecret` |
| 2 | `registeredHash && registeredHash !== secretHash` evaluates true at `server.ts:720` | Rejects join with notice and closes socket (`1008`) |
| 3 | Legitimate player's economy and parcels remain untouched | **Handled Safely** |

#### Conclusion
**Fix Verified** — Another user cannot take over an active player's `personalId`, wallet, or marketplace listings.

---

### 3. Admin Passcode Brute-Force (`/api/admin/login`)

#### Summary
| Field | Value |
|---|---|
| Issue Type | Missing Rate Limiting |
| Impact | Medium |
| Affected File | `server.ts:600` |
| Test Scenario | Automated script sends 10 rapid `POST /api/admin/login` requests with `{ "code": "guess..." }` |

#### How It Was Fixed
Added `checkAdminRateLimit(req)` tracking per-IP attempts in a 5-minute window and returning HTTP 429 after 8 attempts.

#### Step-by-Step Trace
| Step | What Happens in the Code | Outcome |
|---|---|---|
| 1 | Request hits `app.post('/api/admin/login')` at `server.ts:600` | Calls `checkAdminRateLimit(req)` |
| 2 | On attempt #9 within 5 minutes, `entry.count >= 8` returns `false` at `server.ts:244` | Responds `429 Too Many Requests` before password verification |
| 3 | Guessing loop is halted | **Handled Safely** |

#### Conclusion
**Fix Verified** — Rapid automated passcode guessing against the Admin panel is blocked.

---

### 4. WebSocket Oversized Payload & Flood DoS (`/ws`)

#### Summary
| Field | Value |
|---|---|
| Issue Type | Missing Payload Size & Message Rate Limits |
| Impact | Medium |
| Affected File | `server.ts:693` |
| Test Scenario | Client sends a 1 MB JSON frame or 100 chat/move messages in 1 second |

#### How It Was Fixed
Bounded `WebSocketServer` `maxPayload` to `16 * 1024` bytes and added a 25-messages/sec socket window plus 400ms chat cooldown.

#### Step-by-Step Trace
| Step | What Happens in the Code | Outcome |
|---|---|---|
| 1 | Frame > 16 KB arrives at `/ws` | Rejected immediately at transport layer by `ws` `maxPayload` |
| 2 | Burst > 25 messages/sec hits `if (msgWindowCount > 25) return;` at `server.ts:708` | Excess messages dropped before JSON parsing |
| 3 | Server event loop and memory remain stable | **Handled Safely** |

#### Conclusion
**Fix Verified** — Oversized WebSocket frames and rapid message floods cannot exhaust server memory or spam channels.

---

### 5. Google Sheets Formula Injection (`driveSheets.ts`)

#### Summary
| Field | Value |
|---|---|
| Issue Type | Spreadsheet Formula Injection |
| Impact | Medium |
| Affected File | `src/services/driveSheets.ts:80` |
| Test Scenario | Player sets `playerName` to `=HYPERLINK("https://evil.example","Click")` and triggers login log export |

#### How It Was Fixed
Added `sanitizeSheetCell` to prefix leading `=`, `+`, `-`, `@`, `\t`, or `\r` with `'` and switched Google Sheets append calls to `valueInputOption=RAW`.

#### Step-by-Step Trace
| Step | What Happens in the Code | Outcome |
|---|---|---|
| 1 | Login entry passes into `appendLoginLogToSheet` at `src/services/driveSheets.ts:219` | Each string field passes through `sanitizeSheetCell` |
| 2 | `=HYPERLINK(...)` is prefixed as `'=HYPERLINK(...)` and sent with `valueInputOption=RAW` | Treated strictly as plain text literal |
| 3 | Formula does not execute in Google Sheets | **Handled Safely** |

#### Conclusion
**Fix Verified** — Untrusted player text cannot execute formulas in exported spreadsheets.
