import { Download, Share2 } from 'lucide-react'
import { useEffect, useMemo, useRef, useState } from 'react'
import { api } from '../api/client'
import { useAuth } from '../auth/AuthContext'
import Checklist from '../components/Checklist'
import ErrorList from '../components/ErrorList'
import ProfileModal from '../components/ProfileModal'
import { useMedia } from '../components/useMedia'
import { ddmmyyyy } from '../today/dates'
import { placePair } from './framing'
import { FORMATS, shareLayout } from './shareLayout'

const TONES = [
  { key: 'claro', label: 'Claro' },
  { key: 'violeta', label: 'Violeta' },
]
const LETTER = (size) => `300 ${size}px Jost, sans-serif` // "Antes" e "Depois", na letra do logotipo
const TEXT = (size) => `500 ${size}px Figtree, sans-serif`

const colorsOf = (canvas) => {
  const style = getComputedStyle(canvas)
  return Object.fromEntries(['paper', 'ink', 'soft', 'rule'].map((name) => [name, style.getPropertyValue(`--art-${name}`)]))
}

/** Desenha a arte. A foto só é girada, ampliada e recortada; o crédito faz parte da imagem e não tem como sair. */
function paint(canvas, { before, after, format, focus, credit, dates, colors }) {
  const ctx = canvas.getContext('2d')
  const measure = (text, size) => {
    ctx.font = TEXT(size)
    return ctx.measureText(text).width
  }
  const art = shareLayout(format, { focus, credit, measure })
  canvas.width = art.width
  canvas.height = art.height
  ctx.imageSmoothingQuality = 'high'
  ctx.fillStyle = colors.paper
  ctx.fillRect(0, 0, art.width, art.height)

  const { matrices } = placePair(before, after, art.photos[0], focus)
  ;[before, after].forEach((photo, i) => {
    const { x, y, w, h } = art.photos[i]
    ctx.save()
    ctx.beginPath()
    ctx.rect(x, y, w, h)
    ctx.clip()
    ctx.translate(x, y)
    ctx.transform(...matrices[i])
    ctx.drawImage(photo.img, 0, 0)
    ctx.restore()
  })

  const write = (text, { x, y, size, align = 'left' }, font, color) => {
    ctx.font = font(size)
    ctx.fillStyle = color
    ctx.textAlign = align
    ctx.fillText(text, x, y)
  }
  ;['Antes', 'Depois'].forEach((text, i) => {
    write(text, art.labels[i], LETTER, colors.ink)
    if (dates) write(dates[i], art.dates[i], TEXT, colors.soft)
  })
  if (art.rule) {
    ctx.fillStyle = colors.rule
    ctx.fillRect(art.rule.x, art.rule.y, art.rule.w, 2)
  }
  for (const line of art.credit.lines) write(line.text, { ...line, x: art.credit.x, size: art.credit.size }, TEXT, colors.ink)
}

/** As letras da arte vêm do próprio site; o canvas não espera por elas sozinho. */
function useArtFonts() {
  const [ready, setReady] = useState(false)
  useEffect(() => {
    let alive = true
    const done = () => alive && setReady(true)
    Promise.all([document.fonts.load(LETTER(72)), document.fonts.load(TEXT(28))]).then(done, done)
    return () => {
      alive = false
    }
  }, [])
  return ready
}

function canShareImages() {
  try {
    return navigator.canShare?.({ files: [new File([''], 'arte.jpg', { type: 'image/jpeg' })] }) ?? false
  } catch {
    return false
  }
}

/** Escolha entre poucas opções, cada uma com o próprio desenho. */
function Choice({ legend, name, options, value, onChange, children }) {
  return (
    <fieldset className="evo-choice">
      <legend>{legend}</legend>
      {options.map((option) => (
        <label key={option.key}>
          <input type="radio" name={name} checked={value === option.key} onChange={() => onChange(option.key)} />
          {children(option)}
        </label>
      ))}
    </fieldset>
  )
}

/**
 * Arte de antes e depois para publicar. Quem libera é o servidor, na hora de gerar: autorização de uso de imagem válida
 * e nome com CRO (Resolução CFO-196/2019). children: as escolhas que a arte divide com a comparação.
 */
