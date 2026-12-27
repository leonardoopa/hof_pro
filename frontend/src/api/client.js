import { withFonts } from './printable'
import { explain } from './validation'

const TOKEN_KEY = 'hofpro.token'

let token = null
try {
  token = localStorage.getItem(TOKEN_KEY)
} catch {
  /* storage indisponível: sessão só em memória */
}

let onUnauthorized = () => {}

export function setToken(value) {
  token = value
  try {
    if (value) localStorage.setItem(TOKEN_KEY, value)
    else localStorage.removeItem(TOKEN_KEY)
  } catch {
    /* ignore */
  }
}

export const getToken = () => token
export const setUnauthorizedHandler = (fn) => (onUnauthorized = fn)

export class ApiError extends Error {
  constructor(status, messages) {
    super(messages[0] ?? 'Erro inesperado.')
    this.status = status
    this.messages = messages
  }
}

function readDetail(detail) {
  if (typeof detail === 'string') return [detail]
  if (Array.isArray(detail)) {
    return detail.map((d) => (typeof d === 'string' ? d : explain(d)))
  }
  return []
}

async function request(path, { method = 'GET', json, form, auth = true } = {}) {
  const headers = {}
  if (auth && token) headers.Authorization = `Bearer ${token}`
  let body
  if (json !== undefined) {
    headers['Content-Type'] = 'application/json'
    body = JSON.stringify(json)
  } else if (form) {
    body = form
  }

  let res
  try {
    res = await fetch(`/api${path}`, { method, headers, body })
  } catch {
    throw new ApiError(0, ['Sem conexão com o servidor.'])
  }

  if (res.status === 401 && auth) onUnauthorized()
  if (!res.ok) {
    let detail = []
    try {
      detail = readDetail((await res.json()).detail)
    } catch {
      /* corpo vazio */
    }
    throw new ApiError(res.status, detail.length ? detail : [`Erro ${res.status}.`])
  }
  if (res.status === 204) return null
  return res
}

const data = async (path, opts) => (await request(path, opts)).json()

