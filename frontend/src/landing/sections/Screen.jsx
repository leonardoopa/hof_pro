/** Captura do sistema nos dois temas; o CSS mostra a do tema em uso, e o navegador só baixa a que aparece. */
export default function Screen({ name, alt, width, height, className = '' }) {
  return (
    <span className={`lp-screen ${className}`.trim()}>
      {['light', 'dark'].map((theme) => (
        <img key={theme} className={theme} src={`/landing/${name}-${theme}.webp`} alt={alt} width={width} height={height} loading="lazy" decoding="async" />
      ))}
    </span>
  )
}
