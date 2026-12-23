// 参考解变体 2（等价正确实现）：到期日顺延用 Date.UTC 自算（跨闰年安全），与 lib/dates 无关。
import { shiftDays } from './fines.js'

export const RENEW_LIMIT = 2
export const RENEW_DAYS = 14

const LOAN_COLUMNS = 'id, copy_id, member_id, borrowed_at, due_at, returned_at, renew_count'

function isIso(value) {
  if (typeof value !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(value)) return false
  const [y, m, d] = value.split('-').map(Number)
  const dt = new Date(Date.UTC(y, m - 1, d))
  return dt.getUTCFullYear() === y && dt.getUTCMonth() === m - 1 && dt.getUTCDate() === d
}

function todayIso() {
  const n = new Date()
  const y = String(n.getUTCFullYear()).padStart(4, '0')
  const m = String(n.getUTCMonth() + 1).padStart(2, '0')
  const d = String(n.getUTCDate()).padStart(2, '0')
  return `${y}-${m}-${d}`
}

export function renewLoan(db, loanId, onDateRaw) {
  const onDate = onDateRaw === undefined || onDateRaw === null ? todayIso() : onDateRaw
  if (!isIso(onDate)) {
    return { status: 422, body: { code: 'DATE_INVALID', message: 'on_date 需为 YYYY-MM-DD', field: 'on_date' } }
  }
  const loan = db.prepare(`SELECT ${LOAN_COLUMNS} FROM loans WHERE id = ?`).get(loanId)
  if (!loan) {
    return { status: 404, body: { code: 'LOAN_NOT_FOUND', message: `借阅 ${loanId} 不存在`, field: 'id' } }
  }
  if (loan.returned_at !== null) {
    return { status: 409, body: { code: 'LOAN_ALREADY_RETURNED', message: '该借阅已归还', field: 'returned_at' } }
  }
  if (loan.renew_count >= RENEW_LIMIT) {
    return { status: 409, body: { code: 'RENEW_LIMIT_REACHED', message: '续借次数已满（最多 2 次）', field: 'renew_count' } }
  }
  const waiting =
    db
      .prepare("SELECT COUNT(*) AS n FROM reservations WHERE copy_id = ? AND status = 'waiting' AND expires_at >= ?")
      .get(loan.copy_id, onDate).n > 0
  if (waiting) {
    return { status: 409, body: { code: 'RESERVATION_BLOCKED', message: '该册有未取预约，不可续借', field: 'reservations' } }
  }
  const nextDue = shiftDays(loan.due_at, RENEW_DAYS)
  db.transaction(() => {
    db.prepare('UPDATE loans SET due_at = ?, renew_count = renew_count + 1 WHERE id = ?').run(nextDue, loan.id)
    db.prepare('INSERT INTO audit_log (action, entity, entity_id, detail, created_at) VALUES (?, ?, ?, ?, ?)').run(
      'loan.renew',
      'loan',
      loan.id,
      JSON.stringify({ due_at: nextDue, renew_count: loan.renew_count + 1 }),
      onDate
    )
  })()
  const updated = db.prepare(`SELECT ${LOAN_COLUMNS} FROM loans WHERE id = ?`).get(loan.id)
  return { status: 200, body: { loan: updated, renewed: true } }
}
