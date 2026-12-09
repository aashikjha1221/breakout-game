import {
  BALL_RADIUS,
  HEIGHT,
  PADDLE_HEIGHT,
  PADDLE_WIDTH,
  PADDLE_Y,
  WIDTH,
  createState,
  launch,
  nextLevel,
  update,
  type BreakoutState,
} from './logic'

const BEST_KEY = 'arcade:breakout:best'
const ROW_COLORS = ['#ff6b8a', '#ffa45c', '#ffe066', '#7dffb2', '#6bd5ff', '#b78dff']

const canvas = document.getElementById('game') as HTMLCanvasElement
const ctx = canvas.getContext('2d')!
const scoreEl = document.getElementById('score') as HTMLElement
const bestEl = document.getElementById('best') as HTMLElement
const livesEl = document.getElementById('lives') as HTMLElement
const levelEl = document.getElementById('level') as HTMLElement
const overlay = document.getElementById('overlay') as HTMLElement
const overlayTitle = document.getElementById('overlay-title') as HTMLElement
const overlayText = document.getElementById('overlay-text') as HTMLElement
const startButton = document.getElementById('start') as HTMLButtonElement

type Particle = { x: number; y: number; vx: number; vy: number; life: number; color: string }
type Mode = 'ready' | 'playing' | 'paused' | 'over'

let state: BreakoutState = createState()
let mode: Mode = 'ready'
let best = readBest()
let pointerX: number | null = null
let particles: Particle[] = []
let trail: { x: number; y: number }[] = []
let shake = 0
let lastFrame = performance.now()

bestEl.textContent = String(best)

function readBest(): number {
  try {
    return Math.max(0, Number(localStorage.getItem(BEST_KEY)) || 0)
  } catch {
    return 0
  }
}

function writeBest(value: number): void {
  try {
    localStorage.setItem(BEST_KEY, String(value))
  } catch {
    /* ignore */
  }
}

function fit(): void {
  const dpr = Math.min(2, window.devicePixelRatio || 1)
  canvas.width = WIDTH * dpr
  canvas.height = HEIGHT * dpr
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0)
}

function syncHud(): void {
  scoreEl.textContent = String(state.score)
  livesEl.textContent = '♥'.repeat(Math.max(0, state.lives)) || '—'
  levelEl.textContent = String(state.level)
}

function showOverlay(title: string, text: string, button: string): void {
  overlayTitle.textContent = title
  overlayText.textContent = text
  startButton.textContent = button
  overlay.classList.remove('hidden')
}

function hideOverlay(): void {
  overlay.classList.add('hidden')
}

function reset(): void {
  state = createState()
  particles = []
  trail = []
  mode = 'ready'
  syncHud()
  showOverlay(
    'Breakout',
    'Move the paddle with the mouse or arrow keys. Keep the ball in play and clear every brick.',
    'Launch',
  )
}

function start(): void {
  if (mode === 'over') {
    reset()
    return
  }
  if (mode === 'paused') {
    mode = 'playing'
    hideOverlay()
    lastFrame = performance.now()
    return
  }
  if (launch(state)) {
    mode = 'playing'
    hideOverlay()
  }
}

function pause(): void {
  if (mode !== 'playing') return
  mode = 'paused'
  showOverlay('Paused', 'Press P or the button to get back to the ball.', 'Resume')
}

function gameOver(): void {
  mode = 'over'
  if (state.score > best) {
    best = state.score
    writeBest(best)
    bestEl.textContent = String(best)
    showOverlay('Game over', `You scored ${state.score}. Best: ${best}.`, 'Play again')
  } else {
    showOverlay('Game over', `You scored ${state.score}. Best: ${best}.`, 'Play again')
  }
}

function burst(x: number, y: number, color: string): void {
  for (let i = 0; i < 7; i++) {
    const angle = Math.random() * Math.PI * 2
    const speed = 60 + Math.random() * 160
    particles.push({
      x,
      y,
      vx: Math.cos(angle) * speed,
      vy: Math.sin(angle) * speed,
      life: 0.5,
      color,
    })
  }
}

function pointerToCanvas(event: PointerEvent): number {
  const rect = canvas.getBoundingClientRect()
  return ((event.clientX - rect.left) / rect.width) * WIDTH
}

canvas.addEventListener('pointermove', (event) => {
  pointerX = pointerToCanvas(event)
})
canvas.addEventListener('pointerdown', (event) => {
  pointerX = pointerToCanvas(event)
  if (mode === 'ready' || mode === 'over') start()
})

const held = new Set<string>()
window.addEventListener('keydown', (event) => {
  const key = event.key.toLowerCase()
  if (key === ' ' || key === 'enter') {
    event.preventDefault()
    start()
    return
  }
  if (key === 'p' || key === 'escape') {
    event.preventDefault()
    if (mode === 'playing') pause()
    else if (mode === 'paused') start()
    return
  }
  if (key === 'arrowleft' || key === 'a') {
    event.preventDefault()
    pointerX = null
    held.add('left')
  }
  if (key === 'arrowright' || key === 'd') {
    event.preventDefault()
    pointerX = null
    held.add('right')
  }
})
window.addEventListener('keyup', (event) => {
  const key = event.key.toLowerCase()
  if (key === 'arrowleft' || key === 'a') held.delete('left')
  if (key === 'arrowright' || key === 'd') held.delete('right')
})
document.addEventListener('visibilitychange', () => {
  if (document.hidden) pause()
})
startButton.addEventListener('click', start)

