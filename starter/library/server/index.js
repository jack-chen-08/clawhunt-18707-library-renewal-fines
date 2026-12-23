import fs from 'node:fs'
import path from 'node:path'
import { openDb } from './db.js'
import { seed } from './seed.js'
import { createApp } from './app.js'

const port = Number(process.env.PORT || 3111)
const dbPath = process.env.DB_PATH || path.join(process.cwd(), 'data', 'library.db')
const reset = process.env.DB_RESET === '1'

if (dbPath !== ':memory:') {
  fs.mkdirSync(path.dirname(dbPath), { recursive: true })
  if (reset) for (const suffix of ['', '-wal', '-shm']) fs.rmSync(dbPath + suffix, { force: true })
}

const db = openDb(dbPath)
const { n } = db.prepare('SELECT COUNT(*) AS n FROM books').get()
if (n === 0) seed(db)

const app = createApp(db)
app.listen(port, '127.0.0.1', () => {
  console.log(`library-server listening on http://127.0.0.1:${port} db=${dbPath}`)
})
