import { test, expect } from '@playwright/test'
import fs from 'node:fs/promises'
import path from 'node:path'

const output = path.resolve('../work/blue-six-step-implementation')
const ready = page => page.waitForFunction(() => !!window.__DSH_STARTUP_API__)
const stage = (page, number) => expect(page.locator('#dsh-startup-root')).toHaveAttribute('data-stage', String(number))
test.beforeEach(async ({ request }) => { await request.post('/__test/reset', { data: {} }); await fs.mkdir(output, { recursive: true }) })

test('saved welcome, literal identity, display options and stage copy reach the full six-stage playback', async ({ page, request }) => {
  const errors = []; page.on('pageerror', error => errors.push(error.message))
  await request.post('/__test/reset', { data: { enabled: false, mode: 'always' } })
  await page.goto('/?settings=1')
  await page.getByLabel('身份名称', { exact: true }).fill('林同学')
  await page.getByLabel('身份编号', { exact: true }).fill('工号-0421')
  await page.getByLabel('权限等级', { exact: true }).fill('5')
  await page.getByLabel('欢迎语模板', { exact: true }).fill('欢迎回来，{name} · {id} · L{level}')
  await page.getByLabel('欢迎页英文标题', { exact: true }).fill('WELCOME HOME')
  await page.getByLabel('欢迎页产品名称', { exact: true }).fill('我的 HARNESS')
  await page.getByLabel('身份卡显示权限等级', { exact: true }).uncheck()
  await page.locator('summary').filter({ hasText: '03 / 06' }).click()
  await page.getByLabel('第 3 步 · 中文标题', { exact: true }).fill('{name} 的访问需求已接收')
  await page.getByLabel('启用启动动画', { exact: true }).check()
  await page.getByRole('button', { name: '保存', exact: true }).click()
  await expect(page.getByText(/已保存。下次打开 DSH 生效/)).toBeVisible()
  const saved = (await (await request.get('/dsh-startup/config')).json()).config
  expect(saved.welcomeTemplate).toBe('欢迎回来，{name} · {id} · L{level}')
  expect(saved.auth.enabled).toBe(false)
  expect(saved.steps).toHaveLength(6)
  await page.screenshot({ path: path.join(output, 'settings.png'), fullPage: true })
  await page.goto('/')
  await ready(page)
  await page.getByRole('button', { name: /授予访问权限/ }).click()
  await stage(page, 2)
  await expect(page.locator('.dsu-card-row')).toHaveCount(2)
  await expect(page.locator('.dsu-card')).toContainText('林同学')
  await expect(page.locator('.dsu-card')).toContainText('工号-0421')
  await expect(page.locator('.dsu-idline')).toContainText('工号-0421')
  await page.screenshot({ path: path.join(output, 'identity.png') })
  await page.getByRole('button', { name: /确认身份/ }).click()
  await stage(page, 3)
  await expect(page.locator('.dsu-status-zh')).toHaveText('林同学 的访问需求已接收')
  await expect(page.locator('.dsu-particles')).toHaveAttribute('data-kind', 'whale')
  expect((await page.locator('.dsu-logo svg').boundingBox()).width).toBeGreaterThan(300)
  await stage(page, 4)
  await expect(page.locator('.dsu-particles')).toHaveAttribute('data-kind', 'data')
  await expect(page.locator('.dsu-readout')).toBeVisible()
  await stage(page, 5)
  await expect(page.locator('.dsu-particles')).toHaveAttribute('data-kind', 'ring')
  await expect(page.locator('.dsu-reticle')).toBeVisible()
  await stage(page, 6)
  await expect(page.locator('.dsu-w1')).toHaveText('WELCOME HOME')
  await expect(page.locator('.dsu-w2')).toHaveText('我的 HARNESS')
  await expect(page.locator('.dsu-w4')).toHaveText('欢迎回来，林同学 · 工号-0421 · L5')
  await expect(page.locator('.dsu-sub-en2')).toHaveText(/IDENTITY VERIFIED · SESSION [A-F0-9]{8}/)
  await page.screenshot({ path: path.join(output, 'welcome.png') })
  expect(errors).toEqual([])
})

