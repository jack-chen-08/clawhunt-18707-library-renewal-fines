import { useState } from 'react'
import LoansPage from './pages/LoansPage'
import FinesPage from './pages/FinesPage'

type Tab = 'loans' | 'fines'

export default function App() {
  const [tab, setTab] = useState<Tab>('loans')
  return (
    <main className="app">
      <h1>图书借阅台</h1>
      <nav className="tabs" role="tablist" aria-label="借阅台视图">
        <button
          role="tab"
          aria-selected={tab === 'loans'}
          data-testid="tab-loans"
          onClick={() => setTab('loans')}
        >
          借阅记录
        </button>
        <button
          role="tab"
          aria-selected={tab === 'fines'}
          data-testid="tab-fines"
          onClick={() => setTab('fines')}
        >
          滞纳金
        </button>
      </nav>
      {tab === 'loans' ? <LoansPage /> : <FinesPage />}
    </main>
  )
}
