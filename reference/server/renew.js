// 续借规则（参考解）：续借次数 ≤ 2；有未取预约则 409；成功到期日顺延 14 天并写审计。
import { addDays, isIsoDate, todayShanghai } from './lib/dates.js'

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
    return {
      status: 409,
      body: { code: 'RENEW_LIMIT_REACHED', message: '续借次数已满（最多 2 次）', field: 'renew_count' },
    }
  }
  const blocking = db
    .prepare("SELECT id FROM reservations WHERE copy_id = ? AND status = 'waiting' AND expires_at >= ? ORDER BY id LIMIT 1")
    .get(loan.copy_id, onDate)
  if (blocking) {
    return {
      status: 409,
      body: { code: 'RESERVATION_BLOCKED', message: '该册有未取预约，不可续借', field: 'reservations' },
    }
  }

  const nextDue = addDays(loan.due_at, RENEW_DAYS)
  const tx = db.transaction(() => {
    db.prepare('UPDATE loans SET due_at = ?, renew_count = renew_count + 1 WHERE id = ?').run(nextDue, loan.id)
    db.prepare('INSERT INTO audit_log (action, entity, entity_id, detail, created_at) VALUES (?, ?, ?, ?, ?)').run(
      'loan.renew',
      'loan',
      loan.id,
      JSON.stringify({ due_at: nextDue, renew_count: loan.renew_count + 1 }),
      onDate
    )
  })
  tx()
  const updated = db.prepare(`SELECT ${LOAN_COLUMNS} FROM loans WHERE id = ?`).get(loan.id)
  return { status: 200, body: { loan: updated, renewed: true } }
}
