const id = (v: unknown) => typeof v === 'string' && /^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i.test(v)
const score = (v: unknown) => typeof v === 'number' && Number.isInteger(v) && v >= 0 && v <= 6

export function fieldInput(raw: unknown, kind: 'done' | 'condition') {
  if (!raw || typeof raw !== 'object') return null
  const { date, menu, itemId, done, requestId, pain, fatigue, revision, comment, consult, sets } = raw as Record<
    string,
    unknown
  >
  if (typeof date !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(date) || !(menu === null || id(menu))) return null
  if (kind === 'done')
    return menu && id(itemId) && typeof done === 'boolean' ? { date, menu, body: { itemId, done } } : null
  if (!score(pain) || !score(fatigue) || !id(requestId) || typeof consult !== 'boolean') return null
  if (typeof comment !== 'string' || comment.length > 1000) return null
  if (revision !== null && (typeof revision !== 'string' || !Number.isFinite(Date.parse(revision)))) return null
  if (itemId !== null && (!menu || !id(itemId))) return null
  if (sets !== null && (!itemId || typeof sets !== 'number' || !Number.isInteger(sets) || sets < 0 || sets > 999))
    return null
  return {
    date,
    menu,
    body: { requestId, revision, pain, fatigue, comment: comment.trim() || null, consult, itemId, sets },
  }
}
