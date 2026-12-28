import { useEffect, useMemo, useRef } from 'react'
import { useMotion } from './motion'

/** One pile of dots: where it stands and how big it is. Its area is in proportion to its number of tenders. */
export type Pile = { x: number; y: number; r: number; colour: number }
export type DotData = { codes: string[]; n: number; data: string }

const PALETTE = [0.93, 0.94, 1, 1, 0.35, 0.25, 0.56, 0.64, 1, 0.33, 0.36, 0.62, 1, 0.71, 0.15] // paper, vermilion, periwinkle, dusk, marigold
const GOLDEN = Math.PI * (3 - Math.sqrt(5))
const VERTEX = `
attribute vec4 a, b;   // centre x, centre y, angle, distance: before and after
attribute vec3 m;      // colour before, colour after, a random number
uniform vec2 res, mouse;
uniform float t, spin, size, power;
uniform vec3 pal[5];
varying vec3 c;
vec2 at(vec4 p) { return p.xy + p.w * vec2(cos(p.z + spin), sin(p.z + spin)); }
void main() {
  float k = clamp(t * 1.7 - m.z * 0.7, 0.0, 1.0);
  k = k * k * (3.0 - 2.0 * k);
  vec2 p = mix(at(a), at(b), k) + vec2(sin(m.z * 41.0), cos(m.z * 57.0)) * res.y * 0.16 * sin(k * 3.14159);
  vec2 d = p - mouse;                       // the lens: dots near the pointer spread and grow
  float z = power * exp(-dot(d, d) / 7200.0);
  p += d * z * 1.3;
  gl_Position = vec4((p / res * 2.0 - 1.0) * vec2(1.0, -1.0), 0.0, 1.0);
  gl_PointSize = size * (1.0 + z * 2.4);
  c = mix(pal[int(m.x + 0.5)], pal[int(m.y + 0.5)], k);
}`
const FRAGMENT = `precision mediump float; varying vec3 c;
void main() { vec2 u = gl_PointCoord - 0.5; if (dot(u, u) > 0.25) discard; gl_FragColor = vec4(c, 1.0); }`

function program(gl: WebGLRenderingContext) {
  const p = gl.createProgram()!
  for (const [kind, text] of [[gl.VERTEX_SHADER, VERTEX], [gl.FRAGMENT_SHADER, FRAGMENT]] as const) {
    const s = gl.createShader(kind)!
    gl.shaderSource(s, text)
    gl.compileShader(s)
    gl.attachShader(p, s)
  }
  gl.linkProgram(p)
  return gl.getProgramParameter(p, gl.LINK_STATUS) ? p : null
}

