import { useEffect, useState } from 'react'
import { fetchLoans, renewLoan, returnLoan, type Loan } from '../api'

const STATUS_LABEL: Record<string, string> = { all: '全部', active: '在借', returned: '已归还' }

export default function LoansPage() {
  const [status, setStatus] = useState('all')
  const [loans, setLoans] = useState<Loan[]>([])
  const [error, setError] = useState('')
  const [notice, setNotice] = useState('')
  const [busyId, setBusyId] = useState<number | null>(null)
  const [returnDate, setReturnDate] = useState('')

  const load = (nextStatus = status) =>
    fetchLoans(nextStatus === 'all' ? undefined : nextStatus).then((data) => setLoans(data.items))

  useEffect(() => {
    let alive = true
    fetchLoans(status === 'all' ? undefined : status)
      .then((data) => {
        if (alive) setLoans(data.items)
      })
      .catch((e: Error) => {
        if (alive) setError(e.message)
      })
    return () => {
      alive = false
    }
  }, [status])

  async function onRenew(loan: Loan) {
    setBusyId(loan.id)
    setNotice('')
    try {
      await renewLoan(loan.id)
      await load()
      setError('')
      setNotice(`借阅 ${loan.id} 已续借，到期日顺延 14 天`)
    } catch (e) {
      setError((e as Error).message)
    } finally {
      setBusyId(null)
    }
  }

  async function onReturn(loan: Loan) {
    setBusyId(loan.id)
    setNotice('')
    try {
      const res = await returnLoan(loan.id, returnDate.trim() || undefined)
      await load()
      setError('')
      setNotice(
        `借阅 ${loan.id} 已归还，滞纳金 ${res.fine.days} 天共 ${(res.fine.amount_cents / 100).toFixed(2)} 元`
      )
    } catch (e) {
      setError((e as Error).message)
    } finally {
      setBusyId(null)
    }
  }

  return (
    <section>
      <div className="toolbar">
        <label>
          状态
          <select data-testid="status-filter" value={status} onChange={(e) => setStatus(e.target.value)}>
            {Object.entries(STATUS_LABEL).map(([value, label]) => (
              <option key={value} value={value}>
                {label}
              </option>
            ))}
          </select>
        </label>
        <label>
          归还日
          <input
            data-testid="return-date"
            placeholder="YYYY-MM-DD（留空为今日）"
            value={returnDate}
            onChange={(e) => setReturnDate(e.target.value)}
            size={24}
          />
        </label>
      </div>

      {error ? (
        <p className="error" data-testid="error">
          {error}
        </p>
      ) : null}
      {notice ? (
        <p className="ok" data-testid="ok">
          {notice}
        </p>
      ) : null}

      <table>
        <thead>
          <tr>
            <th>借阅号</th>
            <th>册号</th>
            <th>会员</th>
            <th>借出日</th>
            <th>到期日</th>
            <th>续借次数</th>
            <th>状态</th>
            <th>操作</th>
          </tr>
        </thead>
        <tbody>
          {loans.map((loan) => (
            <tr key={loan.id} data-testid={`loan-row-${loan.id}`}>
              <td>{loan.id}</td>
              <td>{loan.copy_id}</td>
              <td>{loan.member_id}</td>
              <td>{loan.borrowed_at}</td>
              <td data-testid={`due-${loan.id}`}>{loan.due_at}</td>
              <td data-testid={`renew-count-${loan.id}`}>{loan.renew_count}</td>
              <td data-testid={`status-${loan.id}`}>{loan.returned_at ? '已归还' : '在借'}</td>
              <td>
                <button
                  data-testid={`renew-${loan.id}`}
                  disabled={loan.returned_at !== null || busyId === loan.id}
                  onClick={() => onRenew(loan)}
                >
                  续借
                </button>
                <button
                  data-testid={`return-${loan.id}`}
                  disabled={loan.returned_at !== null || busyId === loan.id}
                  onClick={() => onReturn(loan)}
                >
                  归还
                </button>
              </td>
            </tr>
          ))}
        </tbody>
      </table>
      {loans.length === 0 ? <p data-testid="loans-empty">暂无借阅记录</p> : null}
    </section>
  )
}
