import request from 'supertest'
import { describe, expect, it } from 'vitest'
import { makeApp } from './helpers'

describe('新功能：预约续借与滞纳金（12 条，starter 应全红）', () => {
  it('F1-1 续借成功：到期日顺延 14 天、次数 +1、写审计', async () => {
    const { app, db } = await makeApp()
    const res = await request(app).post('/api/loans/1/renew').send({ on_date: '2026-03-01' })
    expect(res.status).toBe(200)
    expect(res.body.renewed).toBe(true)
    expect(res.body.loan.due_at).toBe('2026-03-17')
    expect(res.body.loan.renew_count).toBe(1)
    const audit = db.prepare("SELECT COUNT(*) AS n FROM audit_log WHERE action = 'loan.renew' AND entity_id = 1").get()
    expect(audit.n).toBe(1)
  })

  it('F1-2 续借边界：可续 2 次，第 3 次 409 RENEW_LIMIT_REACHED', async () => {
    const { app } = await makeApp()
    const first = await request(app).post('/api/loans/1/renew').send({ on_date: '2026-03-01' })
    expect(first.status).toBe(200)
    const second = await request(app).post('/api/loans/1/renew').send({ on_date: '2026-03-02' })
    expect(second.status).toBe(200)
    expect(second.body.loan.due_at).toBe('2026-03-31')
    expect(second.body.loan.renew_count).toBe(2)
    const third = await request(app).post('/api/loans/1/renew').send({ on_date: '2026-03-03' })
    expect(third.status).toBe(409)
    expect(third.body.code).toBe('RENEW_LIMIT_REACHED')
    expect(third.body.field).toBe('renew_count')
  })

  it('F1-3 续借错误码：不存在 404、已归还 409', async () => {
    const { app } = await makeApp()
    const miss = await request(app).post('/api/loans/999/renew').send({ on_date: '2026-03-01' })
    expect(miss.status).toBe(404)
    expect(miss.body.code).toBe('LOAN_NOT_FOUND')
    const returned = await request(app).post('/api/loans/13/renew').send({ on_date: '2026-03-01' })
    expect(returned.status).toBe(409)
    expect(returned.body.code).toBe('LOAN_ALREADY_RETURNED')
  })

  it('F1-4 续借日期非法 422 DATE_INVALID', async () => {
    const { app } = await makeApp()
    const res = await request(app).post('/api/loans/1/renew').send({ on_date: '2026-3-1' })
    expect(res.status).toBe(422)
    expect(res.body.code).toBe('DATE_INVALID')
    expect(res.body.field).toBe('on_date')
  })

  it('F2-1 归还超期 3 天：滞纳金 150 分、写 fines、册回 available、写审计', async () => {
    const { app, db } = await makeApp()
    const res = await request(app).post('/api/loans/3/return').send({ returned_on: '2026-02-22' })
    expect(res.status).toBe(200)
    expect(res.body.loan.returned_at).toBe('2026-02-22')
    expect(res.body.fine).toEqual({ days: 3, amount_cents: 150 })
    expect(res.body.fine_id).toBeGreaterThan(0)
    const copy = db.prepare('SELECT status FROM copies WHERE id = 3').get()
    expect(copy.status).toBe('available')
    const fine = db.prepare('SELECT days, amount_cents FROM fines WHERE loan_id = 3').get()
    expect(fine).toEqual({ days: 3, amount_cents: 150 })
    const audit = db.prepare("SELECT COUNT(*) AS n FROM audit_log WHERE action = 'loan.return' AND entity_id = 3").get()
    expect(audit.n).toBe(1)
  })

  it('F2-2 归还边界：到期日当日归还不产生滞纳金行', async () => {
    const { app, db } = await makeApp()
    const res = await request(app).post('/api/loans/5/return').send({ returned_on: '2026-03-07' })
    expect(res.status).toBe(200)
    expect(res.body.fine).toEqual({ days: 0, amount_cents: 0 })
    expect(res.body.fine_id).toBeNull()
    expect(db.prepare('SELECT COUNT(*) AS n FROM fines').get().n).toBe(0)
  })

  it('F2-3 归还错误码：不存在 404、重复归还 409', async () => {
    const { app } = await makeApp()
    const miss = await request(app).post('/api/loans/999/return').send({ returned_on: '2026-03-01' })
    expect(miss.status).toBe(404)
    expect(miss.body.code).toBe('LOAN_NOT_FOUND')
    const dup = await request(app).post('/api/loans/14/return').send({ returned_on: '2026-03-01' })
    expect(dup.status).toBe(409)
    expect(dup.body.code).toBe('LOAN_ALREADY_RETURNED')
  })

  it('F2-4 归还日期非法 422 DATE_INVALID', async () => {
    const { app } = await makeApp()
    const res = await request(app).post('/api/loans/3/return').send({ returned_on: '2026/02/22' })
    expect(res.status).toBe(422)
    expect(res.body.code).toBe('DATE_INVALID')
    expect(res.body.field).toBe('returned_on')
  })

  it('F3-1 滞纳金按整数分计算：每日 50 分', async () => {
    const { app } = await makeApp()
    const res = await request(app).post('/api/loans/7/return').send({ returned_on: '2026-03-13' })
    expect(res.status).toBe(200)
    expect(res.body.fine.days).toBe(1)
    expect(res.body.fine.amount_cents).toBe(50)
    expect(Number.isInteger(res.body.fine.amount_cents)).toBe(true)
    expect(typeof res.body.fine.amount_cents).toBe('number')
  })

  it('F3-2 滞纳金封顶：55 天仍为 2000 分（20 元）', async () => {
    const { app } = await makeApp()
    const res = await request(app).post('/api/loans/3/return').send({ returned_on: '2026-04-15' })
    expect(res.status).toBe(200)
    expect(res.body.fine.days).toBe(55)
    expect(res.body.fine.amount_cents).toBe(2000)
  })

  it('F4-1 批算端点了只算超期在借、按 loan_id 升序、合计为分', async () => {
    const { app } = await makeApp()
    const res = await request(app).post('/api/fines/batch').send({ returned_on: '2026-03-02' })
    expect(res.status).toBe(200)
    expect(res.body.returned_on).toBe('2026-03-02')
    expect(res.body.items).toEqual([
      { loan_id: 3, days: 11, amount_cents: 550 },
      { loan_id: 4, days: 6, amount_cents: 300 },
    ])
    expect(res.body.total_cents).toBe(850)
  })

  it('F4-2 预约阻塞续借：未过期 409，已过期放行', async () => {
    const { app, db } = await makeApp()
    db.prepare(
      'INSERT INTO reservations (copy_id, member_id, created_at, expires_at, status) VALUES (?, ?, ?, ?, ?)'
    ).run(6, 2, '2026-03-01', '2026-03-10', 'waiting')
    const blocked = await request(app).post('/api/loans/6/renew').send({ on_date: '2026-03-10' })
    expect(blocked.status).toBe(409)
    expect(blocked.body.code).toBe('RESERVATION_BLOCKED')
    expect(blocked.body.field).toBe('reservations')

    db.prepare(
      'INSERT INTO reservations (copy_id, member_id, created_at, expires_at, status) VALUES (?, ?, ?, ?, ?)'
    ).run(8, 2, '2026-03-01', '2026-03-10', 'waiting')
    const allowed = await request(app).post('/api/loans/8/renew').send({ on_date: '2026-03-11' })
    expect(allowed.status).toBe(200)
    expect(allowed.body.loan.renew_count).toBe(1)
  })
})
