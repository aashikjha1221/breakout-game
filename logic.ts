// Breakout simulation: paddle, ball, brick grid, lives and levels.

export const WIDTH = 820
export const HEIGHT = 580
export const PADDLE_WIDTH = 118
export const PADDLE_HEIGHT = 14
export const PADDLE_Y = HEIGHT - 44
export const BALL_RADIUS = 9
export const COLS = 10
export const ROWS = 6

const SIDE = 46
const TOP = 96
const GAP = 8
const BRICK_HEIGHT = 22
const BRICK_WIDTH = (WIDTH - SIDE * 2 - GAP * (COLS - 1)) / COLS

export type Brick = {
  x: number
  y: number
  w: number
  h: number
  row: number
  hp: number
  alive: boolean
}

export type Ball = { x: number; y: number; vx: number; vy: number }
export type Status = 'ready' | 'playing' | 'over' | 'cleared'

export type BreakoutState = {
  paddleX: number
  ball: Ball
  bricks: Brick[]
  score: number
  lives: number
  level: number
  status: Status
}

export type GameEvent = 'brick' | 'paddle' | 'wall' | 'life' | 'level' | 'over'
export type Controls = { pointerX: number | null; direction: -1 | 0 | 1 }

function clamp(value: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, value))
}

export function ballSpeed(state: BreakoutState): number {
  return 340 + (state.level - 1) * 28
}

export function createLevel(level: number): Brick[] {
  const bricks: Brick[] = []
  for (let row = 0; row < ROWS; row++) {
    for (let col = 0; col < COLS; col++) {
      bricks.push({
        x: SIDE + col * (BRICK_WIDTH + GAP),
        y: TOP + row * (BRICK_HEIGHT + GAP),
        w: BRICK_WIDTH,
        h: BRICK_HEIGHT,
        row,
        hp: level >= 3 && row === 0 ? 2 : 1,
        alive: true,
      })
    }
  }
  return bricks
}

function resetBall(state: BreakoutState): void {
  state.ball.x = state.paddleX
  state.ball.y = PADDLE_Y - BALL_RADIUS - 4
  state.ball.vx = 0
  state.ball.vy = 0
}

export function createState(): BreakoutState {
  const state: BreakoutState = {
    paddleX: WIDTH / 2,
    ball: { x: WIDTH / 2, y: PADDLE_Y - BALL_RADIUS - 4, vx: 0, vy: 0 },
    bricks: createLevel(1),
    score: 0,
    lives: 3,
    level: 1,
    status: 'ready',
  }
  return state
}

export function launch(state: BreakoutState): boolean {
  if (state.status !== 'ready') return false
  const angle = (Math.random() - 0.5) * 0.8
  const speed = ballSpeed(state)
  state.ball.vx = Math.sin(angle) * speed
  state.ball.vy = -Math.cos(angle) * speed
  state.status = 'playing'
  return true
}

export function nextLevel(state: BreakoutState): void {
  state.level += 1
  state.bricks = createLevel(state.level)
  state.status = 'ready'
  resetBall(state)
}

export function update(
  state: BreakoutState,
  dt: number,
  controls: Controls,
): GameEvent[] {
  const events: GameEvent[] = []

  if (controls.pointerX !== null) state.paddleX = controls.pointerX
  if (controls.direction !== 0)
    state.paddleX += controls.direction * 720 * dt
  state.paddleX = clamp(
    state.paddleX,
    PADDLE_WIDTH / 2,
    WIDTH - PADDLE_WIDTH / 2,
  )

  if (state.status === 'ready') {
    resetBall(state)
    return events
  }
  if (state.status !== 'playing') return events

  // Sub-step so a fast ball can never tunnel through a brick or the paddle.
  let remaining = Math.min(dt, 0.05)
  while (remaining > 0 && state.status === 'playing') {
    const slice = Math.min(1 / 240, remaining)
    remaining -= slice
    integrate(state, slice, events)
  }
  return events
}

function integrate(
  state: BreakoutState,
  dt: number,
  events: GameEvent[],
): void {
  const ball = state.ball
  ball.x += ball.vx * dt
  ball.y += ball.vy * dt

  if (ball.x - BALL_RADIUS < 0) {
    ball.x = BALL_RADIUS
    ball.vx = Math.abs(ball.vx)
    events.push('wall')
  } else if (ball.x + BALL_RADIUS > WIDTH) {
    ball.x = WIDTH - BALL_RADIUS
    ball.vx = -Math.abs(ball.vx)
    events.push('wall')
  }
  if (ball.y - BALL_RADIUS < 0) {
    ball.y = BALL_RADIUS
    ball.vy = Math.abs(ball.vy)
    events.push('wall')
  }

  // Paddle: where the ball lands sets the outgoing angle.
  if (
    ball.vy > 0 &&
    ball.y + BALL_RADIUS >= PADDLE_Y &&
    ball.y - BALL_RADIUS <= PADDLE_Y + PADDLE_HEIGHT &&
    Math.abs(ball.x - state.paddleX) <= PADDLE_WIDTH / 2 + BALL_RADIUS
  ) {
    const offset = clamp(
      (ball.x - state.paddleX) / (PADDLE_WIDTH / 2),
      -1,
      1,
    )
    const angle = offset * 1.02
    const speed = ballSpeed(state)
    ball.vx = Math.sin(angle) * speed
    ball.vy = -Math.cos(angle) * speed
    ball.y = PADDLE_Y - BALL_RADIUS - 0.5
    events.push('paddle')
  }

  if (ball.y - BALL_RADIUS > HEIGHT) {
    loseLife(state, events)
    return
  }

  for (const brick of state.bricks) {
    if (!brick.alive) continue
    if (
      ball.x + BALL_RADIUS < brick.x ||
      ball.x - BALL_RADIUS > brick.x + brick.w ||
      ball.y + BALL_RADIUS < brick.y ||
      ball.y - BALL_RADIUS > brick.y + brick.h
    )
      continue

    brick.hp -= 1
    events.push('brick')
    if (brick.hp <= 0) {
      brick.alive = false
      state.score += 10 * (ROWS - brick.row)
    } else {
      state.score += 5
    }

    // Resolve along the axis with the shallowest overlap.
    const overlapX = Math.min(
      ball.x + BALL_RADIUS - brick.x,
      brick.x + brick.w - (ball.x - BALL_RADIUS),
    )
    const overlapY = Math.min(
      ball.y + BALL_RADIUS - brick.y,
      brick.y + brick.h - (ball.y - BALL_RADIUS),
    )
    if (overlapX < overlapY) {
      ball.vx = -ball.vx
      ball.x += ball.vx > 0 ? overlapX : -overlapX
    } else {
      ball.vy = -ball.vy
      ball.y += ball.vy > 0 ? overlapY : -overlapY
    }
    break
  }

  if (state.bricks.every((brick) => !brick.alive)) {
    state.status = 'cleared'
    events.push('level')
  }
}

function loseLife(state: BreakoutState, events: GameEvent[]): void {
  state.lives -= 1
  events.push('life')
  if (state.lives <= 0) {
    state.status = 'over'
    events.push('over')
    return
  }
  state.status = 'ready'
  resetBall(state)
}

export function remainingBricks(state: BreakoutState): number {
  return state.bricks.reduce((total, brick) => total + (brick.alive ? 1 : 0), 0)
}
