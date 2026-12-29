import { Tags } from 'lucide-react'
import { useCallback, useEffect, useRef, useState } from 'react'
import { api } from '../api/client'
import ActionMenu from '../components/ActionMenu'
import ErrorList from '../components/ErrorList'
import Modal from '../components/Modal'
import Skeleton from '../components/Skeleton'
import { GROUPS, REGIONS, TREATMENTS, regionLabel, treatmentColor } from '../planning/regions'
import { centsToInput, formatBRL, parseBRL } from './money'
import { THIRD_LABEL } from './tercos'

const treatmentOf = (key) => TREATMENTS.find((t) => t.key === key)
const treatmentLabel = (key) => treatmentOf(key)?.label ?? key
const unitOf = (key) => treatmentOf(key)?.unit ?? 'ml'
// No seletor de região, o terço completo vale "terco:<grupo>"; o resto é a chave da região ('' = qualquer região).
const THIRD_PREFIX = 'terco:'
const thirdOf = (choice) => (choice.startsWith(THIRD_PREFIX) ? choice.slice(THIRD_PREFIX.length) : null)
const choiceOf = (price) => (price?.pricing === 'terco' ? `${THIRD_PREFIX}${price.group}` : (price?.region ?? ''))
const placeLabel = (choice) => (thirdOf(choice) ? THIRD_LABEL[thirdOf(choice)] : choice ? regionLabel(choice) : '')
const suggestName = (treatment, choice) => (choice ? `${treatmentLabel(treatment)} — ${placeLabel(choice)}` : treatmentLabel(treatment))

/**
 * Cria (price = null) ou edita um preço. Por unidade: o preço da região vence o genérico; um ativo por tratamento +
 * região. Terço completo: valor fechado do terço, um ativo por tratamento + terço.
 */
function PriceModal({ price, onClose, onSaved }) {
  const [treatment, setTreatment] = useState(price?.treatment ?? 'botox')
  const [region, setRegion] = useState(choiceOf(price))
  const [name, setName] = useState(price?.name ?? suggestName('botox', ''))
  const [value, setValue] = useState(price ? centsToInput(price.unit_price_cents) : '')
  const [error, setError] = useState(null)
  const [busy, setBusy] = useState(false)
  const nameTouched = useRef(Boolean(price)) // o nome acompanha tratamento e região até a pessoa escrever o próprio
  const third = thirdOf(region)

  const pick = (nextTreatment, nextRegion) => {
    setTreatment(nextTreatment)
    setRegion(nextRegion)
    if (!nameTouched.current) setName(suggestName(nextTreatment, nextRegion))
  }

  async function submit(e) {
    e.preventDefault()
    if (busy) return
    const cents = parseBRL(value)
    if (!name.trim()) return setError({ messages: ['Informe o nome do preço.'] })
    if (cents === null) return setError({ messages: ['Informe o preço em reais (ex.: 1.234,56).'] })
    setBusy(true)
    setError(null)
    const body = third
      ? { name: name.trim(), treatment, pricing: 'terco', group: third, region: null, unit_price_cents: cents }
      : { name: name.trim(), treatment, pricing: 'unidade', group: null, region: region || null, unit_price_cents: cents }
    try {
      await (price ? api.finance.updatePriceItem(price.id, body) : api.finance.createPriceItem(body))
      onSaved(price ? 'Preço atualizado.' : 'Preço cadastrado.')
    } catch (err) {
      setError(err)
      setBusy(false)
    }
  }

  return (
    <Modal title={price ? 'Editar preço' : 'Novo preço'} onClose={onClose}>
      <form onSubmit={submit}>
        <ErrorList error={error} />
        <div className="form-row">
          <label className="field">
            <span>Tratamento</span>
            <select className="input" value={treatment} onChange={(e) => pick(e.target.value, region)}>
              {TREATMENTS.map((t) => (
                <option key={t.key} value={t.key}>
                  {t.label}
                </option>
              ))}
            </select>
          </label>
          <label className="field">
            <span>Região (opcional)</span>
            <select className="input" value={region} onChange={(e) => pick(treatment, e.target.value)}>
              <option value="">Qualquer região</option>
              {GROUPS.map((group) => (
                <optgroup key={group.key} label={group.label}>
                  {THIRD_LABEL[group.key] && <option value={`${THIRD_PREFIX}${group.key}`}>{THIRD_LABEL[group.key]}</option>}
                  {REGIONS.filter((r) => r.group === group.key).map((r) => (
                    <option key={r.key} value={r.key}>
                      {r.label}
                    </option>
                  ))}
                </optgroup>
              ))}
            </select>
          </label>
        </div>
        <label className="field">
          <span>Nome</span>
          <input
            className="input"
            value={name}
            maxLength={120}
            onChange={(e) => {
              nameTouched.current = true
              setName(e.target.value)
            }}
          />
        </label>
        <label className="field">
          <span>{third ? 'Preço do terço completo (R$)' : `Preço por ${unitOf(treatment)} (R$)`}</span>
          <input className="input" value={value} onChange={(e) => setValue(e.target.value)} inputMode="decimal" autoComplete="off" placeholder="0,00" autoFocus />
        </label>
        <p className="fin-note">
          {third
            ? `Valor fechado do terço inteiro, sem contar ${unitOf(treatment)}. O orçamento do plano continua por ${unitOf(treatment)}. Quando ele tiver ${treatmentLabel(treatment)} em 2 ou mais regiões do terço, aparece a sugestão de trocar essas linhas por este valor.`
            : `O preço é por ${unitOf(treatment)} do plano. Sem região, vale para qualquer região do tratamento. Se a região tiver preço próprio, vale o dela.`}
        </p>
        <div className="modal-actions">
          <button type="button" className="btn" onClick={onClose}>
            Cancelar
          </button>
          <button className="btn primary" disabled={busy}>
            {busy ? 'Salvando…' : 'Salvar'}
          </button>
        </div>
      </form>
    </Modal>
  )
}

