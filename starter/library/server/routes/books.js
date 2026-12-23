import { Router } from 'express'
import { fail, parsePaging } from '../lib/errors.js'

export function booksRouter(db) {
  const r = Router()

  r.get('/', (req, res) => {
    const p = parsePaging(req.query)
    if (!p) return fail(res, 422, 'PAGINATION_INVALID', 'page 与 page_size 需为正整数，page_size ≤ 100', 'page')
    const total = db.prepare('SELECT COUNT(*) AS n FROM books').get().n
    const items = db
      .prepare('SELECT id, title, author, category, isbn FROM books ORDER BY id LIMIT ? OFFSET ?')
      .all(p.pageSize, p.offset)
    return res.json({ items, total, page: p.page, page_size: p.pageSize })
  })

  r.get('/:id', (req, res) => {
    const book = db.prepare('SELECT id, title, author, category, isbn FROM books WHERE id = ?').get(req.params.id)
    if (!book) return fail(res, 404, 'BOOK_NOT_FOUND', `图书 ${req.params.id} 不存在`, 'id')
    return res.json({ book })
  })

  r.get('/:id/copies', (req, res) => {
    const book = db.prepare('SELECT id FROM books WHERE id = ?').get(req.params.id)
    if (!book) return fail(res, 404, 'BOOK_NOT_FOUND', `图书 ${req.params.id} 不存在`, 'id')
    const items = db
      .prepare('SELECT id, book_id, barcode, status FROM copies WHERE book_id = ? ORDER BY id')
      .all(book.id)
    return res.json({ items })
  })

  return r
}
