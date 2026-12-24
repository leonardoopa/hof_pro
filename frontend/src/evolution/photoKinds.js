// Tipos de foto do rosto, na ordem das telas. As chaves são as do backend (PatientPhoto.Kind).
export const PHOTO_KINDS = [
  { value: 'frontal', label: 'Frontal' },
  { value: 'perfil_direito', label: 'Perfil direito' },
  { value: 'perfil_esquerdo', label: 'Perfil esquerdo' },
  { value: 'outra', label: 'Outra' },
]
export const kindLabel = (kind) => PHOTO_KINDS.find((k) => k.value === kind)?.label ?? kind
