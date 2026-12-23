import { Router } from 'express'
import { fail } from '../lib/errors.js'
import { LOAN_COLUMNS } from './loans.js'

export function membersRouter(db) {
  const r = Router()

  r.get('/:id/loans', (req, res) => {
    const member = db.prepare('SELECT id, name, card_no FROM members WHERE id = ?').get(req.params.id)
    if (!member) return fail(res, 404, 'MEMBER_NOT_FOUND', `会员 ${req.params.id} 不存在`, 'id')
    const items = db.prepare(`SELECT ${LOAN_COLUMNS} FROM loans WHERE member_id = ? ORDER BY id`).all(member.id)
    return res.json({ member, items })
  })

  return r
}

export function reservationsRouter(db) {
  const r = Router()
  r.get('/', (req, res) => {
    const { copy_id: copyId } = req.query
    const rows =
      copyId === undefined
        ? db.prepare('SELECT id, copy_id, member_id, created_at, expires_at, status FROM reservations ORDER BY id').all()
        : db
            .prepare(
              'SELECT id, copy_id, member_id, created_at, expires_at, status FROM reservations WHERE copy_id = ? ORDER BY id'
            )
            .all(copyId)
    return res.json({ items: rows })
  })
  return r
}

export function ledgerRouter(db) {
  const r = Router()

  r.get('/audit', (req, res) => {
    const { entity_id: entityId } = req.query
    const rows =
      entityId === undefined
        ? db.prepare('SELECT id, action, entity, entity_id, detail, created_at FROM audit_log ORDER BY id').all()
        : db
            .prepare(
              'SELECT id, action, entity, entity_id, detail, created_at FROM audit_log WHERE entity_id = ? ORDER BY id'
            )
            .all(entityId)
    return res.json({ items: rows })
  })

  r.get('/fines', (req, res) => {
    const items = db
      .prepare('SELECT id, loan_id, days, amount_cents, created_at FROM fines ORDER BY id')
      .all()
    const totalCents = items.reduce((sum, f) => sum + f.amount_cents, 0)
    return res.json({ items, total_cents: totalCents })
  })

  return r
}
