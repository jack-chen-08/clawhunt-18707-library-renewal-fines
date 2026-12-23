import request from 'supertest'
import { describe, expect, it } from 'vitest'
import { makeApp } from './helpers'

describe('既有功能回归（8 条，starter 必须全绿）', () => {
  it('R0-1 健康检查返回 ok', async () => {
    const { app } = await makeApp()
    const res = await request(app).get('/api/health')
    expect(res.status).toBe(200)
    expect(res.body).toEqual({ status: 'ok' })
  })

  it('R0-2 图书列表分页元信息正确', async () => {
    const { app } = await makeApp()
    const p1 = await request(app).get('/api/books?page=1&page_size=10')
    expect(p1.status).toBe(200)
    expect(p1.body.total).toBe(30)
    expect(p1.body.items).toHaveLength(10)
    expect(p1.body.page).toBe(1)
    expect(p1.body.page_size).toBe(10)
    const p3 = await request(app).get('/api/books?page=3&page_size=10')
    expect(p3.body.items).toHaveLength(10)
    expect(p3.body.items[9].id).toBe(30)
  })

  it('R0-3 图书详情与不存在错误码', async () => {
    const { app } = await makeApp()
    const ok = await request(app).get('/api/books/1')
    expect(ok.status).toBe(200)
    expect(ok.body.book.id).toBe(1)
    expect(ok.body.book.title).toBe('算法导论')
    const miss = await request(app).get('/api/books/999')
    expect(miss.status).toBe(404)
    expect(miss.body.code).toBe('BOOK_NOT_FOUND')
    expect(Object.keys(miss.body).sort()).toEqual(['code', 'field', 'message'])
  })

  it('R0-4 图书记载的册列表', async () => {
    const { app } = await makeApp()
    const res = await request(app).get('/api/books/1/copies')
    expect(res.status).toBe(200)
    expect(res.body.items).toHaveLength(2)
    expect(res.body.items[0]).toMatchObject({ id: 1, book_id: 1, status: 'loaned' })
    expect(res.body.items[1]).toMatchObject({ id: 31, book_id: 1, status: 'available' })
    const miss = await request(app).get('/api/books/999/copies')
    expect(miss.status).toBe(404)
    expect(miss.body.code).toBe('BOOK_NOT_FOUND')
  })

  it('R0-5 借阅列表状态筛选', async () => {
    const { app } = await makeApp()
    const active = await request(app).get('/api/loans?status=active&page_size=50')
    expect(active.status).toBe(200)
    expect(active.body.total).toBe(12)
    expect(active.body.items.every((l: { returned_at: string | null }) => l.returned_at === null)).toBe(true)
    const returned = await request(app).get('/api/loans?status=returned&page_size=50')
    expect(returned.body.total).toBe(6)
    const all = await request(app).get('/api/loans?page_size=50')
    expect(all.body.total).toBe(18)
  })

  it('R0-6 新建借阅写到期日、改册状态、记审计', async () => {
    const { app, db } = await makeApp()
    const res = await request(app).post('/api/loans').send({ copy_id: 20, member_id: 1, borrowed_on: '2026-03-01' })
    expect(res.status).toBe(201)
    expect(res.body.loan).toMatchObject({
      copy_id: 20,
      member_id: 1,
      borrowed_at: '2026-03-01',
      due_at: '2026-03-31',
      returned_at: null,
      renew_count: 0,
    })
    const copy = db.prepare('SELECT status FROM copies WHERE id = 20').get()
    expect(copy.status).toBe('loaned')
    const audit = db.prepare("SELECT COUNT(*) AS n FROM audit_log WHERE action = 'loan.create' AND entity_id = ?").get(res.body.loan.id)
    expect(audit.n).toBe(1)
  })

  it('R0-7 新建借阅的冲突与缺参错误码', async () => {
    const { app } = await makeApp()
    const busy = await request(app).post('/api/loans').send({ copy_id: 1, member_id: 1, borrowed_on: '2026-03-01' })
    expect(busy.status).toBe(409)
    expect(busy.body.code).toBe('COPY_NOT_AVAILABLE')
    const noCopy = await request(app).post('/api/loans').send({ copy_id: 999, member_id: 1, borrowed_on: '2026-03-01' })
    expect(noCopy.status).toBe(404)
    expect(noCopy.body.code).toBe('COPY_NOT_FOUND')
    const noMember = await request(app).post('/api/loans').send({ copy_id: 21, member_id: 999, borrowed_on: '2026-03-01' })
    expect(noMember.status).toBe(404)
    expect(noMember.body.code).toBe('MEMBER_NOT_FOUND')
  })

  it('R0-8 会员借阅与预约列表结构', async () => {
    const { app } = await makeApp()
    const res = await request(app).get('/api/members/1/loans')
    expect(res.status).toBe(200)
    expect(res.body.member.card_no).toBe('C-1001')
    expect(res.body.items.map((l: { id: number }) => l.id)).toEqual([1, 7, 13])
    const reservations = await request(app).get('/api/reservations?copy_id=1')
    expect(reservations.status).toBe(200)
    expect(reservations.body.items).toEqual([])
  })
})
