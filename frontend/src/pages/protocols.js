// Protocolo de oclusão em andamento de cada paciente. Fica nesta aba do navegador, e não na tela: fechar a janela, trocar de
// etapa ou a página recarregar (o celular faz isso na volta de uma ligação) não para o cronômetro nem perde os sinais.
const KEY = 'hofpro.protocolos'
let running = null // { [id do paciente]: protocolo }

function all() {
  if (running) return running
  try {
    running = JSON.parse(sessionStorage.getItem(KEY)) ?? {}
  } catch {
    running = {}
  }
  for (const protocol of Object.values(running)) protocol.startedAt = new Date(protocol.startedAt)
  return running
}

function keep() {
  try {
    if (Object.keys(running).length) sessionStorage.setItem(KEY, JSON.stringify(running))
    else sessionStorage.removeItem(KEY)
  } catch {
    /* sem armazenamento, vale só enquanto a página não recarrega */
  }
}

export const protocolOf = (patientId) => all()[patientId] ?? null

/** Guarda o protocolo do paciente; sem protocolo, apaga o que havia. */
export function keepProtocol(patientId, protocol) {
  all()
  if (protocol) running[patientId] = protocol
  else delete running[patientId]
  keep()
}

/** Quem sai da conta não deixa nada de paciente no aparelho. */
export function dropProtocols() {
  running = {}
  keep()
}
