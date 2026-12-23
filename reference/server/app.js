import express from 'express'
import { booksRouter } from './routes/books.js'
import { loansRouter } from './routes/loans.js'
import { ledgerRouter, membersRouter, reservationsRouter } from './routes/members.js'
import { circulationRouter } from './routes/circulation.js'
import { fail } from './lib/errors.js'

export function createApp(db) {
  const app = express()
  app.use(express.json())

  app.get('/api/health', (req, res) => res.json({ status: 'ok' }))
  app.use('/api/books', booksRouter(db))
  app.use('/api/loans', loansRouter(db))
  app.use('/api/members', membersRouter(db))
  app.use('/api/reservations', reservationsRouter(db))
  app.use('/api', circulationRouter(db))
  app.use('/api', ledgerRouter(db))

  app.use((req, res) => fail(res, 404, 'ROUTE_NOT_FOUND', `无此路由：${req.method} ${req.path}`, 'path'))
  // eslint-disable-next-line no-unused-vars
  app.use((err, req, res, next) => {
    if (err && err.type === 'entity.parse.failed') {
      return fail(res, 400, 'JSON_INVALID', '请求体不是合法 JSON', 'body')
    }
    return fail(res, 500, 'INTERNAL_ERROR', '服务内部错误', null)
  })

  return app
}
