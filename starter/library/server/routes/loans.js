import { Router } from 'express'
import { fail, parsePaging } from '../lib/errors.js'
import { addDays, isIsoDate } from '../lib/dates.js'

export const LOAN_DAYS = 30
export const LOAN_COLUMNS = 'id, copy_id, member_id, borrowed_at, due_at, returned_at, renew_count'

export function loansRouter(db) {
  const r = Router()

  r.get('/', (req, res) => {
    const p = parsePaging(req.query)
    if (!p) return fail(res, 422, 'PAGINATION_INVALID', 'page 与 page_size 需为正整数，page_size ≤ 100', 'page')
    const status = req.query.status
    if (status !== undefined && status !== 'active' && status !== 'returned') {
      return fail(res, 422, 'STATUS_INVALID', 'status 只能是 active 或 returned', 'status')
    }
    const where =
      status === 'active' ? 'WHERE returned_at IS NULL' : status === 'returned' ? 'WHERE returned_at IS NOT NULL' : ''
    const total = db.prepare(`SELECT COUNT(*) AS n FROM loans ${where}`).get().n
    const items = db
      .prepare(`SELECT ${LOAN_COLUMNS} FROM loans ${where} ORDER BY id LIMIT ? OFFSET ?`)
      .all(p.pageSize, p.offset)
    return res.json({ items, total, page: p.page, page_size: p.pageSize })
  })

  r.post('/', (req, res) => {
    const { copy_id: copyId, member_id: memberId, borrowed_on: borrowedOn } = req.body ?? {}
    if (!isIsoDate(borrowedOn)) return fail(res, 422, 'DATE_INVALID', 'borrowed_on 需为 YYYY-MM-DD', 'borrowed_on')
    const copy = db.prepare('SELECT id, status FROM copies WHERE id = ?').get(copyId)
    if (!copy) return fail(res, 404, 'COPY_NOT_FOUND', `册 ${copyId} 不存在`, 'copy_id')
    if (copy.status !== 'available') return fail(res, 409, 'COPY_NOT_AVAILABLE', `册 ${copyId} 当前不可借`, 'copy_id')
    const member = db.prepare('SELECT id FROM members WHERE id = ?').get(memberId)
    if (!member) return fail(res, 404, 'MEMBER_NOT_FOUND', `会员 ${memberId} 不存在`, 'member_id')

    const dueAt = addDays(borrowedOn, LOAN_DAYS)
    const info = db
      .prepare(
        'INSERT INTO loans (copy_id, member_id, borrowed_at, due_at, returned_at, renew_count) VALUES (?, ?, ?, ?, NULL, 0)'
      )
      .run(copy.id, member.id, borrowedOn, dueAt)
    db.prepare("UPDATE copies SET status = 'loaned' WHERE id = ?").run(copy.id)
    db.prepare(
      'INSERT INTO audit_log (action, entity, entity_id, detail, created_at) VALUES (?, ?, ?, ?, ?)'
    ).run('loan.create', 'loan', info.lastInsertRowid, JSON.stringify({ copy_id: copy.id, member_id: member.id }), borrowedOn)
    const loan = db.prepare(`SELECT ${LOAN_COLUMNS} FROM loans WHERE id = ?`).get(info.lastInsertRowid)
    return res.status(201).json({ loan })
  })

  return r
}