/** Uma linha da tabela. O preço desativado fica à vista, apagado, e volta pelo menu. */
function PriceRow({ price: p, busy, onEdit, onToggle }) {
  const toggle = p.active ? 'Desativar' : 'Reativar'
  return (
    <tr className={p.active ? undefined : 'is-off'}>
      <th scope="row">
        {p.name}
        {!p.active && <span className="chip canceled">Desativado</span>}
      </th>
      <td>
        <span className="price-treatment">
          <i className="t-dot" style={{ '--c': treatmentColor(p.treatment) }} /> {treatmentLabel(p.treatment)}
        </span>
      </td>
      <td>{p.pricing === 'terco' ? THIRD_LABEL[p.group] : p.region ? regionLabel(p.region) : <span className="muted">Qualquer região</span>}</td>
      <td className="num main-value">
        <span className="figure">{formatBRL(p.unit_price_cents)}</span> <span className="price-unit">{p.pricing !== 'terco' && `por ${unitOf(p.treatment)}`}</span>
      </td>
      <td>
        <div className="price-actions">
          <button type="button" className="btn small" onClick={onEdit} aria-label={`Editar ${p.name}`}>
            Editar
          </button>
          <ActionMenu label={`Mais opções de ${p.name}`}>
            <button type="button" className="btn ghost" onClick={onToggle} disabled={busy} aria-label={`${toggle} ${p.name}`}>
              {toggle}
            </button>
          </ActionMenu>
        </div>
      </td>
    </tr>
  )
}

/** `creating` abre o formulário de um preço novo: o botão fica no alto da tela. */
export default function PricesTab({ notify, creating, onCreating }) {
  const [items, setItems] = useState(null)
  const [error, setError] = useState(null)
  const [editing, setEditing] = useState(null)
  const [busyId, setBusyId] = useState(null)

  const load = useCallback(() => {
    return api.finance
      .priceItems()
      .then((rows) => {
        setItems(rows)
        setError(null)
      })
      .catch(setError)
  }, [])

  useEffect(() => {
    load()
  }, [load])

  async function toggle(item) {
    if (busyId) return
    setBusyId(item.id)
    try {
      await api.finance.updatePriceItem(item.id, { active: !item.active })
      notify(item.active ? 'Preço desativado.' : 'Preço reativado.')
      await load()
    } catch (err) {
      setError(err) // ex.: reativar quando já há outro ativo para o mesmo tratamento e região
    } finally {
      setBusyId(null)
    }
  }

  const close = () => {
    setEditing(null)
    onCreating(false)
  }
  const sorted = items && [...items].sort((a, b) => Number(b.active) - Number(a.active))

  return (
    <>
      <ErrorList error={error} />
      {items === null && !error && <Skeleton rows={4} />}
      {items === null && error && (
        <button type="button" className="btn" onClick={load}>
          Tentar de novo
        </button>
      )}
      {items?.length === 0 && (
        <div className="empty-state">
          <Tags size={26} aria-hidden="true" />
          <h2>Nenhum preço cadastrado</h2>
          <p>Cadastre o preço por unidade de cada tratamento, e o orçamento já sai do plano com os valores.</p>
          <button type="button" className="btn" onClick={() => onCreating(true)}>
            Novo preço
          </button>
        </div>
      )}
      {sorted?.length > 0 && (
        <>
          <p className="fin-note">
            O orçamento feito a partir do plano usa estes preços, por U ou por ml. Se a região tiver preço próprio, vale o dela. O preço de terço completo é fechado e aparece no orçamento como sugestão de troca.
          </p>
          <table className="table stack prices" aria-label="Preços">
            <thead>
              <tr>
                <th scope="col">Nome</th>
                <th scope="col">Tratamento</th>
                <th scope="col">Região</th>
                <th scope="col" className="num">
                  Preço
                </th>
                <th scope="col">
                  <span className="sr-only">Ações</span>
                </th>
              </tr>
            </thead>
            <tbody>
              {sorted.map((p) => (
                <PriceRow key={p.id} price={p} busy={busyId === p.id} onEdit={() => setEditing(p)} onToggle={() => toggle(p)} />
              ))}
            </tbody>
          </table>
        </>
      )}

      {(creating || editing) && (
        <PriceModal
          price={editing}
          onClose={close}
          onSaved={(message) => {
            close()
            notify(message)
            load()
          }}
        />
      )}
    </>
  )
}
