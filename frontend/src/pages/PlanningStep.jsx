import { AlertTriangle, CheckCheck, ChevronLeft, ChevronUp, Eye, EyeOff, MousePointerClick, Minus, PackagePlus, Pencil, Plus, Receipt, Save, ScanFace, Trash2, X } from 'lucide-react'
import { Fragment, useEffect, useMemo, useRef, useState } from 'react'
import { Link, useNavigate, useOutletContext } from 'react-router-dom'
import { api } from '../api/client'
import ConfirmModal from '../components/ConfirmModal'
import ErrorList from '../components/ErrorList'
import { useToast } from '../components/Toast'
import Modal from '../components/Modal'
import FaceStage from '../planning/FaceStage'
import { MODEL_FACE, MODEL_TEMPLATE } from '../planning/modelFace'
import NewLotModal from '../planning/NewLotModal'
import { PENDING_COLOR, hasPending, newPoint, nextLabel, withTreatment } from '../planning/pointFlow'
import TreatmentPicker from '../planning/TreatmentPicker'
import {
  BILATERAL,
  GROUPS,
  REGIONS,
  SIDE_LABEL,
  TREATMENTS,
  assignSides,
  describeTotals,
  formatAmount,
  parseAmount,
  pointLabel,
  regionLabel,
  regionOf,
  round2,
  totalsOf,
  treatmentOf,
} from '../planning/regions'
import { DEPTHS, TECHNIQUES, UNIT_BY_TREATMENT, lotLabel } from '../planning/technique'

let uidCounter = 0
const withUid = (point) => ({ uid: `p${++uidCounter}`, ...point })
const clamp = (n, min, max) => Math.min(max, Math.max(min, n))
const round4 = (n) => Math.round(n * 10000) / 10000

const clampAmount = (n) => clamp(round2(n), 0, 200)

const colorOf = (p) => (p.pending ? PENDING_COLOR : treatmentOf(p.treatment).color)
// Objeto fixo: o ErrorList rola até a mensagem quando ela muda, não a cada render.
const SAVE_BLOCKED = { message: 'Escolha o tratamento do ponto marcado antes de salvar.' }

/**
 * Quantidade de um ponto. É campo de texto de propósito: input type=number descarta a vírgula em navegador fora
 * de pt-BR, e "0,3" viraria 3, dose dez vezes maior.
 */
function AmountField({ value, onChange, onStep, ...props }) {
  const [draft, setDraft] = useState(null) // texto em digitação; null = mostra a quantidade guardada
  return (
    <input
      {...props}
      className="input mini"
      inputMode="decimal"
      autoComplete="off"
      value={draft ?? formatAmount(value)}
      onChange={(e) => {
        const text = e.target.value.replace(/[^\d.,-]/g, '')
        const typed = parseAmount(text)
        const amount = clampAmount(typed)
        setDraft(typed === amount ? text : null) // fora do limite ou com casas demais: mostra o que ficou valendo
        onChange(amount)
      }}
      onBlur={() => setDraft(null)}
      onKeyDown={(e) => {
        if (e.key !== 'ArrowUp' && e.key !== 'ArrowDown') return
        e.preventDefault()
        setDraft(null)
        onStep(e.key === 'ArrowUp' ? 1 : -1)
      }}
    />
  )
}

