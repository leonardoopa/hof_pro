/** Espera de uma lista: linhas no lugar do conteúdo que vem. */
export default function Skeleton({ rows = 4, label = 'Carregando…' }) {
  return (
    <div className="skeleton" role="status" aria-label={label}>
      {Array.from({ length: rows }, (_, i) => (
        <i key={i} />
      ))}
    </div>
  )
}