/** Draws every tender as a dot and moves the dots between piles. `pick` gives the pile of each tender. */
export default function Dots({ dots, piles, pick, gap, open }: { dots: DotData; piles: Pile[]; pick: (value: number) => number; gap: number; open: (i: number) => void }) {
  const canvas = useRef<HTMLCanvasElement>(null)
  const motion = useMotion()
  const values = useMemo(() => { const s = atob(dots.data); return Uint16Array.from({ length: dots.n }, (_, i) => s.charCodeAt(2 * i) | (s.charCodeAt(2 * i + 1) << 8)) }, [dots])
  const live = useRef({ to: null as Float32Array | null, look: new Float32Array(0), t: 1, spin: 0, mouse: [-999, -999], power: 0, want: 0, motion, open, draw: () => {}, load: () => {} })
  live.current.motion = motion
  live.current.open = open

  useEffect(() => { // set the stage once
    const c = canvas.current!, gl = c.getContext('webgl', { antialias: false, alpha: true, powerPreference: 'low-power' })
    const p = gl && program(gl)
    if (!gl || !p) return // no WebGL: the figures and links beside the stage still say everything
    const s = live.current
    gl.useProgram(p)
    const u = (n: string) => gl.getUniformLocation(p, n)
    const U = { res: u('res'), mouse: u('mouse'), t: u('t'), spin: u('spin'), size: u('size'), power: u('power') }
    gl.uniform3fv(u('pal'), PALETTE)
    const buffers = ['a', 'b', 'm'].map((name, i) => { const b = gl.createBuffer(); const at = gl.getAttribLocation(p, name); gl.bindBuffer(gl.ARRAY_BUFFER, b); gl.enableVertexAttribArray(at); gl.vertexAttribPointer(at, i === 2 ? 3 : 4, gl.FLOAT, false, 0, 0); return b })
    let from: Float32Array | null = null
    s.load = () => {
      if (!s.to) return
      ;[from ?? s.to, s.to, s.look].forEach((data, i) => { gl.bindBuffer(gl.ARRAY_BUFFER, buffers[i]); gl.bufferData(gl.ARRAY_BUFFER, data, gl.STATIC_DRAW) })
      from = s.to
    }
    s.draw = () => {
      if (!s.to) return
      const ratio = Math.min(devicePixelRatio || 1, 2), w = c.clientWidth, h = c.clientHeight
      if (c.width !== Math.round(w * ratio) || c.height !== Math.round(h * ratio)) { c.width = Math.round(w * ratio); c.height = Math.round(h * ratio) }
      gl.viewport(0, 0, c.width, c.height)
      gl.uniform2f(U.res, w, h); gl.uniform2f(U.mouse, s.mouse[0], s.mouse[1])
      gl.uniform1f(U.t, s.t); gl.uniform1f(U.spin, s.spin); gl.uniform1f(U.size, Math.max(1.2, +c.dataset.gap! * 1.35) * ratio); gl.uniform1f(U.power, s.power)
      gl.clear(gl.COLOR_BUFFER_BIT)
      gl.drawArrays(gl.POINTS, 0, dots.n)
    }
    let frame = 0, last = 0, seen = true
    const loop = (now: number) => {
      frame = requestAnimationFrame(loop)
      const dt = Math.min(0.05, (now - last) / 1000)
      last = now
      const settling = s.t < 1 || Math.abs(s.power - s.want) > 0.01
      if (!seen || (!s.motion && !settling)) return
      if (s.motion) s.spin = (s.spin + dt * 0.035) % (2 * Math.PI)
      s.t = s.motion ? Math.min(1, s.t + dt / 1.5) : 1
      s.power = s.motion ? s.power + (s.want - s.power) * Math.min(1, dt * 9) : s.want
      s.draw()
    }
    frame = requestAnimationFrame(loop)
    const eye = new IntersectionObserver(([e]) => { seen = e.isIntersecting })
    eye.observe(c)
    const box = c.parentElement!
    const move = (e: PointerEvent) => { const r = c.getBoundingClientRect(); s.mouse = [e.clientX - r.left, e.clientY - r.top]; s.want = e.pointerType === 'mouse' ? 1 : 0; if (!s.motion) { s.power = s.want; s.draw() } }
    const leave = () => { s.want = 0; if (!s.motion) { s.power = 0; s.draw() } }
    const click = (e: MouseEvent) => {
      if ((e.target as HTMLElement).closest('a, button') || !s.to || s.t < 1) return
      const r = c.getBoundingClientRect(), x = e.clientX - r.left, y = e.clientY - r.top
      let best = -1, near = 14 * 14
      for (let i = 0; i < dots.n; i++) {
        const j = 4 * i, an = s.to[j + 2] + s.spin
        const dx = s.to[j] + s.to[j + 3] * Math.cos(an) - x, dy = s.to[j + 1] + s.to[j + 3] * Math.sin(an) - y, d = dx * dx + dy * dy
        if (d < near) { near = d; best = i }
      }
      if (best >= 0) s.open(best)
    }
    box.addEventListener('pointermove', move); box.addEventListener('pointerleave', leave); box.addEventListener('click', click)
    const sizes = new ResizeObserver(() => s.draw())
    sizes.observe(c)
    return () => { cancelAnimationFrame(frame); eye.disconnect(); sizes.disconnect(); box.removeEventListener('pointermove', move); box.removeEventListener('pointerleave', leave); box.removeEventListener('click', click); s.draw = s.load = () => {}; buffers.forEach((b) => gl.deleteBuffer(b)) }
  }, [dots])

  useEffect(() => { // send each dot to its pile, laid out like the seeds of a sunflower
    const s = live.current, to = new Float32Array(dots.n * 4), look = new Float32Array(dots.n * 3), rank = piles.map(() => 0), before = s.look
    if (!piles.length) return
    for (let i = 0; i < dots.n; i++) {
      const k = pick(values[i]), p = piles[k], n = rank[k]++
      to.set([p.x, p.y, (n * GOLDEN) % (2 * Math.PI), /* large angles lose precision on the graphics chip */ gap * Math.sqrt(n + 0.5)], 4 * i)
      look.set([before.length ? before[3 * i + 1] : 0, p.colour, ((i * 2654435761) >>> 0) / 4294967296], 3 * i)
    }
    const first = !s.to
    s.to = to
    s.look = look
    s.t = first || !s.motion ? 1 : 0
    s.load()
    s.draw()
  }, [piles, pick, values, gap, dots])

  return <canvas ref={canvas} data-gap={gap} aria-hidden className="mark absolute inset-0 size-full" />
}
