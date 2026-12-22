// Copyright © 2025 William Lay
// Licensed under the PolyForm Noncommercial License 1.0.0

/**
 * Automated play-through harness. Drives the real app in a real browser,
 * playing whole games by clicking through every modal the way a player would,
 * and reports crashes (console/page errors) and soft-locks (turns that stop
 * progressing). See docs/playtesting.md for usage and how to read the output.
 */

import { chromium } from 'playwright-core'
import { createServer } from 'vite'
import fs from 'node:fs'
import path from 'node:path'
import { parseArgs } from 'node:util'

const { values: opts } = parseArgs({
  options: {
    games: { type: 'string', default: '3' },
    steps: { type: 'string', default: '500' },
    players: { type: 'string' }, // fixed count; default cycles 4, 5, 6
    seed: { type: 'string', default: '1' },
    out: { type: 'string', default: 'playtest-results' },
    url: { type: 'string' }, // use an already-running server instead of starting one
    headed: { type: 'boolean', default: false }
  }
})

const GAMES = Number(opts.games)
const STEPS = Number(opts.steps)
const OUT = path.resolve(opts.out)
const SAVE_KEY = 'communistopoly-save'
/** Must match SOFT_LOCK_GUARD_TAG in src/utils/softLockGuard.ts. */
const SOFT_LOCK_GUARD_TAG = '[soft-lock guard]'
/** Unchanged state for this many steps is logged as a possible stall (timed result screens trigger it briefly). */
const STALL_WARN_STEPS = 6
/** Unchanged state for this many steps is a soft-lock: the game cannot continue. */
const SOFT_LOCK_STEPS = 25
/** Buttons a player is most likely to press to move the game on. */
const PROGRESS_BUTTONS = /buy|purchase|pay|confirm|accept|continue|submit|roll|for the motherland|draw|reveal|apply|ok|got it|proceed|acknowledge|harvest|answer|done|close|end turn|guilty|innocent|approve|reject|decline|skip|serve|forfeit|decree/i
/** Best-effort UI interactions: a missed fill or check is fine, the step loop carries on. */
const ignoreError = () => undefined
const NAMES = ['Stalin', 'Ann', 'Ben', 'Cat', 'Dan', 'Eve']

// Deterministic choices for a given seed (dice rolls inside the game are still random)
let seedState = Number(opts.seed) || 1
const rnd = () => (seedState = (seedState * 16807) % 2147483647) / 2147483647
const pick = (arr) => arr[Math.floor(rnd() * arr.length)]

/** Launch the installed Edge on Windows, Chrome elsewhere; override with PLAYTEST_BROWSER=chrome|msedge|chromium. */
function launchOptions () {
  const channel = process.env.PLAYTEST_BROWSER ?? (process.platform === 'win32' ? 'msedge' : 'chrome')
  return { headless: !opts.headed, ...(channel === 'chromium' ? {} : { channel }) }
}

async function startServer () {
  if (opts.url) return { url: opts.url, close: () => Promise.resolve() }
  // HMR off: editing source mid-run would hot-reload half-finished code into the games
  const server = await createServer({ server: { port: 0, hmr: false }, logLevel: 'error' })
  await server.listen()
  const url = server.resolvedUrls?.local[0]
  if (!url) throw new Error('Vite did not report a local URL')
  return { url, close: () => server.close() }
}

async function setUpGame (page, url, playerCount) {
  await page.goto(url)
  await page.evaluate(() => { localStorage.clear() })
  await page.reload()
  await page.getByRole('button', { name: /new game/i }).click()
  await page.locator('.count-btn', { hasText: String(playerCount) }).click()
  const inputs = page.locator('.player-input')
  for (let i = 0; i < playerCount; i++) await inputs.nth(i).fill(NAMES[i])
  const selects = page.locator('.player-select')
  for (let i = 0; i < playerCount - 1; i++) {
    const options = await selects.nth(i).locator('option').count()
    await selects.nth(i).selectOption({ index: 1 + Math.floor(rnd() * (options - 1)) })
  }
  await page.getByRole('button', { name: /begin the revolution/i }).click()
}

const readState = (page) => page.evaluate((key) => {
  try { return JSON.parse(localStorage.getItem(key) ?? 'null')?.state ?? null } catch { return null }
}, SAVE_KEY)