test('approved blue whale and archive components appear in order in all six stages', async ({ page, request }) => {
  test.setTimeout(45_000)
  await page.clock.install()
  const freeze = async () => { await page.clock.pauseAt(await page.evaluate(() => Date.now() + 50)) }
  await request.post('/__test/reset', { data: { mode: 'always', requireInteraction: true, speed: 1.5 } })
  await page.addInitScript(() => {
    window.__observedStages = []
    new MutationObserver(() => {
      const value = document.getElementById('dsh-startup-root')?.dataset.stage
      if (value != null && value !== window.__observedStages.at(-1)) window.__observedStages.push(value)
    }).observe(document, { childList: true, subtree: true, attributes: true, attributeFilter: ['data-stage'] })
  })
  await page.goto('/')
  await ready(page)
  expect(await page.evaluate(() => window.__DSH_STARTUP_API__.config.theme)).toBe('dark')
  await expect(page.locator('.dsu-particles')).toHaveAttribute('data-kind', 'whale')
  expect((await page.locator('.dsu-black-inner svg').boundingBox()).width).toBeGreaterThan(450)
  await page.waitForFunction(() => document.querySelector('.dsu-particles')?.dataset.state === 'ready')
  await freeze()
  await page.screenshot({ path: path.join(output, 'intro.png') })
  await page.clock.resume()
  for (let i = 1; i <= 6; i++) {
    await stage(page, i)
    if (i <= 2) await expect(page.locator('.dsu-status-zh')).toHaveText(i === 1 ? '需要访问许可' : '身份资料确认')
    if (i >= 3 && i <= 5) await page.waitForFunction(number => document.getElementById('dsh-startup-root')?.dataset.stage === String(number) && document.querySelector('.dsu-particles')?.dataset.state === 'ready', i)
    if (i === 6) await expect(page.locator('.dsu-welcome')).toHaveCSS('opacity', '1')
    if (i >= 3) await freeze()
    await expect(page.locator('.dsu-stepcount')).toContainText(`[ 0${i} / 06 ]`)
    if (i === 3) {
      const fill = await page.locator('.dsu-logo svg path').first().evaluate(el => getComputedStyle(el).fill)
      expect(fill).toBe('rgb(77, 107, 254)')
      const box = await page.locator('.dsu-logo svg').boundingBox()
      const pixels = await page.locator('.dsu-particles').evaluate((canvas, box) => {
        const ratio = canvas.width / canvas.getBoundingClientRect().width
        const data = canvas.getContext('2d').getImageData(Math.round(box.x * ratio), Math.round(box.y * ratio), Math.round(box.width * ratio), Math.round(box.height * ratio)).data
        let blue = 0
        for (let n = 0; n < data.length; n += 4) if (data[n + 3] > 70 && data[n + 2] > data[n] * 1.8 && data[n + 2] > data[n + 1] * 1.3) blue++
        return blue
      }, box)
      expect(pixels).toBeGreaterThan(3000)
    }
    if (i === 4) await expect(page.locator('.dsu-hex')).toBeVisible()
    if (i >= 5) await expect(page.locator('.dsu-hex')).not.toBeVisible()
    await page.screenshot({ path: path.join(output, `step-${i}.png`), animations: 'disabled' })
    if (i === 6) {
      const color = await page.locator('.dsu-w1').evaluate(el => getComputedStyle(el).color.match(/[\d.]+/g).map(Number))
      expect(color[2]).toBeGreaterThanOrEqual(color[0])
      expect(color[2]).toBeGreaterThanOrEqual(color[1])
    }
    if (i >= 3) await page.clock.resume()
    if (i <= 2) await page.getByRole('button', { name: i === 1 ? /授予访问权限/ : /确认身份/ }).click()
  }
  await expect(page.locator('#dsh-startup-root')).toHaveCount(0, { timeout: 10_000 })
  expect(await page.evaluate(() => window.__observedStages)).toEqual(['0', '1', '2', '3', '4', '5', '6'])
  await expect(page.locator('.dsu-particles')).toHaveCount(0)
})

test('system reduced motion leaves a full blue whale without overlay controls', async ({ page, request }) => {
  await request.post('/__test/reset')
  await page.goto('/'); await ready(page)
  await expect(page.locator('.dsu-particles')).toBeVisible()
  await expect(page.getByRole('button', { name: '减少动态效果', exact: true })).toHaveCount(0)
  await expect(page.getByRole('button', { name: /跳过动画/ })).toHaveCount(0)
  await expect(page.locator('.dsu-motion')).toHaveCount(0)
  await expect(page.locator('.dsu-skip')).toHaveCount(0)
  await page.emulateMedia({ reducedMotion: 'reduce' })
  await page.reload(); await ready(page)
  await expect(page.locator('.dsu-particles')).toHaveCount(0)
  await expect(page.locator('#dsh-startup-root')).toHaveClass(/dsu-reduced-motion/)
  await expect(page.locator('.dsu-black-inner svg')).toHaveCSS('opacity', '1')
  await expect(page.locator('.dsu-black-inner svg path').first()).toHaveCSS('fill', 'rgb(77, 107, 254)')
  await page.setViewportSize({ width: 390, height: 844 })
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true)
})

test('copy is rendered as literal text and hidden identity rows do not leave an empty card', async ({ page, request }) => {
  await request.post('/__test/reset', { data: { identity: '<img src=x onerror=alert(1)>', identityLine: '用户 {name}', show: { name: false, id: false, level: false, selfCheck: false, english: false } } })
  await page.goto('/'); await ready(page)
  await page.getByRole('button', { name: /授予访问权限/ }).click()
  await stage(page, 2)
  await expect(page.locator('.dsu-card')).not.toBeVisible()
  await expect(page.locator('.dsu-card img')).toHaveCount(0)
  await expect(page.locator('.dsu-checks')).not.toBeVisible()
  await expect(page.locator('.dsu-sub-en')).not.toBeVisible()
  await expect(page.locator('.dsu-btn-en')).not.toBeVisible()
  await page.getByRole('button', { name: /确认身份/ }).click()
  await stage(page, 3)
})
