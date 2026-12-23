import { useEffect, useState } from 'react'
import { fetchLoans, type Loan } from '../api'

const STATUS_LABEL: Record<string, string> = { all: '全部', active: '在借', returned: '已归还' }

export default function LoansPage() {
  const [status, setStatus] = useState('all')
  const [loans, setLoans] = useState<Loan[]>([])
  const [error, setError] = useState('')

  useEffect(() => {
    let alive = true
    fetchLoans(status === 'all' ? undefined : status)
      .then((data) => {
        if (alive) {
          setLoans(data.items)
          setError('')
        }
      })
      .catch((e: Error) => {
        if (alive) setError(e.message)
      })
    return () => {
      alive = false
    }
  }, [status])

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
      </div>

      {error ? (
        <p className="error" data-testid="error">
          {error}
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
            </tr>
          ))}
        </tbody>
      </table>
      {loans.length === 0 ? (
        <p data-testid="loans-empty">暂无借阅记录</p>
      ) : null}
    </section>
  )
}
