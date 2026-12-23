import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { expect, test } from '@playwright/test'

const here = path.dirname(fileURLToPath(import.meta.url))
const evidenceDir = path.resolve(here, '..', 'evidence', 'screenshots')

test.describe.configure({ mode: 'serial' })

test.describe('借阅台 e2e（6 条，串行共享同一份种子库）', () => {
  test('E1 主流程：续借后到期日 +14 天、次数 +1，刷新后保持', async ({ page }) => {
    await page.goto('/')
    await expect(page.getByTestId('due-1')).toHaveText('2026-03-03')
    await expect(page.getByTestId('renew-count-1')).toHaveText('0')
    await page.getByTestId('renew-1').click()
    await expect(page.getByTestId('due-1')).toHaveText('2026-03-17')
    await expect(page.getByTestId('renew-count-1')).toHaveText('1')
    await expect(page.getByTestId('ok')).toContainText('已续借')
    await page.reload()
    await expect(page.getByTestId('due-1')).toHaveText('2026-03-17')
    await expect(page.getByTestId('renew-count-1')).toHaveText('1')
  })

  test('E2 滞纳金页空态：无数据时显示固定文案', async ({ page }) => {
    await page.goto('/')
    await page.getByTestId('tab-fines').click()
    await expect(page.getByTestId('fines-empty')).toHaveText('暂无滞纳金记录')
  })

  test('E3 错误提示：续借次数已满时显示服务端 message', async ({ page }) => {
    await page.goto('/')
    await page.getByTestId('renew-2').click()
    await expect(page.getByTestId('error')).toContainText('续借次数已满')
    await expect(page.getByTestId('renew-count-2')).toHaveText('2')
  })

  test('E4 归还链路：按归还日算滞纳金 1.50 元、行已归还且按钮禁用、滞纳金页两位小数', async ({
    page,
  }) => {
    await page.goto('/')
    await page.getByTestId('return-date').fill('2026-02-22')
    await page.getByTestId('return-3').click()
    await expect(page.getByTestId('ok')).toContainText('已归还')
    await expect(page.getByTestId('status-3')).toHaveText('已归还')
    await expect(page.getByTestId('renew-3')).toBeDisabled()
    await expect(page.getByTestId('return-3')).toBeDisabled()
    await page.getByTestId('tab-fines').click()
    await expect(page.getByTestId('fine-row-1')).toContainText('1.50')
    await expect(page.getByTestId('fine-row-1')).toContainText('3')
    await expect(page.getByTestId('fines-total')).toContainText('1.50')
    await page.reload()
    await page.getByTestId('tab-fines').click()
    await expect(page.getByTestId('fine-row-1')).toContainText('1.50')
  })

  test('E5 键盘可达：聚焦「续借」按 Enter 即触发', async ({ page }) => {
    await page.goto('/')
    const btn = page.getByTestId('renew-5')
    await expect(btn).toBeEnabled()
    await btn.focus()
    await page.keyboard.press('Enter')
    await expect(page.getByTestId('renew-count-5')).toHaveText('1')
    await expect(page.getByTestId('due-5')).toHaveText('2026-03-21')
  })

  test('E6 截图证据：借阅台与滞纳金页各落一张全页截图', async ({ page }) => {
    await page.goto('/')
    await expect(page.getByTestId('loan-row-1')).toBeVisible()
    await page.screenshot({ path: path.join(evidenceDir, 'circulation.png'), fullPage: true })
    await page.getByTestId('tab-fines').click()
    await expect(page.getByTestId('fine-row-1')).toBeVisible()
    await page.screenshot({ path: path.join(evidenceDir, 'fines.png'), fullPage: true })
  })
})