export default function PlanningStep() {
  const { patient } = useOutletContext()
  const navigate = useNavigate()
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState(null)
  const [anamnesisDone, setAnamnesisDone] = useState(true)

  // O planejamento é sempre sobre o rosto de referência; as fotos do paciente ficam para o antes e depois (Evolução).
  const image = MODEL_FACE
  const [plan, setPlan] = useState(null)
  const [points, setPoints] = useState([])
  const [notes, setNotes] = useState('')
  const [dirty, setDirty] = useState(false)
  const [busy, setBusy] = useState(false)
  const [confirm, setConfirm] = useState(null) // { title, message, confirmLabel, onConfirm }
  const [lots, setLots] = useState([]) // lotes disponíveis (saldo > 0 e válidos) do estoque
  const [lotFor, setLotFor] = useState(null) // ponto que recebe um lote novo, criado no modal

  // Tratamento dos próximos pontos: null até a primeira escolha da sessão (o primeiro ponto nasce pendente).
  const [nextTreatment, setNextTreatment] = useState(null)
  const [nextOpen, setNextOpen] = useState(false) // escolha do tratamento dos próximos pontos aberta
  const [saveBlocked, setSaveBlocked] = useState(false) // tentou salvar com ponto pendente
  const [zone, setZone] = useState(null) // { region, side } em zoom
  const [hoverRegion, setHoverRegion] = useState(null)
  const [selected, setSelected] = useState(null)
  const [showMarks, setShowMarks] = useState(true) // false = rosto limpo, sem pontos nem rótulos
  const [notesOpen, setNotesOpen] = useState(false)

  const [toast, toastNode] = useToast()

  const totals = useMemo(() => totalsOf(points), [points])

  // ---- carregar o plano ----
  // Plano salvo com ou sem foto abre no rosto de referência, com as mesmas coordenadas.
  const loaded = useRef(false)
  useEffect(() => {
    // Com os dados ocultos não carrega nada. Ao mostrar de novo, se o plano já estava aberto, o rascunho continua como estava.
    if (patient.anonymized_at || loaded.current) return
    let alive = true
    ;(async () => {
      try {
        const [plans, anamnesis, availableLots] = await Promise.all([
          api.plans.list(patient.id),
          api.anamnesis.get(patient.id),
          api.inventory.lots({ available: true }).catch(() => []), // estoque é opcional para planejar
        ])
        const saved = plans[0] ? await api.plans.get(plans[0].id) : null
        if (!alive) return
        loaded.current = true
        setAnamnesisDone(Boolean(anamnesis.updated_at))
        setLots(availableLots)
        setPlan(saved)
        setNotes(saved?.notes ?? '')
        setPoints(
          assignSides(
            (saved?.points ?? []).map((p) =>
              withUid({
                region: p.region,
                point_key: p.point_key ?? '',
                treatment: p.treatment,
                x: p.x,
                y: p.y,
                amount: p.amount,
                technique: p.technique,
                depth: p.depth,
                lot_id: p.lot_id,
              }),
            ),
          ),
        )
      } catch (err) {
        if (alive) setError(err)
      } finally {
        if (alive) setLoading(false)
      }
    })()
    return () => {
      alive = false
    }
  }, [patient.id, patient.anonymized_at])

  useEffect(() => {
    if (!dirty) return
    const warn = (e) => e.preventDefault()
    window.addEventListener('beforeunload', warn)
    return () => window.removeEventListener('beforeunload', warn)
  }, [dirty])

  // Esc fecha a escolha dos próximos pontos; sem ela, volta para o rosto inteiro. Modal aberto ou campo em edição ficam com a tecla.
  useEffect(() => {
    if (!zone) return
    const onKey = (e) => {
      if (e.key !== 'Escape' || document.querySelector('.overlay') || e.target.closest?.('input, select, textarea')) return
      if (nextOpen) setNextOpen(false)
      else {
        setZone(null)
        setSelected(null)
      }
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [zone, nextOpen])

  // O aviso de salvar bloqueado some quando não há mais ponto pendente.
  const pending = hasPending(points)
  useEffect(() => {
    if (!pending) setSaveBlocked(false)
  }, [pending])

  // Ao abrir uma região, o rosto inteiro vem para a tela, com os controles que ficam embaixo dele.
  const stageWrap = useRef(null)
  const reveal = () =>
    requestAnimationFrame(() =>
      stageWrap.current?.scrollIntoView({
        block: 'nearest',
        behavior: window.matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth',
      }),
    )
  // Rola só ao abrir a região, ao criar um ponto pelo toque e ao escolher no painel abaixo do rosto (que muda de altura).
  // Escolher um ponto na lista não rola: no celular a lista fica abaixo do rosto e a página voltaria para cima.
  useEffect(() => {
    if (zone) reveal()
  }, [zone?.region, zone?.side])

  // ---- edição de pontos ----
  const edit = (fn) => {
    setPoints(fn)
    setDirty(true)
  }
  const patchPoint = (id, patch) => edit((ps) => ps.map((p) => (p.uid === id ? { ...p, ...patch } : p)))

  // Ponto zerado ganha a dose inicial do próprio tratamento; ponto pendente ainda não tem quantidade.
  const stepAmount = (id, direction) =>
    edit((ps) =>
      ps.map((p) => {
        if (p.uid !== id || p.pending) return p
        const t = treatmentOf(p.treatment)
        if (p.amount === 0 && direction > 0) return { ...p, amount: t.initial }
        return { ...p, amount: clampAmount(p.amount + direction * t.step) }
      }),
    )

  const typeAmount = (id, amount) => edit((ps) => ps.map((p) => (p.uid === id && !p.pending ? { ...p, amount } : p)))

  // Tratamento escolhido para um ponto vira o dos próximos: o toque seguinte repete o último tratamento.
  function chooseTreatment(id, key) {
    edit((ps) =>
      ps.map((p) => {
        if (p.uid !== id) return p
        const next = withTreatment(p, key)
        return UNIT_BY_TREATMENT[key] === UNIT_BY_TREATMENT[p.treatment] ? next : { ...next, lot_id: null }
      }),
    )
    setNextTreatment(key)
  }

  const movePoint = (id, x, y) => patchPoint(id, { x, y })
  const removePoint = (id) => {
    edit((ps) => ps.filter((p) => p.uid !== id))
    setSelected(null)
  }

  // Toque livre na região cria um ponto sem nome, com o último tratamento escolhido (ou pendente, sem nenhum).
  // Escolha feita no painel abaixo do rosto: o painel muda de altura e continua inteiro na tela.
  function pickInPanel(id, key) {
    chooseTreatment(id, key)
    reveal()
  }

  function addPoint(x, y) {
    const point = withUid(newPoint({ x, y, zone, nextTreatment }))
    edit((ps) => [...ps, point])
    setSelected(point.uid)
    setNextOpen(false)
    setShowMarks(true) // o ponto novo precisa aparecer
    reveal() // o painel do ponto aparece ou muda de altura abaixo do rosto
  }

  function openRegion(region, side) {
    const sides = BILATERAL.has(region) ? ['D', 'E'] : ['C']
    const target = side ?? sides[0]
    const here = points.filter((p) => p.region === region && p.side === target)
    setZone({ region, side: target })
    setNextOpen(false)
    setSelected((here.find((p) => p.pending) ?? here[0])?.uid ?? null)
  }

  const closeRegion = () => {
    setZone(null)
    setNextOpen(false)
    setSelected(null)
  }

  const toggleMarks = () => setShowMarks(!showMarks)

  // ---- salvar ----
  async function save() {
    // Ponto sem tratamento não vai para a API: o aviso leva até ele.
    const waiting = points.find((p) => p.pending)
    if (waiting) {
      setSaveBlocked(true)
      setZone({ region: waiting.region, side: waiting.side })
      setNextOpen(false)
      setSelected(waiting.uid)
      setShowMarks(true)
      return
    }
    setBusy(true)
    setError(null)
    const body = {
      photo_id: null, // o plano é sempre sobre o rosto de referência
      title: plan?.title ?? '',
      notes,
      points: points.map(({ region, point_key, treatment: t, x, y, amount, technique, depth, lot_id }) => ({
        region,
        point_key: point_key ?? '',
        treatment: t,
        x: round4(x),
        y: round4(y),
        amount,
        technique: technique ?? '',
        depth: depth ?? '',
        lot_id: lot_id ?? null,
      })),
    }
    try {
      setPlan(plan ? await api.plans.update(plan.id, body) : await api.plans.create(patient.id, body))
      setDirty(false)
      toast('Plano salvo')
    } catch (err) {
      setError(err)
    } finally {
      setBusy(false)
    }
  }

  // Antes da baixa, os avisos de segurança (termo, intervalo de toxina, zona de risco, lote...). Avisam, não bloqueiam.
  async function askMarkApplied() {
    let items = []
    try {
      items = (await api.plans.applyCheck(plan.id)).items
    } catch {
      items = [{ code: 'falha', level: 'info', message: 'Não foi possível checar os avisos agora.' }]
    }
    setConfirm({
      title: 'Marcar como aplicado',
      message: (
        <>
          {items.length > 0 && (
            <span className="apply-check" role="list" aria-label="Avisos antes de aplicar">
              {items.map((i) => (
                <span key={i.code} role="listitem" className={`apply-check-item ${i.level}`}>
                  <AlertTriangle size={14} /> {i.message}
                </span>
              ))}
            </span>
          )}
          Marcar como aplicado dá baixa no saldo dos lotes informados e trava a edição deste plano. Continuar?
        </>
      ),
      confirmLabel: 'Marcar como aplicado',
      onConfirm: markApplied,
    })
  }

  async function markApplied() {
    setBusy(true)
    setError(null)
    try {
      const result = await api.plans.apply(plan.id)
      setPlan(await api.plans.get(plan.id))
      setLots(await api.inventory.lots({ available: true }))
      toast(
        result.without_lot
          ? `Aplicado. ${result.applications} baixa(s); ${result.without_lot} ponto(s) sem lote`
          : `Aplicado. ${result.applications} baixa(s) no estoque`,
      )
    } catch (err) {
      setError(err)
    } finally {
      setBusy(false)
    }
  }

  // Orçamento do plano salvo (preços da tabela do financeiro); abre em /financeiro, com os avisos de itens sem preço.
  async function generateBudget() {
    setBusy(true)
    setError(null)
    try {
      const budget = await api.finance.budgetFromPlan(plan.id)
      navigate(`/financeiro?orcamento=${budget.id}`, { state: { warnings: budget.warnings } })
    } catch (err) {
      setError(err)
      setBusy(false)
    }
  }

  // Plano aplicado fica travado: um novo plano parte dos mesmos pontos, sem lotes.
  function startNewPlan() {
    setPlan(null)
    setPoints((ps) => ps.map((p) => ({ ...p, lot_id: null })))
    setDirty(true)
  }

  if (patient.anonymized_at) {
    return (
      <div className="empty-state">
        <EyeOff size={28} />
        <h2>Planejamento oculto</h2>
        <p>O plano e os pontos continuam guardados. Use "Mostrar dados" para vê-los e editar o plano.</p>
      </div>
    )
  }
  if (loading) return <div className="boot">Carregando…</div>

  const applied = Boolean(plan?.applied_at)
  const lotOptions = (p) => {
    const unit = UNIT_BY_TREATMENT[p.treatment]
    const list = lots.filter((l) => l.unit === unit)
    return p.lot_id && !list.some((l) => l.id === p.lot_id) ? [...list, { id: p.lot_id, stale: true }] : list
  }
  const pickedLot = (p) => (p.lot_id ? lots.find((l) => l.id === p.lot_id) : null)
  const zonePoints = zone ? points.filter((p) => p.region === zone.region && p.side === zone.side) : []
  const selectedIndex = zonePoints.findIndex((p) => p.uid === selected)
  const selectedPoint = selectedIndex >= 0 ? zonePoints[selectedIndex] : null
  const savedText = dirty ? 'Alterações não salvas' : plan ? `Salvo em ${new Date(plan.updated_at).toLocaleString('pt-BR')}` : ''

  return (
    <div className={`planning ${zone ? 'zoomed' : ''}`}>
      <section className="card planner-card">
        <header className="planner-head">
          <div className="planner-title">
            <ScanFace size={18} />
            <div>
              <strong>Planejamento facial</strong>
              <span className="planner-status">{savedText}</span>
            </div>
          </div>
          {/* Totais em uma linha, sem painel: a tela é do rosto. */}
          {!anamnesisDone && (
            <Link to="../anamnese" className="chip warn" title="Anamnese ainda não preenchida">
              Anamnese pendente
            </Link>
          )}
          <div className="totals">
            <span title="Total de unidades (toxina)">{formatAmount(totals.units)} U</span>
            <span title="Total de ml (preenchimento e demais)">{formatAmount(totals.ml)} ml</span>
            <span title="Número de áreas">
              {totals.areas} {totals.areas === 1 ? 'área' : 'áreas'}
            </span>
          </div>
          <div className="planner-actions">
            <select
              className="input mini region-jump"
              value=""
              onChange={(e) => e.target.value && openRegion(e.target.value)}
              aria-label="Ir para região"
            >
              <option value="">Ir para região…</option>
              {GROUPS.map((group) => (
                <optgroup key={group.key} label={group.label}>
                  {REGIONS.filter((r) => r.group === group.key).map((r) => (
                    <option key={r.key} value={r.key}>
                      {r.label}
                    </option>
                  ))}
                </optgroup>
              ))}
            </select>
            <button className="btn" onClick={() => setNotesOpen(true)}>
              <Pencil size={16} /> Observações{notes.trim() && <i className="has-notes" aria-label="com texto" />}
            </button>
            {applied ? (
              <button className="btn" onClick={startNewPlan}>
                Novo plano a partir deste
              </button>
            ) : (
              plan && (
                <button className="btn" onClick={askMarkApplied} disabled={busy || dirty} title={dirty ? 'Salve o plano antes' : undefined}>
                  <CheckCheck size={16} /> Marcar como aplicado
                </button>
              )
            )}
            {plan && (
              <button className="btn" onClick={generateBudget} disabled={busy || dirty} title={dirty ? 'Salve o plano antes' : 'Orçamento com os preços cadastrados no Financeiro'}>
                <Receipt size={16} /> Gerar orçamento
              </button>
            )}
            <button className="btn primary" onClick={save} disabled={busy || applied}>
              <Save size={16} /> {busy ? 'Salvando…' : 'Salvar plano'}
            </button>
          </div>
        </header>

        {applied && (
          <div className="alert ok">Aplicado em {new Date(plan.applied_at).toLocaleString('pt-BR')}. Plano travado; estoque baixado.</div>
        )}
        <ErrorList error={error} />
        <ErrorList error={saveBlocked && pending ? SAVE_BLOCKED : null} kind="warn" />

        <div className={`planner ${zone ? 'zoomed' : ''}`}>
          <div ref={stageWrap} className="planner-stage" style={{ '--aspect': image.naturalWidth / image.naturalHeight }}>
            {zone && (
              <div className="stage-toolbar">
                <button className="btn small" onClick={closeRegion}>
                  <ChevronLeft size={15} /> Todas as regiões
                </button>
                <strong>{regionLabel(zone.region)}</strong>
                {BILATERAL.has(zone.region) && (
                  <div className="yesno" role="group" aria-label="Lado do rosto">
                    {['D', 'E'].map((side) => (
                      <button key={side} type="button" aria-pressed={zone.side === side} onClick={() => openRegion(zone.region, side)}>
                        {SIDE_LABEL[side]}
                      </button>
                    ))}
                  </div>
                )}
              </div>
            )}

            <div className="stage-frame">
              <FaceStage
                imageUrl={image.src}
                alt="Rosto simétrico de referência"
                aspect={image.naturalWidth / image.naturalHeight}
                points={points}
                zone={zone}
                selectedId={selected}
                hoverRegion={hoverRegion}
                readOnly={applied}
                showMarks={showMarks}
                template={MODEL_TEMPLATE}
                onPickRegion={openRegion}
                onHoverRegion={setHoverRegion}
                onSelectPoint={setSelected}
                onMovePoint={movePoint}
                onAddPoint={addPoint}
              />

              <div className="stage-tools" role="toolbar" aria-label="Ferramentas da imagem">
                <button
                  className={`tool ${showMarks ? '' : 'on'}`}
                  style={{ '--i': 0 }}
                  data-label={showMarks ? 'Ocultar pontos' : 'Mostrar pontos'}
                  aria-label={showMarks ? 'Ocultar pontos' : 'Mostrar pontos'}
                  aria-pressed={!showMarks}
                  onClick={toggleMarks}
                >
                  {showMarks ? <EyeOff size={18} /> : <Eye size={18} />}
                </button>
              </div>

              {!zone && showMarks && (
                <p className="hud-hint hud-top" key="overview">
                  <MousePointerClick size={14} />
                  Toque numa região do rosto para ampliar.
                </p>
              )}
            </div>

            {zone && !applied && (
              <div className="hud-bottom" key={`${zone.region}-${zone.side}`}>
                {nextOpen ? (
                  <div className="hud-card hud-next-picker">
                    <TreatmentPicker
                      title="Tratamento dos próximos pontos"
                      value={nextTreatment}
                      onPick={(key) => {
                        setNextTreatment(key)
                        setNextOpen(false)
                        reveal()
                      }}
                    />
                    <button className="icon-btn" onClick={() => setNextOpen(false)} aria-label="Fechar sem trocar">
                      <X size={16} />
                    </button>
                  </div>
                ) : (
                  selectedPoint &&
                  (selectedPoint.pending ? (
                    // Pendente: a pergunta é o cartão inteiro; número e remover ficam nas laterais.
                    <div className="hud-card hud-point pending" key={selectedPoint.uid}>
                      <span className="badge" style={{ '--c': colorOf(selectedPoint) }}>
                        {selectedIndex + 1}
                      </span>
                      <TreatmentPicker title="Qual tratamento neste ponto?" value={null} onPick={(key) => pickInPanel(selectedPoint.uid, key)} />
                      <button className="icon-btn hud-remove" onClick={() => removePoint(selectedPoint.uid)} aria-label="Remover o ponto selecionado">
                        <Trash2 size={16} />
                      </button>
                    </div>
                  ) : (
                    <div className="hud-card hud-point" key={selectedPoint.uid}>
                      <div className="hud-point-row">
                        <span className="badge" style={{ '--c': colorOf(selectedPoint) }}>
                          {selectedIndex + 1}
                        </span>
                        <span className="hud-point-name">
                          {pointLabel(selectedPoint.region, selectedPoint.point_key) || `Ponto ${selectedIndex + 1}`}
                          <small>{treatmentOf(selectedPoint.treatment).label}</small>
                        </span>
                        <span className="hud-point-dose">
                          <button className="icon-btn" onClick={() => stepAmount(selectedPoint.uid, -1)} disabled={selectedPoint.amount <= 0} aria-label="Diminuir o ponto selecionado">
                            <Minus size={16} />
                          </button>
                          <b className="hud-point-amount" aria-live="polite">
                            {formatAmount(selectedPoint.amount)} {treatmentOf(selectedPoint.treatment).unit}
                          </b>
                          <button className="icon-btn" onClick={() => stepAmount(selectedPoint.uid, 1)} aria-label="Aumentar o ponto selecionado">
                            <Plus size={16} />
                          </button>
                        </span>
                        <button className="icon-btn hud-remove" onClick={() => removePoint(selectedPoint.uid)} aria-label="Remover o ponto selecionado">
                          <Trash2 size={16} />
                        </button>
                      </div>
                      <TreatmentPicker
                        title="Tratamento deste ponto"
                        value={selectedPoint.treatment}
                        onPick={(key) => pickInPanel(selectedPoint.uid, key)}
                      />
                    </div>
                  ))
                )}
                {!nextOpen &&
                  (nextTreatment ? (
                    <button
                      type="button"
                      className="hud-next"
                      style={{ '--c': treatmentOf(nextTreatment).color }}
                      onClick={() => {
                        setNextOpen(true)
                        reveal()
                      }}
                      aria-haspopup="true"
                      title="Trocar o tratamento dos próximos pontos"
                    >
                      <i aria-hidden="true" />
                      <span>{nextLabel(nextTreatment)}</span>
                      <ChevronUp size={15} aria-hidden="true" />
                    </button>
                  ) : (
                    !selectedPoint && (
                      <p className="hud-hint" key="hint">
                        <MousePointerClick size={14} />
                        Toque no rosto para marcar um ponto.
                      </p>
                    )
                  ))}
              </div>
            )}
          </div>

          {zone && (
            <aside className="zone-panel" key={`${zone.region}-${zone.side}`}>
              <div className="card-title">
                {regionLabel(zone.region)}
                {SIDE_LABEL[zone.side] && ` · ${SIDE_LABEL[zone.side]}`}
                <span className="sub">{describeTotals(totalsOf(zonePoints))}</span>
              </div>
              {regionOf(zone.region)?.risk && (
                <p className="risk-note">
                  <AlertTriangle size={14} /> {regionOf(zone.region).risk}
                </p>
              )}
              <fieldset className="point-list" disabled={applied}>
                {zonePoints.map((p, index) => {
                  const t = treatmentOf(p.treatment)
                  const name = pointLabel(p.region, p.point_key)
                  return (
                    <Fragment key={p.uid}>
                      <div className={`prow ${selected === p.uid ? 'selected' : ''} ${p.pending ? 'pending' : ''}`} onClick={() => setSelected(p.uid)}>
                        {name && <span className="pname">{name}</span>}
                        <span className="badge" style={{ '--c': colorOf(p) }}>
                          {index + 1}
                        </span>
                        <select
                          className="input mini"
                          value={p.treatment ?? ''}
                          onChange={(e) => chooseTreatment(p.uid, e.target.value)}
                          aria-label={`Tratamento do ponto ${index + 1}`}
                        >
                          {p.pending && (
                            <option value="" disabled>
                              Escolher tratamento
                            </option>
                          )}
                          {TREATMENTS.map((opt) => (
                            <option key={opt.key} value={opt.key}>
                              {opt.label}
                            </option>
                          ))}
                        </select>
                        <div className="amount">
                          <span className="amount-name">Quantidade</span>
                          <button className="icon-btn" onClick={() => stepAmount(p.uid, -1)} disabled={p.pending || p.amount <= 0} aria-label="Diminuir">
                            <Minus size={14} />
                          </button>
                          <AmountField
                            value={p.amount}
                            onChange={(amount) => typeAmount(p.uid, amount)}
                            onStep={(direction) => stepAmount(p.uid, direction)}
                            disabled={p.pending}
                            aria-label={`Quantidade do ponto ${index + 1} em ${t.unit}`}
                          />
                          <span className="unit">{t.unit}</span>
                          <button className="icon-btn" onClick={() => stepAmount(p.uid, 1)} disabled={p.pending} aria-label="Aumentar">
                            <Plus size={14} />
                          </button>
                        </div>
                        <button className="icon-btn" onClick={() => removePoint(p.uid)} aria-label={`Remover ponto ${index + 1}`}>
                          <Trash2 size={14} />
                        </button>
                      </div>
                      {selected === p.uid && (
                        <div className="pdetail">
                          <label>
                            <span>Técnica</span>
                            <select className="input mini" value={p.technique ?? ''} onChange={(e) => patchPoint(p.uid, { technique: e.target.value })}>
                              <option value="">—</option>
                              {TECHNIQUES.map((o) => (
                                <option key={o.key} value={o.key}>
                                  {o.label}
                                </option>
                              ))}
                            </select>
                          </label>
                          <label>
                            <span>Profundidade / plano</span>
                            <select className="input mini" value={p.depth ?? ''} onChange={(e) => patchPoint(p.uid, { depth: e.target.value })}>
                              <option value="">—</option>
                              {DEPTHS.map((o) => (
                                <option key={o.key} value={o.key}>
                                  {o.label}
                                </option>
                              ))}
                            </select>
                          </label>
                          {!p.pending && (
                            <div className="lot">
                              <label>
                                <span>Lote (opcional)</span>
                                <select
                                  className="input mini"
                                  value={p.lot_id ?? ''}
                                  onChange={(e) => patchPoint(p.uid, { lot_id: e.target.value ? Number(e.target.value) : null })}
                                >
                                  <option value="">Sem lote</option>
                                  {lotOptions(p).map((l) => (
                                    <option key={l.id} value={l.id}>
                                      {l.stale ? `Lote #${l.id} (indisponível)` : lotLabel(l)}
                                    </option>
                                  ))}
                                </select>
                              </label>
                              {!applied && (
                                <button type="button" className="btn small" onClick={() => setLotFor({ uid: p.uid, treatment: p.treatment })}>
                                  <PackagePlus size={15} /> Novo lote
                                </button>
                              )}
                            </div>
                          )}
                          {/* O select fechado corta o texto em tela estreita: o lote escolhido aparece inteiro aqui. */}
                          {pickedLot(p) && <p className="lot-picked">{lotLabel(pickedLot(p))}</p>}
                        </div>
                      )}
                    </Fragment>
                  )
                })}
                {!zonePoints.length && (
                  <p className="note">Nenhum ponto nesta região. Toque no rosto para marcar um ponto.</p>
                )}
              </fieldset>
            </aside>
          )}
        </div>
      </section>


      {notesOpen && (
        <Modal title="Observações" onClose={() => setNotesOpen(false)}>
          <textarea
            className="input"
            autoFocus
            disabled={applied}
            placeholder="Ex.: assimetria leve em malar direito. Paciente relata bruxismo."
            value={notes}
            onChange={(e) => {
              setNotes(e.target.value)
              setDirty(true)
            }}
          />
          <div className="modal-actions">
            <button className="btn primary" onClick={() => setNotesOpen(false)}>
              Fechar
            </button>
          </div>
        </Modal>
      )}
      {confirm && <ConfirmModal {...confirm} onClose={() => setConfirm(null)} />}
      {lotFor && (
        <NewLotModal
          treatment={lotFor.treatment}
          onClose={() => setLotFor(null)}
          onSaved={(lot) => {
            // O lote novo já é estoque de verdade; escolhê-lo no ponto é alteração do plano, como qualquer outra.
            setLots((ls) => [...ls, lot])
            patchPoint(lotFor.uid, { lot_id: lot.id })
            setLotFor(null)
          }}
        />
      )}
      {toastNode}
    </div>
  )
}
