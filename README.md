# Breakout

A paddle, a ball and a 10 × 6 brick grid. Clear every brick to advance a level;
lose the ball three times and the run ends.

## Run it locally

From the repository root:

```sh
bun install     # first time only
bun run dev
```

Open the URL Vite prints (normally `http://127.0.0.1:5188/`) and pick Breakout,
or go straight to:

```
http://127.0.0.1:5188/games/breakout/
```

The page imports TypeScript modules, so it has to be served — opening
`index.html` directly will not work.

## Controls

| Action | Input |
| --- | --- |
| Move paddle | Mouse / pointer, or `←` `→` (also `A` `D`) |
| Launch ball | `Space`, `Enter`, or click / tap |
| Pause / resume | `P` or `Esc` |
| Tap to launch | Pointer down on the canvas |

The paddle follows the pointer when the mouse is used; pressing an arrow key
takes over from the pointer, and moving the mouse hands control back.

## Files

| File | Responsibility |
| --- | --- |
| `index.html` | page shell, HUD (score, level, lives, best), overlay |
| `style.css` | page styling, 820 × 580 canvas frame, hidden cursor |
| `logic.ts` | paddle, ball, brick grid, lives, levels — DOM-free |
| `game.ts` | rendering, particles, screen shake, input, best score |
| `assets/icon.svg` | game icon and page favicon |

## How it works

`logic.ts` exposes `createState()`, `launch()`, `update(state, dt, controls)`
and `nextLevel(state)`, and returns a list of `GameEvent`s the renderer reacts
to (`'brick' | 'paddle' | 'wall' | 'life' | 'level' | 'over'`).

- The playfield is a fixed 820 × 580 logical space. Bricks are laid out from
  `SIDE = 46`, `TOP = 96`, `GAP = 8`, `BRICK_HEIGHT = 22`; brick width is the
  remainder divided by `COLS`.
- `update()` clamps the paddle to the field, then integrates the ball in steps of
  at most `1/240` s. That sub-stepping is why a fast ball cannot tunnel through
  a brick or the paddle at high frame rates.
- Where the ball hits the paddle decides the outgoing angle
  (`offset * 1.02` radians), so the edges send it steeply sideways.
- Collisions resolve along the axis of shallowest overlap, which keeps the ball
  from sticking to a brick corner.
- Ball speed is `340 + (level - 1) * 28` px/s.
- From level 3 on, the top row of bricks takes two hits.
- Losing a ball with lives left returns the status to `'ready'`, so the next
  launch is deliberate; at zero lives the status becomes `'over'`.
- Clearing the board sets `'cleared'`; `game.ts` then calls `nextLevel()`, which
  rebuilds the grid, bumps the level and returns to `'ready'`.

## Scoring

| Event | Points |
| --- | --- |
| Brick hit but not destroyed | 5 |
| Brick destroyed | `10 × (ROWS - row)` — top rows are worth more |

Best score is kept in `localStorage` under `arcade:breakout:best` and shown on
the hub card.

## Tuning

| Constant | Where | Meaning |
| --- | --- | --- |
| `WIDTH`, `HEIGHT` | `logic.ts` | logical playfield (820 × 580) |
| `PADDLE_WIDTH`, `PADDLE_HEIGHT` | `logic.ts` | paddle size (118 × 14) |
| `BALL_RADIUS` | `logic.ts` | 9 px |
| `COLS`, `ROWS` | `logic.ts` | brick grid (10 × 6) |
| `3` | `createState` | starting lives |
| `340`, `28` | `ballSpeed` | base speed and per-level increase |
| `720` | `update` | keyboard paddle speed in px/s |
| `ROW_COLORS` | `game.ts` | one colour per brick row |

## Tests

`tests/games.test.ts` checks that `launch()` switches to playing and sends the
ball upwards:

```sh
bun test tests
```
