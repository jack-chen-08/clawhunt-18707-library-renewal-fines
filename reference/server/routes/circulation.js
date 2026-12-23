import { Router } from 'express'
import { renewLoan } from '../renew.js'
import { batchFines, returnLoan } from '../fines.js'

export function circulationRouter(db) {
  const r = Router()

  r.post('/loans/:id/renew', (req, res) => {
    const { status, body } = renewLoan(db, req.params.id, req.body?.on_date)
    return res.status(status).json(body)
  })

  r.post('/loans/:id/return', (req, res) => {
    const { status, body } = returnLoan(db, req.params.id, req.body?.returned_on)
    return res.status(status).json(body)
  })

  r.post('/fines/batch', (req, res) => {
    const { status, body } = batchFines(db, req.body?.returned_on)
    return res.status(status).json(body)
  })

  return r
}
