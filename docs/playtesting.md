<!-- Copyright © 2025 William Lay -->
<!-- Licensed under the PolyForm Noncommercial License 1.0.0 -->

# Automated Play-Testing

Unit tests check the store and components in isolation. They cannot tell you whether a real game can
be played start to finish without crashing or getting stuck. The play-test harness does that: it
drives the real app in a real browser and plays whole games, clicking through every modal the way a
player would.

It found six soft-locks and a crash that the unit tests missed (see #308). Run it before any
"real" game night, and after any change to turn flow, modals or the Gulag.

## Quick start

```bash
npm install
npm run playtest
```

That starts its own Vite server on a free port, plays 3 games (4, 5 then 6 players), ends each one
from the in-game menu, prints a report and exits **non-zero if any game crashed, soft-locked or needed a safety net**.

The harness uses `playwright-core` with the browser already installed on your machine, so there is no
browser download. It uses Edge on Windows and Chrome elsewhere.

## Options

Pass options after `--`, for example `npm run playtest -- --games 6 --steps 800`.

| Option          | Default            | Meaning                                                       |
|-----------------|--------------------|---------------------------------------------------------------|
| `--games <n>`   | `3`                | Number of games, played one after another                     |
| `--steps <n>`   | `500`              | Maximum actions per game. About 20–30 steps make one round    |
| `--players <n>` | cycles 4, 5, 6     | Fixed player count, from 3 to 6, including Stalin             |
| `--seed <n>`    | `1`                | Seeds the harness's choices: pieces, which buttons it presses |
| `--out <dir>`   | `playtest-results` | Output directory (gitignored)                                 |
| `--url <url>`   | —                  | Use an already-running server instead of starting one         |
| `--headed`      | off                | Show the browser window so you can watch it play              |

Set `PLAYTEST_BROWSER=chrome`, `msedge` or `chromium` to choose the browser.

The seed makes the harness's own choices repeatable. Dice rolls and card draws inside the game still
use `Math.random`, so two runs with the same seed will not play the same game. Run several games to
cover more ground.

## How it plays

Each step reads the game state from the save in `localStorage` (`communistopoly-save`), then does the
first of these that applies:

1. **A modal is open.** It fills any text inputs, picks a random option in any `<select>` or radio
   group, then presses a button. 80% of the time it chooses among the buttons that move the game on
   (Buy, Pay, Accept, Continue, Roll and so on). Otherwise it chooses any enabled button, so Decline,
   Refuse and Cancel paths get exercised too.
2. **A turn control is showing.** It presses ROLL DICE, FINISH MOVING or END TURN.
3. **Neither.** It waits and logs the visible buttons.

Stalin's decisions are made the same way, because they are modals too: deciding prices, judging
tribunals and so on.

## Reading the report

For each game the console shows the players' final state, the standings, how often each modal
appeared, and a verdict:

- **ok**: no errors and no soft-lock.
- **ERRORS**: something was logged to the browser console as an error, or an exception escaped.
  React errors caught by the `ErrorBoundary` appear here. Treat every one as a bug.
- **SOFT-LOCK**: the game state did not change for 25 consecutive steps. Nothing the harness could
  press moved the game on, so a real family would be stuck too. A screenshot is saved as
  `soft-lock.png`.
- **SAFETY NET**: a soft-lock safety net stepped in. The game stayed playable, either because
  `useStrandedTurn` offered END TURN or because `PendingActionHandler` cleared an action it cannot
  render, but a real soft-lock sits behind it. The console line tagged `[soft-lock guard]` says
  which, and real players would see an unexplained END TURN. Treat it as a bug.

**Stalls** are logged when the state is unchanged for 6 steps. They are usually harmless: some result
screens (STOY pilfering, test results, bribe confirmation) close themselves on a timer and have no
buttons. A stall only matters if it turns into a soft-lock.

Each game's directory under `playtest-results/game-N/` holds:

| File               | Contents                                                           |
|--------------------|--------------------------------------------------------------------|
| `steps.log`        | Every step: whose turn, the phase, and what was pressed            |
| `game-log.json`    | The in-game log (the Official Party Record)                        |
| `final.png`        | Full-page screenshot at the end (the standings screen if it ended) |
| `stall-step-N.png` | Screenshot at each stall                                           |
| `soft-lock.png`    | Screenshot of the soft-lock, if any                                |

`summary.json` in the output root has the results for every game.

## In CI

The **Play-test** workflow (`.github/workflows/playtest.yml`) runs
`npm run playtest -- --games 2 --steps 300` with headless Chrome on every pull request and every push
to `main`. It takes about ten minutes. Because dice and cards are random, each run plays different
games, so a failure can appear on a pull request that didn't cause it. It is still a real bug.

When it fails:

1. Read the job log. Each game's verdict line (`=== Game N: ... — SOFT-LOCK`) and the lines under
   it say what went wrong, without downloading anything.
2. Download the `play-test-results` artefact from the workflow run's summary page. It holds the same
   files as a local run, described above. `soft-lock.png` exists only for a soft-lock. If the harness
   itself crashed (for example a Playwright timeout), the job log has the stack trace and the game's
   files may be missing.
3. File the bug with the verdict and the relevant `steps.log` lines. Re-running the harness locally
   won't replay the same game, because the dice differ. Instead, use `steps.log` and
   `game-log.json` to rebuild the situation in a unit or component test, as described below.
4. Don't re-run the check until it goes green. If the failure clearly comes from code the pull
   request didn't touch, link the new issue in the pull request. Whether it can still merge is the
   reviewer's call.

To play two more games in CI, run the workflow by hand from the Actions tab. It takes no options: the
MegaLinter security check (checkov) forbids workflow inputs. To play more or longer games, run the
harness locally, for example `npm run playtest -- --games 10 --steps 800`.

## Investigating a failure

1. Open `soft-lock.png` to see what was on screen.
2. Search `steps.log` for the last few presses before the soft-lock. The cause is usually the last
   modal the harness clicked: something closed it without moving the turn on.
3. Check `game-log.json` for what the game thought happened, such as which card was drawn.
4. Reproduce it in a unit or component test, fix it, then re-run the harness.

## Caveats

- **Don't edit source while it runs.** Hot reload is off in the harness's own server, but with
  `--url` pointing at your dev server, half-finished edits get hot-reloaded into the running game and
  show up as false errors.
- **Run games one after another**, as the harness does. Launching several browsers in parallel
  proved unreliable on Windows.
- **It checks that the game can be played, not that the rules are right.** A game can pass while
  scoring or charging the wrong amount. That is what the unit tests are for.