/** Click through whatever modal is open. Returns false if no modal is open. */
async function handleModal (page, log, ctx) {
  const buttons = page.locator('[class*="overlay" i] button:visible, [role="dialog"] button:visible')
  if (await buttons.count() === 0) return false

  const overlay = page.locator('[class*="overlay" i]:visible, [role="dialog"]:visible').last()
  const title = ((await overlay.locator('h1,h2,h3').first().textContent().catch(() => '')) ?? '').trim().slice(0, 60)
  ctx.modalsSeen.set(title || '(untitled)', (ctx.modalsSeen.get(title || '(untitled)') ?? 0) + 1)

  for (const input of await overlay.locator('input[type="text"]:visible, textarea:visible').all()) {
    await input.fill('Glory to the motherland').catch(ignoreError)
  }
  for (const select of await overlay.locator('select:visible').all()) {
    const options = await select.locator('option').count()
    if (options > 1) await select.selectOption({ index: 1 + Math.floor(rnd() * (options - 1)) }).catch(ignoreError)
  }
  const radios = await overlay.locator('input[type="radio"]:visible').all()
  if (radios.length > 0) await pick(radios).check().catch(ignoreError)

  const enabled = []
  for (const b of await buttons.all()) {
    if (await b.isEnabled().catch(() => false)) enabled.push({ b, text: ((await b.textContent()) ?? '').trim() })
  }
  if (enabled.length === 0) {
    // Possibly a timed result screen; a real dead end shows up as a soft-lock
    log.push(`modal "${title}" has no enabled buttons`)
    await page.waitForTimeout(300)
    return true
  }
  const preferred = enabled.filter((x) => PROGRESS_BUTTONS.test(x.text) && !/cancel/i.test(x.text))
  // Mostly press progress buttons, sometimes anything; when stalling, rotate through every option
  const choice = ctx.still > 3
    ? enabled[ctx.still % enabled.length]
    : pick(preferred.length > 0 && rnd() < 0.8 ? preferred : enabled)
  log.push(`modal "${title}" -> "${choice.text.slice(0, 40)}" (of: ${enabled.map((x) => x.text.slice(0, 20)).join(' / ')})`)
  await choice.b.click({ timeout: 3000 }).catch((e) => log.push(`  click failed: ${e.message.slice(0, 100)}`))
  await page.waitForTimeout(250)
  return true
}

/** Press whichever turn-control button is showing. Returns false if none is. */
async function handleTurnControls (page, log) {
  for (const [name, wait] of [[/^roll dice$/i, 1300], [/finish moving/i, 300], [/end turn/i, 250]]) {
    const button = page.getByRole('button', { name }).first()
    if (await button.isVisible().catch(() => false)) {
      log.push(`press ${String(name)}`)
      await button.click()
      await page.waitForTimeout(wait)
      return true
    }
  }
  return false
}

async function endGameFromMenu (page, log) {
  try {
    await page.getByRole('button', { name: /menu/i }).first().click({ timeout: 3000 })
    await page.getByRole('button', { name: /end game & count scores/i }).click({ timeout: 3000 })
    await page.waitForTimeout(800)
    return (await page.locator('.standing-row').allInnerTexts()).map((t) => t.replace(/\s+/g, ' ').trim())
  } catch (e) {
    log.push(`could not end game from menu: ${e.message.slice(0, 100)}`)
    return []
  }
}

