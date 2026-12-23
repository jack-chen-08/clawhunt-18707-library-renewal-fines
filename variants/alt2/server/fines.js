// 参考解变体 2（等价正确实现）：金额用 BigInt 十进制运算，日期差用 Date.UTC 自算，不依赖 lib/dates 的 days 工具。
const MS_PER_DAY = 86400000

function parseUtc(iso) {
  const [y, m, d] = iso.split('-').map(Number)
  return Date.UTC(y, m - 1, d)
}

function toIso(ms) {
  const dt = new Date(ms)
  const y = String(dt.getUTCFullYear()).padStart(4, '0')
  const m = String(dt.getUTCMonth() + 1).padStart(2, '0')
  const d = String(dt.getUTCDate()).padStart(2, '0')
  return `${y}-${m}-${d}`
}

export const FINE_PER_DAY_CENTS = 50
export const FINE_CAP_CENTS = 2000

const LOAN_COLUMNS = 'id, copy_id, member_id, borrowed_at, due_at, returned_at, renew_count'

function isIso(value) {
  if (typeof value !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(value)) return false
  const [y, m, d] = value.split('-').map(Number)
  const dt = new Date(Date.UTC(y, m - 1, d))
  return dt.getUTCFullYear() === y && dt.getUTCMonth() === m - 1 && dt.getUTCDate() === d
}

export function shiftDays(iso, days) {
  return toIso(parseUtc(iso) + days * MS_PER_DAY)
}

export function daysBetween(from, to) {
  return Math.floor((parseUtc(to) - parseUtc(from)) / MS_PER_DAY)
}

export function calcFine(overdueDays) {
  const days = BigInt(Math.max(0, Math.trunc(Number(overdueDays) || 0)))
  const cents = days * BigInt(FINE_PER_DAY_CENTS)
  const cap = BigInt(FINE_CAP_CENTS)
  return Number(cents > cap ? cap : cents)
}

function todayIso() {
  return toIso(Date.UTC(new Date().getUTCFullYear(), new Date().getUTCMonth(), new Date().getUTCDate()))
}

export function returnLoan(db, loanId, returnedOnRaw) {
  const returnedOn = returnedOnRaw === undefined || returnedOnRaw === null ? todayIso() : returnedOnRaw
  if (!isIso(returnedOn)) {
    return { status: 422, body: { code: 'DATE_INVALID', message: 'returned_on 需为 YYYY-MM-DD', field: 'returned_on' } }
  }
  const loan = db.prepare(`SELECT ${LOAN_COLUMNS} FROM loans WHERE id = ?`).get(loanId)
  if (!loan) {
    return { status: 404, body: { code: 'LOAN_NOT_FOUND', message: `借阅 ${loanId} 不存在`, field: 'id' } }
  }
  if (loan.returned_at !== null) {
    return { status: 409, body: { code: 'LOAN_ALREADY_RETURNED', message: '该借阅已归还', field: 'returned_at' } }
  }
  const days = Math.max(0, daysBetween(loan.due_at, returnedOn))
  const amount = calcFine(days)
  let fineId = null
  db.transaction(() => {
    db.prepare('UPDATE loans SET returned_at = ? WHERE id = ?').run(returnedOn, loan.id)
    db.prepare("UPDATE copies SET status = 'available' WHERE id = ?").run(loan.copy_id)
    if (days > 0) {
      fineId = Number(
        db
          .prepare('INSERT INTO fines (loan_id, days, amount_cents, created_at) VALUES (?, ?, ?, ?)')
          .run(loan.id, days, amount, returnedOn).lastInsertRowid
      )
    }
    db.prepare('INSERT INTO audit_log (action, entity, entity_id, detail, created_at) VALUES (?, ?, ?, ?, ?)').run(
      'loan.return',
      'loan',
      loan.id,
      JSON.stringify({ days, amount_cents: amount }),
      returnedOn
    )
  })()
  const updated = db.prepare(`SELECT ${LOAN_COLUMNS} FROM loans WHERE id = ?`).get(loan.id)
  return { status: 200, body: { loan: updated, fine: { days, amount_cents: amount }, fine_id: fineId } }
}

export function batchFines(db, returnedOnRaw) {
  const returnedOn = returnedOnRaw === undefined || returnedOnRaw === null ? todayIso() : returnedOnRaw
  if (!isIso(returnedOn)) {
    return { status: 422, body: { code: 'DATE_INVALID', message: 'returned_on 需为 YYYY-MM-DD', field: 'returned_on' } }
  }
  const rows = db
    .prepare('SELECT id, due_at FROM loans WHERE returned_at IS NULL ORDER BY id')
    .all()
    .filter((r) => r.due_at < returnedOn)
    .map((r) => {
      const days = daysBetween(r.due_at, returnedOn)
      return { loan_id: r.id, days, amount_cents: calcFine(days) }
    })
  return { status: 200, body: { returned_on: returnedOn, items: rows, total_cents: rows.reduce((s, i) => s + i.amount_cents, 0) } }
}
