import request from 'supertest'
import { describe, expect, it } from 'vitest'
import { makeApp } from './helpers'

const LOAN_KEYS = ['borrowed_at', 'copy_id', 'due_at', 'id', 'member_id', 'renew_count', 'returned_at']
const ERR_KEYS = ['code', 'field', 'message']

describe('新功能：预约续借与滞纳金（12 条，starter 应全红）', () => {
  it('F1-1 续借成功：到期日顺延 14 天、次数 +1、7 列齐全、写审计', async () => {
    const { app, db } = await makeApp()
    const res = await request(app).post('/api/loans/1/renew').send({ on_date: '2026-03-01' })
    expect(res.status).toBe(200)
    expect(res.body.renewed).toBe(true)
    expect(res.body.loan.due_at).toBe('2026-03-17')
    expect(res.body.loan.renew_count).toBe(1)
    expect(Object.keys(res.body.loan).sort()).toEqual(LOAN_KEYS)
    expect(res.body.loan.returned_at).toBeNull()
    const audit = db
      .prepare("SELECT entity, entity_id, created_at FROM audit_log WHERE action = 'loan.renew'")
      .get()
    expect(audit).toEqual({ entity: 'loan', entity_id: 1, created_at: '2026-03-01' })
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
    expect(Object.keys(third.body).sort()).toEqual(ERR_KEYS)
    expect(third.body.code).toBe('RENEW_LIMIT_REACHED')
    expect(third.body.field).toBe('renew_count')
    expect(third.body.message).toBe('续借次数已满（最多 2 次）')
  })

  it('F1-3 续借错误码：不存在 404、已归还 409（顺序先于次数满）、三条三键错误体', async () => {
    const { app } = await makeApp()
    const miss = await request(app).post('/api/loans/999/renew').send({ on_date: '2026-03-01' })
    expect(miss.status).toBe(404)
    expect(Object.keys(miss.body).sort()).toEqual(ERR_KEYS)
    expect(miss.body).toEqual({ code: 'LOAN_NOT_FOUND', message: '借阅 999 不存在', field: 'id' })
    const returned = await request(app).post('/api/loans/13/renew').send({ on_date: '2026-03-01' })
    expect(returned.status).toBe(409)
    expect(returned.body).toEqual({ code: 'LOAN_ALREADY_RETURNED', message: '该借阅已归还', field: 'returned_at' })
    // loan 18 既已归还又 renew_count=2：判定顺序要求命中「已归还」而非「次数已满」
    const both = await request(app).post('/api/loans/18/renew').send({ on_date: '2026-03-01' })
    expect(both.status).toBe(409)
    expect(both.body.code).toBe('LOAN_ALREADY_RETURNED')
  })

  it('F1-4 续借日期非法 422 DATE_INVALID（先于 404 判定）', async () => {
    const { app } = await makeApp()
    const res = await request(app).post('/api/loans/1/renew').send({ on_date: '2026-3-1' })
    expect(res.status).toBe(422)
    expect(res.body).toEqual({ code: 'DATE_INVALID', message: 'on_date 需为 YYYY-MM-DD', field: 'on_date' })
    const early = await request(app).post('/api/loans/999/renew').send({ on_date: '2026-02-30' })
    expect(early.status).toBe(422)
    expect(early.body.code).toBe('DATE_INVALID')
  })

  it('F2-1 归还超期 3 天：滞纳金 150 分、写 fines、册回 available、写审计', async () => {
    const { app, db } = await makeApp()
    const res = await request(app).post('/api/loans/3/return').send({ returned_on: '2026-02-22' })
    expect(res.status).toBe(200)
    expect(res.body.loan.returned_at).toBe('2026-02-22')
    expect(Object.keys(res.body.loan).sort()).toEqual(LOAN_KEYS)
    expect(res.body.fine).toEqual({ days: 3, amount_cents: 150 })
    expect(res.body.fine_id).toBeGreaterThan(0)
    const copy = db.prepare('SELECT status FROM copies WHERE id = 3').get()
    expect(copy.status).toBe('available')
    const fine = db.prepare('SELECT days, amount_cents, created_at FROM fines WHERE loan_id = 3').get()
    expect(fine).toEqual({ days: 3, amount_cents: 150, created_at: '2026-02-22' })
    const audit = db
      .prepare("SELECT entity, detail, created_at FROM audit_log WHERE action = 'loan.return' AND entity_id = 3")
      .get()
    expect(audit.entity).toBe('loan')
    expect(audit.created_at).toBe('2026-02-22')
    expect(JSON.parse(audit.detail)).toMatchObject({ days: 3, amount_cents: 150 })
  })

  it('F2-2 归还边界：到期日当日与提前归还都不产生滞纳金行', async () => {
    const { app, db } = await makeApp()
    const res = await request(app).post('/api/loans/5/return').send({ returned_on: '2026-03-07' })
    expect(res.status).toBe(200)
    expect(res.body.fine).toEqual({ days: 0, amount_cents: 0 })
    expect(res.body.fine_id).toBeNull()
    // 提前归还（due 2026-03-08，2026-03-01 归还）同样 0 天 0 分，不得出负数
    const early = await request(app).post('/api/loans/6/return').send({ returned_on: '2026-03-01' })
    expect(early.status).toBe(200)
    expect(early.body.fine).toEqual({ days: 0, amount_cents: 0 })
    expect(early.body.fine_id).toBeNull()
    expect(db.prepare('SELECT COUNT(*) AS n FROM fines').get().n).toBe(0)
  })

  it('F2-3 归还错误码：不存在 404、重复归还 409（含 message/field）', async () => {
    const { app } = await makeApp()
    const miss = await request(app).post('/api/loans/999/return').send({ returned_on: '2026-03-01' })
    expect(miss.status).toBe(404)
    expect(miss.body).toEqual({ code: 'LOAN_NOT_FOUND', message: '借阅 999 不存在', field: 'id' })
    const dup = await request(app).post('/api/loans/14/return').send({ returned_on: '2026-03-01' })
    expect(dup.status).toBe(409)
    expect(Object.keys(dup.body).sort()).toEqual(ERR_KEYS)
    expect(dup.body).toEqual({ code: 'LOAN_ALREADY_RETURNED', message: '该借阅已归还', field: 'returned_at' })
  })

  it('F2-4 归还日期非法 422 DATE_INVALID', async () => {
    const { app } = await makeApp()
    const res = await request(app).post('/api/loans/3/return').send({ returned_on: '2026/02/22' })
    expect(res.status).toBe(422)
    expect(res.body).toEqual({
      code: 'DATE_INVALID',
      message: 'returned_on 需为 YYYY-MM-DD',
      field: 'returned_on',
    })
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

  it('F4-1 批算只读：只算超期在借、升序、合计为分、非法日期 422、重复调用一致', async () => {
    const { app, db } = await makeApp()
    const res = await request(app).post('/api/fines/batch').send({ returned_on: '2026-03-02' })
    expect(res.status).toBe(200)
    expect(res.body.returned_on).toBe('2026-03-02')
    expect(res.body.items).toEqual([
      { loan_id: 3, days: 11, amount_cents: 550 },
      { loan_id: 4, days: 6, amount_cents: 300 },
    ])
    expect(res.body.total_cents).toBe(850)
    const again = await request(app).post('/api/fines/batch').send({ returned_on: '2026-03-02' })
    expect(again.body).toEqual(res.body)
    expect(db.prepare('SELECT COUNT(*) AS n FROM fines').get().n).toBe(0)
    expect(db.prepare("SELECT COUNT(*) AS n FROM audit_log WHERE action = 'loan.return'").get().n).toBe(0)
    const bad = await request(app).post('/api/fines/batch').send({ returned_on: '2026-13-01' })
    expect(bad.status).toBe(422)
    expect(bad.body).toEqual({
      code: 'DATE_INVALID',
      message: 'returned_on 需为 YYYY-MM-DD',
      field: 'returned_on',
    })
    const empty = await request(app).post('/api/fines/batch').send({})
    expect(empty.status).toBe(200)
    expect(empty.body.returned_on).toMatch(/^\d{4}-\d{2}-\d{2}$/)
  })

  it('F4-2 预约阻塞续借：waiting 且未过期才阻塞（含当日），过期/非 waiting/他册均放行', async () => {
    const { app, db } = await makeApp()
    const insert = db.prepare(
      'INSERT INTO reservations (copy_id, member_id, created_at, expires_at, status) VALUES (?, ?, ?, ?, ?)'
    )
    insert.run(6, 2, '2026-03-01', '2026-03-10', 'waiting')
    const blocked = await request(app).post('/api/loans/6/renew').send({ on_date: '2026-03-10' })
    expect(blocked.status).toBe(409)
    expect(blocked.body).toEqual({
      code: 'RESERVATION_BLOCKED',
      message: '该册有未取预约，不可续借',
      field: 'reservations',
    })

    // 已过期（expires_at 早于操作日）不阻塞
    insert.run(8, 2, '2026-03-01', '2026-03-10', 'waiting')
    const allowed = await request(app).post('/api/loans/8/renew').send({ on_date: '2026-03-11' })
    expect(allowed.status).toBe(200)
    expect(allowed.body.loan.renew_count).toBe(1)

    // status 不是 waiting 的预约不阻塞
    insert.run(7, 2, '2026-03-01', '2026-03-20', 'fulfilled')
    const otherStatus = await request(app).post('/api/loans/7/renew').send({ on_date: '2026-03-10' })
    expect(otherStatus.status).toBe(200)

    // 同书不同册（copy_id 不匹配）不阻塞：借阅 9 的册是 9，另有 copy 2 的 waiting 预约
    insert.run(2, 2, '2026-03-01', '2026-03-20', 'waiting')
    const otherCopy = await request(app).post('/api/loans/9/renew').send({ on_date: '2026-03-10' })
    expect(otherCopy.status).toBe(200)
  })
})
