import { useCallback, useLayoutEffect, useRef } from 'react'
import { clamp01 } from './timeline.js'

const TAU = 90 // ms da suavização

/**
 * Liga a rolagem de `ref`, um elemento alto com um palco preso como primeiro filho, a um desenho
 * imperativo. `draw({ p, px, py, intro, still, width, height })` só é chamado quando algo mudou. Fora da
 * vista nada muda, então o palco se desenha uma vez, já no começo ou no fim dele, e para. `intro` (ms) é o
 * tempo da abertura; `refresh` força um novo desenho.
 */
export function useStage(ref, draw, { pointer = false, intro = 0 } = {}) {
  const drawRef = useRef(draw)
  const redraw = useRef(null)

  useLayoutEffect(() => {
    drawRef.current = draw
  })

  useLayoutEffect(() => {
    const wrap = ref.current
    const stage = wrap.firstElementChild
    const reduced = matchMedia('(prefers-reduced-motion: reduce)')
    const mouse = { px: 0, py: 0 }
    const now = { p: 0, px: 0, py: 0 }
    let frame = 0
    let last = 0 // instante do quadro anterior; 0 com o laço parado
    let aim = 0
    let tall = 0
    let first = true
    let dirty = true
    let drawn = ''
    let opening = intro > 0
    let openedAt = null

    const schedule = () => {
      frame ||= requestAnimationFrame(tick)
    }

    function tick(time) {
      frame = 0
      const rect = wrap.getBoundingClientRect()
      const room = rect.height - window.innerHeight
      let goal = room > 0 ? clamp01(-rect.top / room) : 0
      // A altura do elemento é contada em telas: quando ela muda (janela, celular girado), a mesma rolagem em px seria
      // outro instante. A barra do navegador não passa por aqui, porque não muda o svh.
      if (tall && rect.height !== tall && aim > 0 && aim < 1) {
        window.scrollBy(0, rect.top + aim * room)
        goal = aim
      }
      tall = rect.height
      const box = stage.getBoundingClientRect()
      const visible = box.bottom > 0 && box.top < window.innerHeight
      const still = reduced.matches
      // Um salto maior que a janela (rolagem devolvida na recarga, âncora, End) não passa pelas cenas do meio.
      const jumped = !first && Math.abs(goal - aim) * room > window.innerHeight
      if (still || jumped || !visible || (first && goal > 0)) opening = false

      const snap = first || jumped || still || !visible
      const k = snap ? 1 : 1 - Math.exp(-(last ? time - last : 16) / TAU)
      const facing = still || !visible
      const to = { p: goal, px: facing ? 0 : mouse.px, py: facing ? 0 : mouse.py }
      let moving = false
      for (const key in now) {
        now[key] += (to[key] - now[key]) * k
        if (Math.abs(to[key] - now[key]) < 1e-4) now[key] = to[key]
        else moving = true
      }
      aim = goal
      first = false
      last = 0

      let shown = 1
      if (opening) {
        openedAt ??= time
        shown = clamp01((time - openedAt) / intro)
        opening = shown < 1
      }
      const state = { ...now, intro: shown, still, width: stage.clientWidth, height: stage.clientHeight }
      const key = Object.values(state).join()
      if (dirty || key !== drawn) {
        dirty = false
        drawn = key
        drawRef.current(state)
      }
      if (moving || opening) {
        last = time
        schedule()
      }
    }

    function move(e) {
      if (e.pointerType === 'touch') return
      const box = stage.getBoundingClientRect()
      mouse.px = clamp01((e.clientX - box.left) / box.width) * 2 - 1
      mouse.py = clamp01((e.clientY - box.top) / box.height) * 2 - 1
      schedule()
    }
    function leave() {
      mouse.px = mouse.py = 0
      schedule()
    }

    const follows = pointer && matchMedia('(hover: hover) and (pointer: fine)').matches
    const observer = new ResizeObserver(schedule)
    observer.observe(stage)
    observer.observe(wrap)
    window.addEventListener('scroll', schedule, { passive: true })
    window.addEventListener('resize', schedule)
    reduced.addEventListener('change', schedule)
    if (follows) {
      window.addEventListener('pointermove', move, { passive: true })
      document.documentElement.addEventListener('pointerleave', leave)
    }
    redraw.current = () => {
      dirty = true
      schedule()
    }
    schedule()

    return () => {
      redraw.current = null
      cancelAnimationFrame(frame)
      observer.disconnect()
      window.removeEventListener('scroll', schedule)
      window.removeEventListener('resize', schedule)
      reduced.removeEventListener('change', schedule)
      window.removeEventListener('pointermove', move)
      document.documentElement.removeEventListener('pointerleave', leave)
    }
  }, [ref, pointer, intro])

  const refresh = useCallback(() => redraw.current?.(), [])
  return { refresh }
}
