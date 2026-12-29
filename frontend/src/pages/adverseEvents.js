// Nomes do que se registra numa intercorrência, na ordem das telas. As chaves são as do backend (schemas_safety).
export const KINDS = [
  { key: 'oclusao_vascular', label: 'Suspeita de oclusão vascular' },
  { key: 'nodulo', label: 'Nódulo / granuloma' },
  { key: 'edema', label: 'Edema persistente' },
  { key: 'hematoma', label: 'Hematoma' },
  { key: 'ptose', label: 'Ptose' },
  { key: 'infeccao', label: 'Infecção' },
  { key: 'alergia', label: 'Reação alérgica' },
  { key: 'assimetria', label: 'Assimetria' },
  { key: 'outro', label: 'Outro' },
]
export const SEVERITIES = [
  { key: 'leve', label: 'Leve' },
  { key: 'moderada', label: 'Moderada' },
  { key: 'grave', label: 'Grave' },
]
export const OUTCOMES = [
  { key: 'acompanhamento', label: 'Em acompanhamento' },
  { key: 'resolvido', label: 'Resolvido' },
  { key: 'sequela', label: 'Resolvido com sequela' },
]
// Sinais de oclusão vascular citados nos guias da tela.
export const SIGNS = [
  { key: 'palidez', label: 'Palidez / branqueamento' },
  { key: 'livedo', label: 'Livedo reticular (pele rendilhada)' },
  { key: 'dor_desproporcional', label: 'Dor desproporcional' },
  { key: 'enchimento_capilar_lento', label: 'Enchimento capilar lento' },
  { key: 'cianose', label: 'Cianose (arroxeado)' },
  { key: 'bolhas', label: 'Bolhas / pústulas' },
  { key: 'alteracao_visual', label: 'Alteração visual', urgent: true },
  { key: 'dor_ocular', label: 'Dor ocular', urgent: true },
  { key: 'alteracao_neurologica', label: 'Alteração neurológica', urgent: true },
]

export const labelIn = (list, key) => list.find((item) => item.key === key)?.label ?? key
