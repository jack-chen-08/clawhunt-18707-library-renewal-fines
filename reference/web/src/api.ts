export interface Loan {
  id: number
  copy_id: number
  member_id: number
  borrowed_at: string
  due_at: string
  returned_at: string | null
  renew_count: number
}

export interface ApiError {
  code: string
  message: string
  field: string | null
}

async function request<T>(url: string, init?: RequestInit): Promise<T> {
  const res = await fetch(url, {
    headers: { 'Content-Type': 'application/json' },
    ...init,
  })
  const body = await res.json()
  if (!res.ok) {
    const err = body as ApiError
    throw Object.assign(new Error(err.message || '请求失败'), { code: err.code, field: err.field })
  }
  return body as T
}

export function fetchLoans(status?: string): Promise<{ items: Loan[]; total: number }> {
  const q = status ? `?status=${encodeURIComponent(status)}&page_size=50` : '?page_size=50'
  return request(`/api/loans${q}`)
}

export function renewLoan(id: number): Promise<{ loan: Loan; renewed: boolean }> {
  return request(`/api/loans/${id}/renew`, { method: 'POST', body: JSON.stringify({}) })
}

export function returnLoan(id: number, returnedOn?: string): Promise<{ loan: Loan; fine: { days: number; amount_cents: number }; fine_id: number | null }> {
  const payload = returnedOn ? { returned_on: returnedOn } : {}
  return request(`/api/loans/${id}/return`, { method: 'POST', body: JSON.stringify(payload) })
}

export function fetchFines(): Promise<{ items: Array<{ id: number; loan_id: number; days: number; amount_cents: number }>; total_cents: number }> {
  return request('/api/fines')
}
