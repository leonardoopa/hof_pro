// Erros de validação da API (Pydantic) com o nome do campo que está na tela e a regra em português.

const FIELDS = {
  full_name: 'Nome completo',
  signer_name: 'Nome de quem assina',
  lead_name: 'Nome',
  name: 'Nome',
  email: 'E-mail',
  password: 'Senha',
  phone: 'Telefone',
  lead_phone: 'Telefone',
  cpf: 'CPF',
  birth_date: 'Nascimento',
  professional_title: 'Título',
  license_number: 'Registro no CRO',
  title: 'Título',
  notes: 'Observações',
  detail: 'Descrição',
  description: 'Descrição',
  conduct: 'Conduta',
  reason: 'Motivo',
  signature: 'Assinatura',
  starts_at: 'Início',
  ends_at: 'Fim',
  kind: 'Procedimento',
  status: 'Situação',
  brand: 'Marca',
  number: 'Número do lote',
  expires_on: 'Validade',
  quantity: 'Quantidade',
  amount: 'Quantidade',
  balance: 'Saldo',
  unit: 'Unidade',
  anvisa_registration: 'Registro na Anvisa',
  anvisa_protocol: 'Protocolo da Anvisa',
  return_interval_days: 'Intervalo de retorno',
  hyaluronidase_amount: 'Hialuronidase',
  price_cents: 'Preço',
  unit_price_cents: 'Preço',
  amount_cents: 'Valor',
  discount_cents: 'Desconto',
  paid_on: 'Data do pagamento',
  valid_until: 'Validade',
  items: 'Itens',
  points: 'Pontos',
}

const INVALID_DATE = () => 'data inválida'
const INVALID_TIME = () => 'data ou horário inválido'
const INVALID_NUMBER = () => 'número inválido'
const RULES = {
  missing: () => 'preencha este campo',
  string_too_short: ({ min_length: n }) => (n > 1 ? `use pelo menos ${n} caracteres` : 'preencha este campo'),
  string_too_long: ({ max_length: n }) => `use no máximo ${n} caracteres`,
  too_short: ({ min_length: n }) => `inclua pelo menos ${n}`,
  too_long: ({ max_length: n }) => `inclua no máximo ${n}`,
  greater_than: ({ gt }) => `precisa ser maior que ${gt}`,
  greater_than_equal: ({ ge }) => `não pode ser menor que ${ge}`,
  less_than: ({ lt }) => `precisa ser menor que ${lt}`,
  less_than_equal: ({ le }) => `não pode passar de ${le}`,
  decimal_max_places: ({ decimal_places: n }) => `use no máximo ${n} casas depois da vírgula`,
  literal_error: () => 'opção inválida',
  extra_forbidden: () => 'não pode ser alterado aqui',
  date_type: INVALID_DATE,
  date_parsing: INVALID_DATE,
  date_from_datetime_parsing: INVALID_DATE,
  date_from_datetime_inexact: INVALID_DATE,
  datetime_type: INVALID_TIME,
  datetime_parsing: INVALID_TIME,
  datetime_from_date_parsing: INVALID_TIME,
  int_type: INVALID_NUMBER,
  int_parsing: INVALID_NUMBER,
  int_from_float: INVALID_NUMBER,
  float_parsing: INVALID_NUMBER,
  decimal_type: INVALID_NUMBER,
  decimal_parsing: INVALID_NUMBER,
}

const OWN = /^Value error, / // mensagem nossa, levantada num validador do servidor
const sentence = (text) => `${text[0].toUpperCase()}${text.slice(1)}.`

export function explain({ loc = [], type = '', msg = '', ctx = {} }) {
  if (OWN.test(msg)) return msg.replace(OWN, '')
  const field = FIELDS[loc.findLast((part) => typeof part === 'string')]
  const index = loc.findLast((part) => typeof part === 'number')
  const rule = RULES[type]?.(ctx) ?? (msg.includes('email address') ? 'endereço inválido' : null)
  if (!field) return rule ? sentence(rule) : 'Um dos valores enviados é inválido.'
  return `${field}${index == null ? '' : ` (item ${index + 1})`}: ${rule ?? 'valor inválido'}.`
}
