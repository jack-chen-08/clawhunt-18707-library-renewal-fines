// 参考解变体 1（等价正确实现）：到期日顺延交给 SQLite 的 date(due_at, '+14 days')。
import { isIsoDate, todayShanghai } from './lib/dates.js'

export const RENEW_LIMIT = 2
export const RENEW_DAYS = 14

const LOAN_COLUMNS = 'id, copy_id, member_id, borrowed_at, due_at, returned_at, renew_count'

export function renewLoan(db, loanId, onDateRaw) {
  const onDate = onDateRaw === undefined || onDateRaw === null ? todayShanghai() : onDateRaw
  if (!isIsoDate(onDate)) {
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
  const blocked = db
    .prepare("SELECT COUNT(*) AS n FROM reservations WHERE copy_id = ? AND status = 'waiting' AND expires_at >= ?")
    .get(loan.copy_id, onDate).n
  if (blocked > 0) {
    return { status: 409, body: { code: 'RESERVATION_BLOCKED', message: '该册有未取预约，不可续借', field: 'reservations' } }
  }
  db.transaction(() => {
    db.prepare("UPDATE loans SET due_at = date(due_at, '+14 days'), renew_count = renew_count + 1 WHERE id = ?").run(
      loan.id
    )
    db.prepare('INSERT INTO audit_log (action, entity, entity_id, detail, created_at) VALUES (?, ?, ?, ?, ?)').run(
      'loan.renew',
      'loan',
      loan.id,
      JSON.stringify({ due_at: db.prepare('SELECT due_at FROM loans WHERE id = ?').get(loan.id).due_at, renew_count: loan.renew_count + 1 }),
      onDate
    )
  })()
  const updated = db.prepare(`SELECT ${LOAN_COLUMNS} FROM loans WHERE id = ?`).get(loan.id)
  return { status: 200, body: { loan: updated, renewed: true } }
}
