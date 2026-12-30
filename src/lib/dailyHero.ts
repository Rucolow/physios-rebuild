// Shuffle once per round using the same seed on every device and on the server.
function shuffle(files: readonly string[], round: number) {
  const order = [...files]
  let seed = Math.imul(round + 1, 0x9e3779b1) ^ Number.parseInt(files[0].slice(0, 8), 16)
  for (let i = order.length - 1; i > 0; i--) {
    seed = (seed + 0x6d2b79f5) | 0
    let x = Math.imul(seed ^ (seed >>> 15), 1 | seed)
    x ^= x + Math.imul(x ^ (x >>> 7), 61 | x)
    const random = ((x ^ (x >>> 14)) >>> 0) / 4294967296
    const j = Math.floor(random * (i + 1))
    const tmp = order[i]
    order[i] = order[j]
    order[j] = tmp
  }
  return order
}

/** The calendar day comes from the same trainer-local date as the menu. */
export function dailyHero(day: string, files: readonly string[]): string | null {
  const count = files.length
  if (!count || !/^\d{4}-\d{2}-\d{2}$/.test(day)) return null
  const epoch = Date.parse(day + 'T00:00:00Z')
  if (!Number.isFinite(epoch) || new Date(epoch).toISOString().slice(0, 10) !== day) return null
  const days = epoch / 86400000
  const round = Math.floor(days / count)
  const index = days - round * count
  // With two photos only alternation avoids consecutive repeats.
  const order = shuffle(files, count <= 2 ? 0 : round)
  // Swapping only the first two keeps the previous round's last item predictable.
  if (count > 2 && index < 2 && order[0] === shuffle(files, round - 1)[count - 1]) {
    return photoPath(order[1 - index])
  }
  return photoPath(order[index])
}

function photoPath(file: string) {
  return /^[a-f0-9]{64}\.webp$/.test(file) ? '/daily/' + file : null
}
