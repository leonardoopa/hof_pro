import { Search, UserPlus } from 'lucide-react'
import { useId, useState } from 'react'
import LineFace from '../components/LineFace'
import { findPatients, recentPatients } from '../components/quickFind'
import { faceMapPoints } from '../planning/faceMap'
import Shortcuts from './Shortcuts'

const SHOWN = 5
const hasLetter = (text) => /\p{L}/u.test(text)

function Option({ id, selected, onPick, children }) {
  return (
    <li id={id} role="option" aria-selected={selected} onClick={onPick}>
      {children}
    </li>
  )
}

/** Busca pelo nome, telefone ou CPF. Sem nada digitado, os pacientes abertos há pouco ficam à mão. */
function PatientSearch({ patients, canBeNew, autoFocus, onPick }) {
  const id = useId()
  const [query, setQuery] = useState('')
  const [active, setActive] = useState(0)
  const [recent] = useState(recentPatients)
  const typed = query.trim()
  const found = typed ? findPatients(typed, patients ?? [], SHOWN) : []
  const options = found.map((p) => ({ key: p.id, pick: () => onPick(p), patient: p }))
  if (typed && patients && canBeNew) {
    options.push({ key: 'novo', pick: () => onPick(hasLetter(typed) ? { full_name: typed, phone: '' } : { full_name: '', phone: typed }) })
  }
  const current = Math.min(active, options.length - 1)
  const lately = typed ? [] : findPatients('', patients ?? [], 3, recent)

  const onKeyDown = (e) => {
    const step = { ArrowDown: 1, ArrowUp: -1 }[e.key]
    if (e.key === 'Enter' && typed) {
      e.preventDefault() // Enter escolhe; quem agenda é o botão
      options[current]?.pick()
    } else if (step && options.length) {
      e.preventDefault()
      setActive((current + step + options.length) % options.length)
    }
  }

  return (
    <div className="field who">
      <label htmlFor={id}>Paciente</label>
      <span className="search">
        <Search size={17} aria-hidden="true" />
        <input
          id={id}
          className="input"
          value={query}
          onChange={(e) => {
            setQuery(e.target.value)
            setActive(0)
          }}
          onKeyDown={onKeyDown}
          placeholder="Nome, telefone ou CPF"
          role="combobox"
          aria-expanded={options.length > 0}
          aria-controls={`${id}-list`}
          aria-activedescendant={options.length ? `${id}-${options[current].key}` : undefined}
          aria-autocomplete="list"
          autoComplete="off"
          autoCorrect="off"
          spellCheck="false"
          autoFocus={autoFocus}
        />
      </span>
      {options.length > 0 && (
        <ul id={`${id}-list`} role="listbox" aria-label="Pacientes encontrados">
          {options.map(({ key, pick, patient }, i) => (
            <Option key={key} id={`${id}-${key}`} selected={i === current} onPick={pick}>
              {patient ? <LineFace size="mini" points={faceMapPoints(patient.map)} /> : <UserPlus size={20} strokeWidth={1.75} aria-hidden="true" />}
              <strong>{patient ? patient.full_name : `Paciente novo: ${typed}`}</strong>
              {patient && <span>{patient.phone}</span>}
            </Option>
          ))}
        </ul>
      )}
      {typed && patients && !options.length && <p className="field-hint">Nenhum paciente ativo com esse nome.</p>}
      {lately.length > 0 && (
        <Shortcuts label="Abertos há pouco" options={lately.map((p) => [p.id, p.full_name])} onPick={(picked) => onPick(patients.find((p) => p.id === picked))} />
      )}
    </div>
  )
}

/** De quem é o horário. `value`: nulo (a escolher), { id, full_name, phone, map } de quem tem ficha ou { full_name, phone }
    de quem ainda não tem. */
export default function PatientField({ value, onChange, patients, canBeNew, autoFocus }) {
  const [touched, setTouched] = useState(false) // só depois de uma escolha o foco segue de um campo para o outro
  const change = (next) => {
    setTouched(true)
    onChange(next)
  }
  if (!value) return <PatientSearch patients={patients} canBeNew={canBeNew} autoFocus={autoFocus || touched} onPick={change} />
  if (value.id) {
    return (
      <div className="field">
        <span>Paciente</span>
        <div className="picked">
          <LineFace size="mini" points={faceMapPoints(value.map)} />
          <strong>{value.full_name}</strong>
          <span>{value.phone}</span>
          <button type="button" className="btn small" autoFocus={touched} onClick={() => change(null)}>
            Trocar
          </button>
        </div>
      </div>
    )
  }
  return (
    <div className="agenda-row new-patient">
      <label className="field">
        <span>Nome</span>
        <input className="input" value={value.full_name} onChange={(e) => onChange({ ...value, full_name: e.target.value })} maxLength={150} autoComplete="off" autoFocus={touched && !value.full_name} />
      </label>
      <label className="field">
        <span>Telefone</span>
        <input className="input" type="tel" value={value.phone} onChange={(e) => onChange({ ...value, phone: e.target.value })} maxLength={30} autoComplete="off" autoFocus={touched && Boolean(value.full_name)} />
      </label>
      <button type="button" className="btn ghost small" onClick={() => change(null)}>
        <Search size={16} aria-hidden="true" /> Buscar nos cadastrados
      </button>
    </div>
  )
}
