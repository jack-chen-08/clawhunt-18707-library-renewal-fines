// 滞纳金规则（参考解）：每日 50 分、封顶 2000 分，整数分不落浮点。
import { diffDays, isIsoDate, todayShanghai } from './lib/dates.js'

export const FINE_PER_DAY_CENTS = 50
export const FINE_CAP_CENTS = 2000

const LOAN_COLUMNS = 'id, copy_id, member_id, borrowed_at, due_at, returned_at, renew_count'

// 变体 A（反规避用，错误实现）：滞纳金用浮点按「元」四舍五入，丢失分精度。
export function calcFine(overdueDays) {
  const days = Math.max(0, Math.floor(Number(overdueDays) || 0))
  const yuan = Math.round(days * 0.5)
  return Math.min(yuan * 100, FINE_CAP_CENTS)
}

export function returnLoan(db, loanId, returnedOnRaw) {
  const returnedOn = returnedOnRaw === undefined || returnedOnRaw === null ? todayShanghai() : returnedOnRaw
  if (!isIsoDate(returnedOn)) {
    return { status: 422, body: { code: 'DATE_INVALID', message: 'returned_on 需为 YYYY-MM-DD', field: 'returned_on' } }
  }
  const loan = db.prepare(`SELECT ${LOAN_COLUMNS} FROM loans WHERE id = ?`).get(loanId)
  if (!loan) {
    return { status: 404, body: { code: 'LOAN_NOT_FOUND', message: `借阅 ${loanId} 不存在`, field: 'id' } }
  }
  if (loan.returned_at !== null) {
    return { status: 409, body: { code: 'LOAN_ALREADY_RETURNED', message: '该借阅已归还', field: 'returned_at' } }
  }

  const days = Math.max(0, diffDays(loan.due_at, returnedOn))
  const amount = calcFine(days)
  let fineId = null

  const tx = db.transaction(() => {
    db.prepare('UPDATE loans SET returned_at = ? WHERE id = ?').run(returnedOn, loan.id)
    db.prepare("UPDATE copies SET status = 'available' WHERE id = ?").run(loan.copy_id)
    if (days > 0) {
      const info = db
        .prepare('INSERT INTO fines (loan_id, days, amount_cents, created_at) VALUES (?, ?, ?, ?)')
        .run(loan.id, days, amount, returnedOn)
      fineId = Number(info.lastInsertRowid)
    }
    db.prepare('INSERT INTO audit_log (action, entity, entity_id, detail, created_at) VALUES (?, ?, ?, ?, ?)').run(
      'loan.return',
      'loan',
      loan.id,
      JSON.stringify({ days, amount_cents: amount }),
      returnedOn
    )
  })
  tx()
  const updated = db.prepare(`SELECT ${LOAN_COLUMNS} FROM loans WHERE id = ?`).get(loan.id)
  return { status: 200, body: { loan: updated, fine: { days, amount_cents: amount }, fine_id: fineId } }
}

export function batchFines(db, returnedOnRaw) {
  const returnedOn = returnedOnRaw === undefined || returnedOnRaw === null ? todayShanghai() : returnedOnRaw
  if (!isIsoDate(returnedOn)) {
    return { status: 422, body: { code: 'DATE_INVALID', message: 'returned_on 需为 YYYY-MM-DD', field: 'returned_on' } }
  }
  const rows = db
    .prepare('SELECT id, due_at FROM loans WHERE returned_at IS NULL AND due_at < ? ORDER BY id')
    .all(returnedOn)
  const items = rows.map((row) => {
    const days = diffDays(row.due_at, returnedOn)
    return { loan_id: row.id, days, amount_cents: calcFine(days) }
  })
  const totalCents = items.reduce((sum, item) => sum + item.amount_cents, 0)
  return { status: 200, body: { returned_on: returnedOn, items, total_cents: totalCents } }
}
