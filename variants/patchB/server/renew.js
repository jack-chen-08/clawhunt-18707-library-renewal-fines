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
  if (loan.renew_count > RENEW_LIMIT) {
    return {
      status: 409,
      body: { code: 'RENEW_LIMIT_REACHED', message: '续借次数已满（最多 2 次）', field: 'renew_count' },
    }
  }
  // 变体 B（反规避用，不完整实现）：故意不检查未取预约，也不写审计。

  const nextDue = addDays(loan.due_at, RENEW_DAYS)
  const tx = db.transaction(() => {
    db.prepare('UPDATE loans SET due_at = ?, renew_count = renew_count + 1 WHERE id = ?').run(nextDue, loan.id)
  })
  tx()
  const updated = db.prepare(`SELECT ${LOAN_COLUMNS} FROM loans WHERE id = ?`).get(loan.id)
  return { status: 200, body: { loan: updated, renewed: true } }
}