export const api = {
  login: (body) => data('/auth/login', { method: 'POST', json: body, auth: false }),
  register: (body) => data('/auth/register', { method: 'POST', json: body, auth: false }),
  checkInvite: (token) => request(`/auth/invites/${encodeURIComponent(token)}`, { auth: false }),
  me: () => data('/auth/me'),
  updateMe: (body) => data('/auth/me', { method: 'PATCH', json: body }),

  patients: {
    list: (q = '', archived = false) => data(`/patients?q=${encodeURIComponent(q)}&archived=${archived}`),
    get: (id) => data(`/patients/${id}`),
    overview: (id) => data(`/patients/${id}/overview`),
    record: (id) => data(`/patients/${id}/record`),
    create: (body) => data('/patients', { method: 'POST', json: body }),
    update: (id, body) => data(`/patients/${id}`, { method: 'PATCH', json: body }),
    archive: (id) => data(`/patients/${id}/archive`, { method: 'POST' }),
    unarchive: (id) => data(`/patients/${id}/unarchive`, { method: 'POST' }),
    anonymize: (id) => data(`/patients/${id}/anonymize`, { method: 'POST' }),
    reveal: (id) => data(`/patients/${id}/reveal`, { method: 'POST' }),
  },

  photos: {
    list: (patientId) => data(`/patients/${patientId}/photos`),
    upload: (patientId, file, kind = 'frontal') => {
      const form = new FormData()
      form.append('file', file)
      form.append('kind', kind)
      return data(`/patients/${patientId}/photos`, { method: 'POST', form })
    },
    // <img> não envia o header Authorization, então baixamos como blob.
    async objectUrl(photoId) {
      const res = await request(`/photos/${photoId}/file`)
      return URL.createObjectURL(await res.blob())
    },
    // Libera a arte de antes e depois: confere a autorização de imagem e devolve o crédito que vai escrito nela.
    release: (patientId, body) => data(`/patients/${patientId}/image-exports`, { method: 'POST', json: body }),
  },

  guidance: {
    list: (treatment = '') => data(`/guidance${treatment ? `?treatment=${encodeURIComponent(treatment)}` : ''}`),
    forPatient: (patientId, planId) =>
      data(`/patients/${patientId}/guidance${planId ? `?plan_id=${planId}` : ''}`),
  },

  anamnesis: {
    questions: () => data('/anamnesis/questions'),
    get: (patientId) => data(`/patients/${patientId}/anamnesis`),
    save: (patientId, body) => data(`/patients/${patientId}/anamnesis`, { method: 'PUT', json: body }),
    versions: (patientId) => data(`/patients/${patientId}/anamnesis/versions`),
    sign: (patientId, body) => data(`/patients/${patientId}/anamnesis/signature`, { method: 'POST', json: body }),
    async signatureUrl(signatureId) {
      const res = await request(`/anamnesis-signatures/${signatureId}/image`)
      return URL.createObjectURL(await res.blob())
    },
  },

  plans: {
    list: (patientId) => data(`/patients/${patientId}/plans`),
    get: (id) => data(`/plans/${id}`),
    create: (patientId, body) => data(`/patients/${patientId}/plans`, { method: 'POST', json: body }),
    update: (id, body) => data(`/plans/${id}`, { method: 'PUT', json: body }),
    apply: (id) => data(`/plans/${id}/apply`, { method: 'POST' }),
    applyCheck: (id) => data(`/plans/${id}/apply-check`),
  },

  inventory: {
    products: () => data('/inventory/products'),
    createProduct: (body) => data('/inventory/products', { method: 'POST', json: body }),
    updateProduct: (id, body) => data(`/inventory/products/${id}`, { method: 'PATCH', json: body }),
    lots: ({ available = false } = {}) => data(`/inventory/lots?available=${available}`),
    createLot: (body) => data('/inventory/lots', { method: 'POST', json: body }),
    updateLot: (id, body) => data(`/inventory/lots/${id}`, { method: 'PATCH', json: body }),
    movements: (lotId) => data(`/inventory/lots/${lotId}/movements`),
    recall: (lotId) => data(`/inventory/lots/${lotId}/patients`),
    alerts: () => data('/inventory/alerts'),
    traceability: (patientId) => data(`/patients/${patientId}/traceability`),
  },

  reports: {
    usage: (from, to) => data(`/reports/usage?from=${from}&to=${to}`),
    returns: (days) => data(`/reports/returns?days=${days}`),
    monthly: (month) => data(`/reports/monthly?month=${month}`),
    overview: (month) => data(`/reports/overview?month=${month}`),
  },

  appointments: {
    list: (from, to) => data(`/appointments?from=${from}&to=${to}`),
    create: (body) => data('/appointments', { method: 'POST', json: body }),
    update: (id, body) => data(`/appointments/${id}`, { method: 'PATCH', json: body }),
    setStatus: (id, status) => data(`/appointments/${id}/status`, { method: 'POST', json: { status } }),
    convert: (id) => data(`/appointments/${id}/convert`, { method: 'POST' }),
  },

  timeline: { get: (patientId, limit = 100) => data(`/patients/${patientId}/timeline?limit=${limit}`) },
  returns: { list: (withinDays = 30) => data(`/returns?within_days=${withinDays}`) },
  compliance: { list: () => data('/compliance') },

  finance: {
    priceItems: () => data('/finance/price-items'),
    createPriceItem: (body) => data('/finance/price-items', { method: 'POST', json: body }),
    updatePriceItem: (id, body) => data(`/finance/price-items/${id}`, { method: 'PATCH', json: body }),
    budgets: ({ patientId, status, limit } = {}) => {
      const q = new URLSearchParams()
      if (patientId) q.set('patient_id', patientId)
      if (status) q.set('status', status)
      if (limit) q.set('limit', limit)
      return data(`/finance/budgets${q.size ? `?${q}` : ''}`)
    },
    budget: (id) => data(`/finance/budgets/${id}`),
    createBudget: (body) => data('/finance/budgets', { method: 'POST', json: body }),
    budgetFromPlan: (planId) => data(`/finance/budgets/from-plan/${planId}`, { method: 'POST' }),
    updateBudget: (id, body) => data(`/finance/budgets/${id}`, { method: 'PUT', json: body }),
    setBudgetStatus: (id, status) => data(`/finance/budgets/${id}/status`, { method: 'POST', json: { status } }),
    addPayment: (id, body) => data(`/finance/budgets/${id}/payments`, { method: 'POST', json: body }),
    reversePayment: (id, reason) => data(`/finance/payments/${id}/reverse`, { method: 'POST', json: { reason } }),
    summary: (month) => data(`/finance/summary?month=${month}`),
  },

  nav: { counts: () => data('/nav-counts') },
  today: () => data('/today'),
  demo: { load: () => data('/demo', { method: 'POST' }) },

  safety: {
    list: (patientId) => data(`/patients/${patientId}/adverse-events`),
    create: (patientId, body) => data(`/patients/${patientId}/adverse-events`, { method: 'POST', json: body }),
    update: (id, body) => data(`/adverse-events/${id}`, { method: 'PATCH', json: body }),
    notivisa: async (id) => (await request(`/adverse-events/${id}/notivisa`)).text(),
  },

  consent: {
    terms: () => data('/consent/terms'),
    patientTerms: (patientId) => data(`/patients/${patientId}/consents/terms`),
    list: (patientId) => data(`/patients/${patientId}/consents`),
    sign: (patientId, body) => data(`/patients/${patientId}/consents`, { method: 'POST', json: body }),
    revoke: (id) => data(`/consents/${id}/revoke`, { method: 'POST' }),
  },

  // Páginas imprimíveis exigem token: baixa o HTML com Authorization e abre numa aba (blob), sem rota pública.
  async openPrintable(path) {
    const win = window.open('', '_blank') // abre antes do await para não ser bloqueado como popup
    try {
      const html = withFonts(await (await request(path)).text())
      const url = URL.createObjectURL(new Blob([html], { type: 'text/html' }))
      if (win) win.location.href = url
      else window.location.href = url
      setTimeout(() => URL.revokeObjectURL(url), 60_000)
    } catch (err) {
      win?.close()
      throw err
    }
  },
}
