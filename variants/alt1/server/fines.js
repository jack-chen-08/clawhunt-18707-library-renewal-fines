// 参考解变体 1（等价正确实现）：天数与到期日用 SQLite date/julianday 在 SQL 里算，代码更短。
import { isIsoDate, todayShanghai } from './lib/dates.js'

export const FINE_PER_DAY_CENTS = 50
export const FINE_CAP_CENTS = 2000

const LOAN_COLUMNS = 'id, copy_id, member_id, borrowed_at, due_at, returned_at, renew_count'

export function calcFine(overdueDays) {
  const days = Math.max(0, Math.trunc(Number(overdueDays) || 0))
  return days >= 40 ? FINE_CAP_CENTS : days * FINE_PER_DAY_CENTS
}

function dayDiff(db, from, to) {
  return db.prepare('SELECT CAST(julianday(?) - julianday(?) AS INTEGER) AS days').get(to, from).days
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
  const days = Math.max(0, dayDiff(db, loan.due_at, returnedOn))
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
  const returnedOn = returnedOnRaw === undefined || returnedOnRaw === null ? todayShanghai() : returnedOnRaw
  if (!isIsoDate(returnedOn)) {
    return { status: 422, body: { code: 'DATE_INVALID', message: 'returned_on 需为 YYYY-MM-DD', field: 'returned_on' } }
  }
  const rows = db
    .prepare(
      'SELECT id AS loan_id, CAST(julianday(?) - julianday(due_at) AS INTEGER) AS days FROM loans WHERE returned_at IS NULL AND due_at < ? ORDER BY id'
    )
    .all(returnedOn, returnedOn)
  const items = rows.map((row) => ({ loan_id: row.loan_id, days: row.days, amount_cents: calcFine(row.days) }))
  return {
    status: 200,
    body: { returned_on: returnedOn, items, total_cents: items.reduce((s, i) => s + i.amount_cents, 0) },
  }
}
