import { useEffect, useRef, useState } from 'react'

/** Uma das fotos no quadro da comparação, desenhada uma vez por recorte. */
function Photo({ photo, matrix, view, label, className }) {
  const ref = useRef(null)
  useEffect(() => {
    const canvas = ref.current
    canvas.width = view.w
    canvas.height = view.h
    const ctx = canvas.getContext('2d')
    ctx.imageSmoothingQuality = 'high'
    ctx.transform(...matrix)
    ctx.drawImage(photo.img, 0, 0)
  }, [photo, matrix, view])
  return <canvas ref={ref} className={className} role="img" aria-label={label} />
}

/**
 * "Antes" e "Depois" no mesmo quadro, um de cada lado do divisor. O divisor anda arrastando na própria foto: por cima
 * dela há um controle deslizante comum, que também responde às setas do teclado.
 */
export default function CompareStage({ before, after, view }) {
  const [split, setSplit] = useState(50)
  return (
    <div className="evo-frame" style={{ '--aspect': view.w / view.h, '--split': `${split}%` }}>
      <Photo photo={before} matrix={view.matrices[0]} view={view} label="Foto de antes" />
      <Photo photo={after} matrix={view.matrices[1]} view={view} label="Foto de depois" className="evo-after" />
      <input
        className="evo-range"
        type="range"
        min="0"
        max="100"
        value={split}
        onChange={(e) => setSplit(Number(e.target.value))}
        aria-label="Posição do divisor entre antes e depois"
      />
      <span className="evo-divider" aria-hidden="true" />
    </div>
  )
}
