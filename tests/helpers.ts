import path from 'node:path'
import { pathToFileURL } from 'node:url'

export const APP_DIR = path.resolve(process.env.APP_DIR ?? 'starter/library')

export async function loadModule(rel: string) {
  return import(pathToFileURL(path.join(APP_DIR, rel)).href)
}

const mod = loadModule

export async function makeApp() {
  const dbMod = await mod('server/db.js')
  const seedMod = await mod('server/seed.js')
  const appMod = await mod('server/app.js')
  const db = dbMod.openDb(':memory:')
  seedMod.seed(db)
  return { app: appMod.createApp(db), db }
}
