import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { expect, test } from '@playwright/test'

const here = path.dirname(fileURLToPath(import.meta.url))
const evidenceDir = path.resolve(here, '..', 'evidence', 'screenshots')

test.describe.serial('借阅台交互（6 条 e2e）', () => {
  test('E1 主流程：点续借后到期日顺延 14 天、续借次数 +1', async ({ page }) => {
    await page.goto('/')
    await expect(page.getByTestId('due-1')).toHaveText('2026-03-03')
    await expect(page.getByTestId('renew-count-1')).toHaveText('0')
    await page.getByTestId('renew-1').click()
    await expect(page.getByTestId('due-1')).toHaveText('2026-03-17')
    await expect(page.getByTestId('renew-count-1')).toHaveText('1')
    await expect(page.getByTestId('ok')).toContainText('已续借')
  })

  test('E2 空态：滞纳金页初始显示暂无记录', async ({ page }) => {
    await page.goto('/')
    await page.getByTestId('tab-fines').click()
    await expect(page.getByTestId('fines-empty')).toHaveText('暂无滞纳金记录')
  })

  test('E3 错误提示：续借次数已满时展示服务端原因', async ({ page }) => {
    await page.goto('/')
    await expect(page.getByTestId('renew-count-2')).toHaveText('2')
    await page.getByTestId('renew-2').click()
    await expect(page.getByTestId('error')).toContainText('续借次数已满')
  })

  test('E4 刷新后状态保持：续借结果来自服务端而非前端缓存', async ({ page }) => {
    await page.goto('/')
    await page.reload()
    await expect(page.getByTestId('due-1')).toHaveText('2026-03-17')
    await expect(page.getByTestId('renew-count-1')).toHaveText('1')
  })

  test('E5 键盘可达：聚焦续借按钮按 Enter 可触发', async ({ page }) => {
    await page.goto('/')
    const btn = page.getByTestId('renew-5')
    await expect(btn).toBeEnabled()
    await btn.focus()
    await page.keyboard.press('Enter')
    await expect(page.getByTestId('renew-count-5')).toHaveText('1')
    await expect(page.getByTestId('due-5')).toHaveText('2026-03-21')
  })

  test('E6 截图证据：借阅台完整页面落盘', async ({ page }) => {
    await page.goto('/')
    await expect(page.getByTestId('loan-row-1')).toBeVisible()
    await page.screenshot({ path: path.join(evidenceDir, 'circulation.png'), fullPage: true })
    await page.getByTestId('tab-fines').click()
    await expect(page.getByTestId('fines-empty')).toBeVisible()
    await page.screenshot({ path: path.join(evidenceDir, 'fines.png'), fullPage: true })
  })
})
