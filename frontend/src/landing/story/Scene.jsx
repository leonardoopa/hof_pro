/** Uma cena da história. `Story` escreve nela `--t` (quanto da cena passou) e `--on` (quanto dela está à vista). */
export default function Scene({ id, title, text, side = 'left', empty = false, className = '', children }) {
  return (
    <section className={`lp-scene ${className}`.trim()} data-scene={id} data-side={side} aria-labelledby={`cena-${id}`}>
      <h2 id={`cena-${id}`}>{title}</h2>
      {text && <p>{text}</p>}
      <div className="lp-scene-body">{empty ? <p className="lp-empty">Marque um ponto no rosto para ver esta etapa.</p> : children}</div>
    </section>
  )
}