function roundedRect(
  x: number,
  y: number,
  w: number,
  h: number,
  radius: number,
): void {
  ctx.beginPath()
  ctx.roundRect(x, y, w, h, radius)
}

function drawBackground(): void {
  const sky = ctx.createLinearGradient(0, 0, 0, HEIGHT)
  sky.addColorStop(0, '#0a1424')
  sky.addColorStop(1, '#05080d')
  ctx.fillStyle = sky
  ctx.fillRect(0, 0, WIDTH, HEIGHT)

  ctx.fillStyle = 'rgba(140, 200, 255, 0.10)'
  for (let i = 0; i < 60; i++) {
    const x = (i * 137.5) % WIDTH
    const y = (i * 96.3) % (HEIGHT - 120)
    ctx.fillRect(x, y, 1.4, 1.4)
  }
}

function draw(): void {
  drawBackground()

  // Bricks.
  for (const brick of state.bricks) {
    if (!brick.alive) continue
    const color = ROW_COLORS[brick.row % ROW_COLORS.length]
    ctx.globalAlpha = brick.hp > 1 ? 1 : 0.88
    ctx.fillStyle = color
    roundedRect(brick.x, brick.y, brick.w, brick.h, 6)
    ctx.fill()
    ctx.globalAlpha = 1
    ctx.fillStyle = 'rgba(255, 255, 255, 0.22)'
    roundedRect(brick.x + 3, brick.y + 3, brick.w - 6, 5, 3)
    ctx.fill()
    if (brick.hp > 1) {
      ctx.strokeStyle = 'rgba(255,255,255,0.75)'
      ctx.lineWidth = 2
      roundedRect(brick.x + 1, brick.y + 1, brick.w - 2, brick.h - 2, 6)
      ctx.stroke()
    }
  }

  // Ball trail.
  trail.forEach((point, index) => {
    const alpha = ((index + 1) / trail.length) * 0.25
    ctx.fillStyle = `rgba(140, 235, 255, ${alpha})`
    ctx.beginPath()
    ctx.arc(point.x, point.y, BALL_RADIUS * (0.4 + index / trail.length * 0.6), 0, Math.PI * 2)
    ctx.fill()
  })

  // Ball.
  ctx.shadowColor = 'rgba(140, 235, 255, 0.9)'
  ctx.shadowBlur = 22
  ctx.fillStyle = '#eafcff'
  ctx.beginPath()
  ctx.arc(state.ball.x, state.ball.y, BALL_RADIUS, 0, Math.PI * 2)
  ctx.fill()
  ctx.shadowBlur = 0

  // Paddle.
  const paddleGradient = ctx.createLinearGradient(
    state.paddleX - PADDLE_WIDTH / 2,
    0,
    state.paddleX + PADDLE_WIDTH / 2,
    0,
  )
  paddleGradient.addColorStop(0, '#4fd6ff')
  paddleGradient.addColorStop(0.5, '#a8f0ff')
  paddleGradient.addColorStop(1, '#4fd6ff')
  ctx.fillStyle = paddleGradient
  ctx.shadowColor = 'rgba(79, 214, 255, 0.7)'
  ctx.shadowBlur = 18
  roundedRect(
    state.paddleX - PADDLE_WIDTH / 2,
    PADDLE_Y,
    PADDLE_WIDTH,
    PADDLE_HEIGHT,
    7,
  )
  ctx.fill()
  ctx.shadowBlur = 0

  // Particles.
  for (const particle of particles) {
    ctx.globalAlpha = Math.max(0, particle.life * 2)
    ctx.fillStyle = particle.color
    ctx.fillRect(particle.x, particle.y, 3, 3)
  }
  ctx.globalAlpha = 1

}

function frame(now: number): void {
  const dt = Math.min(0.05, (now - lastFrame) / 1000)
  lastFrame = now

  if (mode === 'playing') {
    const events = update(state, dt, {
      pointerX,
      direction: held.has('left') ? -1 : held.has('right') ? 1 : 0,
    })
    for (const event of events) {
      if (event === 'brick') {
        burst(state.ball.x, state.ball.y, '#ffd97d')
      } else if (event === 'paddle') {
        shake = 4
      } else if (event === 'life') {
        shake = 10
        burst(state.ball.x, HEIGHT - 30, '#ff6b8a')
        if (state.status === 'ready') {
          mode = 'ready'
          syncHud()
          showOverlay(
            'Life lost',
            `${state.lives} ${state.lives === 1 ? 'life' : 'lives'} left. Launch when you are ready.`,
            'Launch',
          )
        }
      } else if (event === 'level') {
        nextLevel(state)
        shake = 6
        mode = 'ready'
        syncHud()
        showOverlay(
          `Level ${state.level}`,
          'Every brick cleared. The ball is faster from here.',
          'Launch',
        )
      } else if (event === 'over') {
        gameOver()
      }
    }
    if (mode === 'playing') {
      trail.push({ x: state.ball.x, y: state.ball.y })
      if (trail.length > 8) trail.shift()
      syncHud()
    }
  }

  for (const particle of particles) {
    particle.x += particle.vx * dt
    particle.y += particle.vy * dt
    particle.vy += 280 * dt
    particle.life -= dt
  }
  particles = particles.filter((particle) => particle.life > 0)
  shake = Math.max(0, shake - dt * 30)

  ctx.save()
  if (shake > 0) ctx.translate((Math.random() - 0.5) * shake, (Math.random() - 0.5) * shake)
  draw()
  ctx.restore()

  requestAnimationFrame(frame)
}

fit()
window.addEventListener('resize', fit)
reset()
requestAnimationFrame(frame)