async function playGame (browser, url, gameNo) {
  const playerCount = Number(opts.players ?? [4, 5, 6][(gameNo - 1) % 3])
  const dir = path.join(OUT, `game-${String(gameNo)}`)
  fs.mkdirSync(dir, { recursive: true })
  const page = await browser.newPage({ viewport: { width: 1440, height: 900 } })
  const errors = []
  const guardTrips = []
  page.on('dialog', (d) => { void d.accept() })
  page.on('console', (m) => {
    const text = m.text()
    if (m.type() === 'error') errors.push(text.slice(0, 400))
    // A safety net kept the game playable, but a real soft-lock sits behind it
    else if (text.includes(SOFT_LOCK_GUARD_TAG)) guardTrips.push(text.slice(0, 400))
  })
  page.on('pageerror', (e) => { errors.push(`PAGE ERROR: ${e.message}`) })

  await setUpGame(page, url, playerCount)
  const log = []
  const ctx = { still: 0, modalsSeen: new Map() }
  let lastKey = ''
  let softLock = null
  const stalls = []

  for (let step = 0; step < STEPS; step++) {
    const st = await readState(page)
    if (st === null) { softLock = `step ${String(step)}: no saved state (app crashed?)`; break }
    if (st.gamePhase !== 'playing') { log.push(`step ${String(step)}: game ended (${String(st.gamePhase)})`); break }
    const cp = st.players[st.currentPlayerIndex]
    const key = JSON.stringify([st.currentPlayerIndex, st.turnPhase, st.pendingAction, st.players.map((p) => [p.position, p.rubles, p.inGulag, p.rank])])
    ctx.still = key === lastKey ? ctx.still + 1 : 0
    lastKey = key
    const where = `${cp.name}/${String(cp.piece)} ${String(st.turnPhase)}`

    if (ctx.still === STALL_WARN_STEPS) {
      const shot = path.join(dir, `stall-step-${String(step)}.png`)
      await page.screenshot({ path: shot })
      stalls.push(`step ${String(step)} [${where}] -> ${shot}`)
    }
    if (ctx.still >= SOFT_LOCK_STEPS) {
      const shot = path.join(dir, 'soft-lock.png')
      await page.screenshot({ path: shot })
      softLock = `step ${String(step)} [${where}] no progress for ${String(SOFT_LOCK_STEPS)} steps -> ${shot}`
      break
    }

    log.push(`step ${String(step)} [${where}]`)
    if (await handleModal(page, log, ctx)) continue
    if (await handleTurnControls(page, log)) continue
    const visible = (await page.locator('button:visible').allTextContents()).map((t) => t.trim()).filter(Boolean)
    log.push(`  nothing to press; visible buttons: ${visible.join(' / ')}`)
    await page.waitForTimeout(400)
  }

  const finalState = await readState(page)
  const standings = finalState?.gamePhase === 'playing' && softLock === null ? await endGameFromMenu(page, log) : []
  await page.screenshot({ path: path.join(dir, 'final.png'), fullPage: true })
  fs.writeFileSync(path.join(dir, 'steps.log'), log.join('\n'))
  fs.writeFileSync(path.join(dir, 'game-log.json'), JSON.stringify(finalState?.gameLog ?? null, null, 1))
  await page.close()

  return {
    gameNo,
    playerCount,
    rounds: finalState?.roundNumber,
    players: (finalState?.players ?? []).filter((p) => !p.isStalin)
      .map((p) => `${p.name}(${String(p.piece)}) ₽${String(p.rubles)} ${p.rank}${p.inGulag ? ' gulag' : ''}${p.isEliminated ? ' ELIMINATED' : ''}`),
    modalsSeen: [...ctx.modalsSeen].map(([k, v]) => `${k}×${String(v)}`),
    errors: [...new Set(errors)],
    guardTrips: [...new Set(guardTrips)],
    stalls,
    softLock,
    standings
  }
}

const server = await startServer()
fs.mkdirSync(OUT, { recursive: true })
const browser = await chromium.launch(launchOptions())
const results = []
try {
  // Games run one after another: launching browsers in parallel proved unreliable on Windows
  for (let g = 1; g <= GAMES; g++) {
    const r = await playGame(browser, server.url, g)
    results.push(r)
    const verdict = r.softLock ? 'SOFT-LOCK' : r.errors.length > 0 ? 'ERRORS' : r.guardTrips.length > 0 ? 'SAFETY NET' : 'ok'
    console.log(`\n=== Game ${String(g)}: ${String(r.playerCount)} players, ${String(r.rounds)} rounds — ${verdict}`)
    console.log(`  ${r.players.join('\n  ')}`)
    if (r.standings.length > 0) console.log(`  standings: ${r.standings.join(' | ')}`)
    console.log(`  modals: ${r.modalsSeen.join(' | ')}`)
    if (r.stalls.length > 0) console.log(`  stalls (often harmless timed screens):\n    ${r.stalls.join('\n    ')}`)
    if (r.softLock) console.log(`  SOFT-LOCK: ${r.softLock}`)
    if (r.errors.length > 0) console.log(`  ERRORS:\n    ${r.errors.join('\n    ')}`)
    if (r.guardTrips.length > 0) console.log(`  SAFETY NET (a soft-lock was papered over):\n    ${r.guardTrips.join('\n    ')}`)
  }
} finally {
  await browser.close()
  await server.close()
}
fs.writeFileSync(path.join(OUT, 'summary.json'), JSON.stringify(results, null, 2))
const failed = results.filter((r) => r.softLock || r.errors.length > 0 || r.guardTrips.length > 0)
console.log(`\n${String(results.length - failed.length)}/${String(results.length)} games clean. Output: ${OUT}`)
process.exitCode = failed.length > 0 ? 1 : 0