export default function ShareArt({ patient, overview, before, after, metas, focus, onChanged, toast, children }) {
  const { user } = useAuth()
  const canvas = useRef(null)
  const fonts = useArtFonts()
  const touch = useMedia('(pointer: coarse)')
  const shareable = useMemo(canShareImages, [])
  const [format, setFormat] = useState(FORMATS[0].key)
  const [tone, setTone] = useState(TONES[0].key)
  const [withDates, setWithDates] = useState(true)
  const [profile, setProfile] = useState(false)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState(null)

  const credit = [user.full_name, user.professional_title, user.license_number].filter(Boolean).join(', ')
  const permission = overview?.image_use // sem a visão geral não se sabe: quem decide é o servidor
  const licensed = Boolean(user.license_number.trim())
  const art = { before, after, format, focus, dates: withDates ? metas.map((m) => ddmmyyyy(m.created_at)) : null }

  // Sem lista de dependências: tudo o que esta tela guarda aparece na arte.
  useEffect(() => {
    if (fonts) paint(canvas.current, { ...art, credit, colors: colorsOf(canvas.current) })
  })

  async function produce(deliver) {
    setBusy(true)
    setError(null)
    try {
      const [first, second] = metas
      const released = await api.photos.release(patient.id, { before_photo_id: first.id, after_photo_id: second.id })
      const final = document.createElement('canvas')
      paint(final, { ...art, credit: released.credit, colors: colorsOf(canvas.current) })
      const blob = await new Promise((resolve) => final.toBlob(resolve, 'image/jpeg', 0.92))
      await deliver(new File([blob], `antes-e-depois-${format.replace(':', 'x')}.jpg`, { type: 'image/jpeg' }))
    } catch (err) {
      setError(err)
      onChanged() // a autorização pode ter sido revogada com a tela aberta
    } finally {
      setBusy(false)
    }
  }

  function save(file) {
    const url = URL.createObjectURL(file)
    const link = Object.assign(document.createElement('a'), { href: url, download: file.name })
    link.click()
    setTimeout(() => URL.revokeObjectURL(url), 10_000)
    toast('Imagem baixada')
  }

  async function share(file) {
    try {
      await navigator.share({ files: [file] })
    } catch (err) {
      if (err.name !== 'AbortError') save(file) // o aparelho não deixou compartilhar: a imagem fica salva
    }
  }

  const blocked = permission === false || !licensed
  const rows = [
    licensed
      ? { text: `Assinada por ${credit}`, done: true }
      : { text: 'Falta seu registro no CRO', onAction: () => setProfile(true), action: 'Preencher' },
  ]
  if (permission) rows.unshift({ text: 'Autorização de uso de imagem assinada', done: true })
  if (permission === false) {
    rows.unshift({ text: 'Falta a autorização de uso de imagem', to: '../prontuario', action: 'Colher assinatura' })
  }

  return (
    <>
      <div className="evo-stage">
        <div className="evo-sheet">
          <canvas
            ref={canvas}
            className={`evo-art tone-${tone}`}
            style={{ '--aspect': format.replace(':', '/') }}
            role="img"
            aria-label={`Prévia da arte, formato ${format}, assinada por ${credit}`}
          />
          <div className="evo-actions">
            <button type="button" className="btn primary" disabled={blocked || busy} onClick={() => produce(save)}>
              <Download size={17} aria-hidden="true" /> Baixar imagem
            </button>
            {touch && shareable && (
              <button type="button" className="btn" disabled={blocked || busy} onClick={() => produce(share)}>
                <Share2 size={17} aria-hidden="true" /> Compartilhar
              </button>
            )}
          </div>
        </div>
      </div>

      <div className="evo-side">
        <ErrorList error={error} />
        <Checklist title="Antes de publicar" rows={rows} />
        <p className="field-hint">
          A Resolução CFO-196/2019 não permite publicar foto do procedimento em andamento, promessa de resultado nem caso de
          outro profissional.
        </p>
        <Choice legend="Formato" name="formato" options={FORMATS} value={format} onChange={setFormat}>
          {(f) => (
            <>
              <i className="evo-shape" style={{ aspectRatio: f.key.replace(':', '/') }} aria-hidden="true" />
              <span>
                {f.label} <small>{f.key}</small>
              </span>
            </>
          )}
        </Choice>
        {format === '9:16' && <p className="field-hint">O topo e a base ficam livres para os botões do Instagram.</p>}
        {children}
        <Choice legend="Fundo" name="fundo" options={TONES} value={tone} onChange={setTone}>
          {(t) => (
            <>
              <i className={`evo-swatch tone-${t.key}`} aria-hidden="true" />
              <span>{t.label}</span>
            </>
          )}
        </Choice>
        <label className="check">
          <input type="checkbox" checked={withDates} onChange={(e) => setWithDates(e.target.checked)} /> Mostrar a data de cada foto
        </label>
      </div>
      {profile && <ProfileModal onClose={() => setProfile(false)} onSaved={() => toast('Perfil salvo')} />}
    </>
  )
}
