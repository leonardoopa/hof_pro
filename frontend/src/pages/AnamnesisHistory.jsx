import { Check, ChevronRight } from 'lucide-react'
import { useEffect, useState } from 'react'
import { api } from '../api/client'
import ErrorList from '../components/ErrorList'
import Skeleton from '../components/Skeleton'
import { changesLabel, versionRows } from './anamnesisVersions'
import { stamp } from './consentTerms'

/** Respostas de uma versão aberta. changed: o grupo do que mudou, com a resposta de antes em cada linha. */
function Answers({ title, rows, changed = false }) {
  if (!rows.length) return null
  return (
    <>
      {title && <h3>{title}</h3>}
      <ul className={`version-rows ${changed ? 'changed' : ''}`.trim()}>
        {rows.map((row, i) => (
          <li key={i}>
            <span>{row.label}</span>
            <div>
              <div className="version-value">{row.value || 'Em branco'}</div>
              {changed && <div className="version-before">Antes: {row.before || 'em branco'}</div>}
            </div>
          </li>
        ))}
      </ul>
    </>
  )
}

/** Somente leitura. `current` é o número da versão atual: quando muda, a lista é buscada de novo. */
export default function AnamnesisHistory({ patientId, current }) {
  const [versions, setVersions] = useState(null)
  const [error, setError] = useState(null)

  useEffect(() => {
    let alive = true
    api.anamnesis
      .versions(patientId)
      .then((list) => {
        if (!alive) return
        setVersions(list)
        setError(null)
      })
      .catch((err) => alive && setError(err))
    return () => {
      alive = false
    }
  }, [patientId, current])

  return (
    <section className="anamnesis-section version-history" aria-labelledby="historico-versoes">
      <header>
        <h2 id="historico-versoes">Histórico de versões</h2>
        <p>Cada alteração salva fica guardada. Abra para ver as respostas.</p>
      </header>
      <div>
        <ErrorList error={error} />
        {!versions && !error && <Skeleton rows={2} />}
        {versions?.map((version, index) => {
          const previous = versions[index + 1]
          const rows = versionRows(version, previous)
          const changed = rows.filter((row) => row.before !== null)
          const same = rows.filter((row) => row.before === null)
          return (
            <details className="version" key={version.number}>
              <summary>
                <ChevronRight size={18} aria-hidden="true" />
                <strong>Versão {version.number}</strong>
                {index === 0 && <span className="chip">Atual</span>}
                <span className={`version-signed ${index === 0 && !version.signature ? 'todo' : ''}`.trim()}>
                  {version.signature ? (
                    <>
                      <Check size={15} strokeWidth={2.4} aria-hidden="true" /> Assinada
                    </>
                  ) : (
                    'Sem assinatura'
                  )}
                </span>
                <span className="version-changes">{changesLabel(rows, previous)}</span>
                <span className="version-by">
                  Salva por {version.saved_by} em {stamp(version.saved_at)}.
                </span>
              </summary>
              <Answers title="Mudou nesta versão" rows={changed} changed />
              <Answers title={changed.length > 0 && 'Continuou igual'} rows={same} />
              {!rows.length && <p className="muted">Nenhuma resposta nesta versão.</p>}
            </details>
          )
        })}
      </div>
    </section>
  )
}
