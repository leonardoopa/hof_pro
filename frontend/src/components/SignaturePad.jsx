import { useEffect, useImperativeHandle, useRef, useState } from 'react'

/**
 * Campo de assinatura em canvas (mouse, toque e caneta via Pointer Events), com o botão que o limpa.
 * A linha de base é só da tela: a imagem salva leva apenas o traço.
 */
export default function SignaturePad({ padRef, onChange }) {
  const canvas = useRef(null)
  const drawing = useRef(false)
  const [empty, setEmpty] = useState(true)

  // Resolução proporcional ao tamanho na tela (nítida em telas de alta densidade). Mudar width apaga o que havia.
  function reset() {
    const c = canvas.current
    const ratio = Math.min(window.devicePixelRatio || 1, 2)
    c.width = c.clientWidth * ratio
    c.height = c.clientHeight * ratio
    const ctx = c.getContext('2d')
    ctx.scale(ratio, ratio)
    ctx.lineWidth = 2.2
    ctx.lineCap = 'round'
    ctx.lineJoin = 'round'
    ctx.strokeStyle = '#111'
  }
  useEffect(reset, [])

  function clear() {
    reset()
    setEmpty(true)
    onChange?.(true)
  }

  useImperativeHandle(padRef, () => ({
    isEmpty: () => empty,
    toDataURL: () => canvas.current.toDataURL('image/png'),
  }))

  const pos = (e) => {
    const r = canvas.current.getBoundingClientRect()
    return [e.clientX - r.left, e.clientY - r.top]
  }

  function down(e) {
    e.preventDefault()
    if (empty) reset() // o aparelho pode ter girado desde que o campo abriu: sem isto o traço sai longe do dedo
    canvas.current.setPointerCapture(e.pointerId)
    drawing.current = true
    const ctx = canvas.current.getContext('2d')
    const [x, y] = pos(e)
    ctx.beginPath()
    ctx.moveTo(x, y)
    ctx.lineTo(x + 0.01, y) // ponto simples também deixa marca
    ctx.stroke()
    if (empty) {
      setEmpty(false)
      onChange?.(false)
    }
  }

  function move(e) {
    if (!drawing.current) return
    const ctx = canvas.current.getContext('2d')
    const [x, y] = pos(e)
    ctx.lineTo(x, y)
    ctx.stroke()
  }

  return (
    <div className="field sig-pad">
      <div className="sig-head">
        <span>Assine com o dedo, a caneta ou o mouse</span>
        <button type="button" className="btn ghost small" onClick={clear} disabled={empty}>
          Limpar
        </button>
      </div>
      <div className="sig-paper">
        <canvas
          ref={canvas}
          className="sig-canvas"
          aria-label="Campo de assinatura"
          onPointerDown={down}
          onPointerMove={move}
          onPointerUp={() => (drawing.current = false)}
          onPointerCancel={() => (drawing.current = false)}
        />
      </div>
    </div>
  )
}
