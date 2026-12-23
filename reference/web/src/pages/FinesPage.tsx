import { useEffect, useState } from 'react'
import { fetchFines } from '../api'

interface Fine {
  id: number
  loan_id: number
  days: number
  amount_cents: number
}

export default function FinesPage() {
  const [items, setItems] = useState<Fine[]>([])
  const [totalCents, setTotalCents] = useState(0)
  const [error, setError] = useState('')

  useEffect(() => {
    let alive = true
    fetchFines()
      .then((data) => {
        if (alive) {
          setItems(data.items)
          setTotalCents(data.total_cents)
        }
      })
      .catch((e: Error) => {
        if (alive) setError(e.message)
      })
    return () => {
      alive = false
    }
  }, [])

  return (
    <section>
      {error ? (
        <p className="error" data-testid="error">
          {error}
        </p>
      ) : null}
      {items.length === 0 ? (
        <p className="empty" data-testid="fines-empty">
          暂无滞纳金记录
        </p>
      ) : (
        <>
          <table>
            <thead>
              <tr>
                <th>滞纳金号</th>
                <th>借阅号</th>
                <th>超期天数</th>
                <th>金额（元）</th>
              </tr>
            </thead>
            <tbody>
              {items.map((fine) => (
                <tr key={fine.id} data-testid={`fine-row-${fine.id}`}>
                  <td>{fine.id}</td>
                  <td>{fine.loan_id}</td>
                  <td>{fine.days}</td>
                  <td>{(fine.amount_cents / 100).toFixed(2)}</td>
                </tr>
              ))}
            </tbody>
          </table>
          <p data-testid="fines-total">合计 {(totalCents / 100).toFixed(2)} 元</p>
        </>
      )}
    </section>
  )
}
