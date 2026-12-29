/** The date comes from the same trainer-local day as the prescription. */
export function dailyHero(day: string, files: readonly string[]): string | null {
  if (!files.length || !/^\d{4}-\d{2}-\d{2}$/.test(day)) return null
  const epoch = Date.parse(day + 'T00:00:00Z')
  if (!Number.isFinite(epoch) || new Date(epoch).toISOString().slice(0, 10) !== day) return null
  const n = epoch / 86400000
  const file = files[((n % files.length) + files.length) % files.length]
  return /^[a-f0-9]{64}\.webp$/.test(file) ? '/daily/' + file : null
}
