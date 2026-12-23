import request from 'supertest'
import { describe, expect, it } from 'vitest'
import { loadModule, makeApp } from './helpers'

function p95(samples: number[]): number {
  const sorted = [...samples].sort((a, b) => a - b)
  const idx = Math.min(sorted.length - 1, Math.ceil(sorted.length * 0.95) - 1)
  return sorted[idx]
}

describe('性能与边界数值（3 条，starter 应全红）', () => {
  it('P1 批算 100 条超期借阅 p95 ≤ 150 ms', async () => {
    const { app, db } = await makeApp()
    const insCopy = db.prepare('INSERT INTO copies (id, book_id, barcode, status) VALUES (?, ?, ?, ?)')
    const insLoan = db.prepare(
      'INSERT INTO loans (id, copy_id, member_id, borrowed_at, due_at, returned_at, renew_count) VALUES (?, ?, ?, ?, ?, NULL, 0)'
    )
    const tx = db.transaction(() => {
      for (let i = 0; i < 100; i += 1) {
        insCopy.run(1000 + i, 1, `PERF-${i}`, 'loaned')
        insLoan.run(1000 + i, 1000 + i, (i % 6) + 1, '2026-01-30', '2026-03-01')
      }
    })
    tx()

    // 1 次预热丢弃（让 JIT/预编译语句先热起来），再取 20 次样本的 p95
    await request(app).post('/api/fines/batch').send({ returned_on: '2026-03-20' })
    const samples: number[] = []
    let count = 0
    let totalCents = 0
    for (let run = 0; run < 20; run += 1) {
      const t0 = performance.now()
      const res = await request(app).post('/api/fines/batch').send({ returned_on: '2026-03-20' })
      samples.push(performance.now() - t0)
      expect(res.status).toBe(200)
      count = res.body.items.length
      totalCents = res.body.total_cents
    }
    expect(count).toBeGreaterThanOrEqual(100)
    expect(totalCents).toBeGreaterThan(0)
    const measured = p95(samples)
    console.log(`P1 p95=${measured.toFixed(1)}ms samples=${samples.map((s) => s.toFixed(1)).join(',')}`)
    expect(measured).toBeLessThanOrEqual(150)
  })

  it('P2 滞纳金分段边界：0 天 0 分、1 天 50 分、39 天 1950 分、40 天起封顶 2000 分', async () => {
    const { calcFine } = await loadModule('server/fines.js')
    const table = [
      [0, 0],
      [1, 50],
      [39, 1950],
      [40, 2000],
      [400, 2000],
    ]
    for (const [days, cents] of table) {
      const got = calcFine(days)
      expect(got).toBe(cents)
      expect(Number.isInteger(got)).toBe(true)
    }
  })

  it('P3 续借日期算术：跨月与闰日 2028-02-29 精确顺延 14 天', async () => {
    const { app } = await makeApp()
    const first = await request(app).post('/api/loans/1/renew').send({ on_date: '2026-02-20' })
    expect(first.status).toBe(200)
    expect(first.body.loan.due_at).toBe('2026-03-17')

    const created = await request(app)
      .post('/api/loans')
      .send({ copy_id: 20, member_id: 1, borrowed_on: '2028-01-30' })
    expect(created.status).toBe(201)
    expect(created.body.loan.due_at).toBe('2028-02-29')
    const leap = await request(app)
      .post(`/api/loans/${created.body.loan.id}/renew`)
      .send({ on_date: '2028-03-01' })
    expect(leap.status).toBe(200)
    expect(leap.body.loan.due_at).toBe('2028-03-14')
  })
})
