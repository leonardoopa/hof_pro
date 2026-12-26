import { useEffect, useImperativeHandle, useRef } from 'react'
import { FACE, boxOf } from './geometry'
import { createRenderer } from './renderer'

const FILL = { position: 'absolute', inset: 0, width: '100%', height: '100%' }
// A base some na mesma curva do renderer, para a troca da foto pelo canvas não aparecer.
const FADE = 'linear-gradient(#000 86%, rgb(0 0 0 / 0.84) 89.5%, rgb(0 0 0 / 0.5) 93%, rgb(0 0 0 / 0.16) 96.5%, transparent)'
const PHOTO = { position: 'absolute', left: 0, top: 0, maxWidth: 'none', transformOrigin: '0 0', transform: 'scale(0)', maskImage: FADE }

/**
 * O retrato, preenchendo o pai. Quem usa manda o quadro por `ref.current.render(view)`, sem passar pelo React.
 * `ref.current.flat` diz que só há a foto (sem WebGL, ou ainda não): aí os pontos se projetam com `flat`.
 */
export default function Portrait({ ref, alt = '', onReady }) {
  const photo = useRef(null)
  const canvas = useRef(null)
  const now = useRef({ renderer: null, view: null })
  const ready = useRef(onReady)

  useEffect(() => {
    ready.current = onReady
  })

  function paint() {
    const { renderer, view } = now.current
    if (!view) return
    if (renderer) return renderer.draw(view)
    const { left, top, height } = boxOf(view.pose, view)
    photo.current.style.transform = `translate(${left}px, ${top}px) scale(${height / FACE.height})`
  }

  useImperativeHandle(ref, () => ({
    render(view) {
      now.current.view = view
      paint()
    },
    get flat() {
      return !now.current.renderer
    },
  }), [])

  useEffect(() => {
    const [image, surface, current] = [photo.current, canvas.current, now.current]

    function swap(renderer) {
      if (renderer === current.renderer) return
      current.renderer = renderer
      paint()
      image.style.opacity = renderer ? 0 : 1 // e não `visibility`, que levaria o alt junto
      surface.style.visibility = renderer ? 'visible' : 'hidden'
      ready.current?.()
    }
    const start = () => image.naturalWidth && swap(createRenderer(surface, image))
    const lose = (e) => {
      e.preventDefault() // sem isto o navegador não devolve o contexto
      swap(null)
    }

    if (image.complete) start()
    else image.addEventListener('load', start)
    surface.addEventListener('webglcontextlost', lose)
    surface.addEventListener('webglcontextrestored', start)
    return () => {
      image.removeEventListener('load', start)
      surface.removeEventListener('webglcontextlost', lose)
      surface.removeEventListener('webglcontextrestored', start)
      current.renderer?.dispose()
      current.renderer = null
    }
  }, [])

  return (
    <div style={{ ...FILL, overflow: 'hidden', pointerEvents: 'none' }}>
      <img ref={photo} src="/reference-face.webp" width={FACE.width} height={FACE.height} alt={alt} draggable={false} style={PHOTO} />
      <canvas ref={canvas} aria-hidden="true" style={FILL} />
    </div>
  )
}
