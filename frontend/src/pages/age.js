/** Idade em anos completos pelo dia do calendário. "AAAA-MM-DD" lido por new Date() é meia-noite em UTC, véspera no Brasil. */
export function ageFrom(isoDate, today = new Date()) {
  if (!isoDate) return null
  const [year, month, day] = isoDate.split('-').map(Number)
  const before = today.getMonth() + 1 < month || (today.getMonth() + 1 === month && today.getDate() < day)
  return today.getFullYear() - year - (before ? 1 : 0)
}
