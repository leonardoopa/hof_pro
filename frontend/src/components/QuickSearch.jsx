import { Search } from 'lucide-react'
import { useEffect, useId, useMemo, useRef, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { api } from '../api/client'
import { ageFrom } from '../pages/age'
import { faceMapPoints } from '../planning/faceMap'
import { byTreatment, formatAmount } from '../planning/regions'
import ErrorList from './ErrorList'
import LineFace from './LineFace'
import Modal from './Modal'
import { NAV_GROUPS } from './nav'
import { quickFind, recentPatients } from './quickFind'

const SCREENS = NAV_GROUPS.flat()

/** Quem está marcado na lista, no campo violeta: trocar de pessoa move os pontos sobre o mesmo rosto. */
function Face({ patient }) {
  const points = faceMapPoints(patient?.map)
  return (
    <div className="quick-face violet" aria-hidden="true">
      <LineFace points={points} />
      <p>
        {points.length > 0 &&
          byTreatment(patient.map.points).map((t) => (
            <span key={t.key}>
              <i className="t-dot" style={{ '--c': t.color }} />
              {t.label} {formatAmount(t.amount)} {t.unit}
            </span>
          ))}
      </p>
    </div>
  )
}

function Option({ item, id, selected, onPick, onPoint }) {
  const ref = useRef(null)
  useEffect(() => {
    if (selected) ref.current.scrollIntoView({ block: 'nearest' })
  }, [selected])
  const { patient, screen } = item
  const Icon = screen?.icon
  const age = patient && ageFrom(patient.birth_date)
  return (
    <li ref={ref} id={id} role="option" aria-selected={selected} className="quick-row" onClick={() => onPick(item)} onMouseMove={onPoint}>
      {patient ? <LineFace size="mini" points={faceMapPoints(patient.map)} /> : <Icon size={20} strokeWidth={1.75} aria-hidden="true" />}
      <strong>{item.label}</strong>
      <span>{item.step ?? (patient ? patient.phone || (age != null ? `${age} anos` : '') : '')}</span>
    </li>
  )
}

/** Janela da busca rápida. A lista de pacientes é pedida uma vez, ao abrir; digitar só filtra. */
export default function QuickSearch({ onClose }) {
  const navigate = useNavigate()
  const id = useId()
  const [query, setQuery] = useState('')
  const [patients, setPatients] = useState(null)
  const [active, setActive] = useState(0)
  const [error, setError] = useState(null)
  const [recent] = useState(recentPatients)

  useEffect(() => {
    let live = true
    api.patients.list().then((rows) => live && setPatients(rows), (err) => live && setError(err))
    return () => {
      live = false
    }
  }, [])

  const items = useMemo(() => quickFind(query, { patients: patients ?? [], screens: SCREENS, recent }), [query, patients, recent])
  const current = items[Math.min(active, items.length - 1)]

  function pick(item) {
    onClose()
    navigate(item.to)
  }

  function onKeyDown(e) {
    if (e.key === 'Enter' && current) {
      e.preventDefault()
      pick(current)
    }
    const step = { ArrowDown: 1, ArrowUp: -1 }[e.key]
    if (!step || !items.length) return
    e.preventDefault()
    setActive((items.indexOf(current) + step + items.length) % items.length)
  }

  const waiting = !patients && !error
  return (
    <Modal title="Busca rápida" className="quick" onClose={onClose}>
      <div className="quick-main">
        <label className="quick-field">
          <Search size={24} strokeWidth={1.5} aria-hidden="true" />
          <input
            value={query}
            onChange={(e) => {
              setQuery(e.target.value)
              setActive(0)
            }}
            onKeyDown={onKeyDown}
            placeholder="Paciente ou tela"
            aria-label="Buscar paciente ou tela"
            role="combobox"
            aria-expanded={items.length > 0}
            aria-controls={`${id}-list`}
            aria-activedescendant={current && `${id}-${current.key}`}
            aria-autocomplete="list"
            autoComplete="off"
            spellCheck="false"
            enterKeyHint="go"
            autoFocus
          />
        </label>
        <ErrorList error={error} />
        <ul id={`${id}-list`} role="listbox" aria-label="Resultados">
          {items.map((item, i) => (
            <Option key={item.key} item={item} id={`${id}-${item.key}`} selected={item === current} onPick={pick} onPoint={() => setActive(i)} />
          ))}
        </ul>
        <p className="quick-none" role="status">
          {!items.length && (waiting ? 'Carregando os pacientes…' : `Nada encontrado para "${query.trim()}". Paciente arquivado fica em Pacientes, em "Ver arquivados".`)}
        </p>
        <p className="quick-hint">Junte a etapa ao nome para ir direto a ela: "ana evolução".</p>
      </div>
      <Face patient={current?.patient} />
    </Modal>
  )
}
