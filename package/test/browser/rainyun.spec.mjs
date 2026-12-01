import http from 'node:http'
import { test, expect } from '@playwright/test'
import { fixtureCode } from '../rainyun-fixture.mjs'

const root = '#dsh-startup-root'
const launch = '/dsh-startup/launch'
const fakeIdentity = '雨云测试用户'
const target = '/?settings=1&view=fixture'

test.beforeEach(async ({ request }) => {
  expect((await request.post('/__test/reset', { data: {
    rainyunMode: true, enabled: false, requireInteraction: false,
    identity: fakeIdentity, identityId: 'R-101', accessLevel: 'L-2',
    welcomeTemplate: '入口核验完成，{name}', steps: { 2: { zh: '测试接入序列' } }
  } })).ok()).toBe(true)
})

async function reachAuthorization(page) {
  await page.getByRole('button', { name: /授予访问权限/ }).click({ timeout: 12_000 })
  await expect(page.locator(root)).toHaveAttribute('data-stage', '2')
  await expect(page.getByRole('dialog', { name: '验证身份' })).toBeVisible()
}

test('gateway validates at step 2 and hands off once after all six stages', async ({ page, context }) => {
  const errors = []
  const violations = []
  const verifierCalls = []
  let privateReads = 0
  page.on('pageerror', error => errors.push(error.message))
  page.on('request', request => {
    const pathname = new URL(request.url()).pathname
    if (pathname === '/access/verify') verifierCalls.push(request.method())
    if (pathname === launch) privateReads++
  })
  await page.exposeFunction('recordCspViolation', directive => violations.push(directive))
  await page.addInitScript(() => document.addEventListener('securitypolicyviolation', event => window.recordCspViolation(event.violatedDirective)))
  await page.goto(target)
  await expect(page.locator('.dsu-particles')).toBeVisible()
  await expect(page.locator(root)).toHaveAttribute('data-stage', '0')
  await expect(page.locator('#dsh-startup-auth')).toHaveCount(0)
  await reachAuthorization(page)
  await expect(page.locator('#dsh-startup-auth')).toContainText('等待验证')
  await expect(page.locator('body')).not.toContainText(fakeIdentity)
  await expect(page.getByRole('button', { name: '使用恢复码' })).toHaveCount(0)
  expect(privateReads).toBe(0)

  await page.keyboard.press('Escape')
  const code = page.getByRole('textbox', { name: '接入授权码', exact: true })
  await code.fill('111111')
  await code.press('Enter')
  await expect(page.locator('#dsu-auth-message')).toContainText('无效或已过期')
  await expect(page.locator(root)).toHaveAttribute('data-stage', '2')
  expect(privateReads).toBe(0)
  expect((await context.request.get(launch, { headers: { Accept: 'application/json' } })).status()).toBe(401)

  await code.fill(fixtureCode)
  await code.press('Enter')
  await expect(page.locator('.dsu-card')).toBeVisible()
  await expect(page.locator('.dsu-card')).toContainText(fakeIdentity)
  await expect(page.locator('.dsu-card')).toContainText('R-101')
  await expect(page.locator('.dsu-card')).toContainText('L-2')
  await expect(page.locator('.dsu-checks')).toContainText('FIXTURE')
  await expect(page.locator(root)).toHaveAttribute('data-stage', '3')
  await expect(page.locator('.dsu-status-zh')).toContainText('测试接入序列')
  await expect(page.locator(root)).toHaveAttribute('data-stage', '4')
  await expect(page.locator(root)).toHaveAttribute('data-stage', '5')
  await expect(page.locator(root)).toHaveAttribute('data-stage', '6')
  await expect(page.locator('.dsu-welcome.dsu-in .dsu-w4')).toContainText('入口核验完成，' + fakeIdentity)
  expect(new URL(page.url()).hash).toBe('')

  await expect(page).toHaveURL(target)
  await expect(page.getByRole('button', { name: '立即预览' })).toBeVisible()
  await expect(page.locator(root)).toHaveCount(0)
  await expect(page.getByText('启动解锁', { exact: true })).toHaveCount(0)
  await page.reload()
  await expect(page.getByRole('button', { name: '立即预览' })).toBeVisible()
  await expect(page.locator(root)).toHaveCount(0)
  expect((await context.request.get('/api/sessions')).status()).toBe(200)
  expect(verifierCalls).toEqual(['POST', 'POST'])
  expect(privateReads).toBe(1)
  expect(errors).toEqual([])
  expect(violations).toEqual([])
})

test('rate limiting keeps the user at step 2', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' })
  await page.goto('/')
  await reachAuthorization(page)
  const code = page.getByRole('textbox', { name: '接入授权码', exact: true })
  for (let attempt = 0; attempt < 3; attempt++) {
    await code.fill(String(200000 + attempt))
    await code.press('Enter')
    await expect(page.locator('#dsu-auth-message')).toContainText(attempt === 2 ? '尝试次数过多' : '无效或已过期')
  }
  await code.fill(fixtureCode)
  await code.press('Enter')
  await expect(page.locator('#dsu-auth-message')).toContainText('尝试次数过多')
  await expect(page.locator(root)).toHaveAttribute('data-stage', '2')
})

for (const asset of ['start.js', 'splash.css']) {
  test('loads a native verification form when ' + asset + ' is unavailable', async ({ page }) => {
    await page.route('**/__gate/startup/' + asset, route => route.abort())
    await page.goto(target)
    await expect(page.locator(root)).toHaveCount(0)
    await expect(page.getByRole('heading', { name: '验证身份' })).toBeVisible()
    await page.getByLabel('接入授权码').fill(fixtureCode)
    await page.getByRole('button', { name: '验证并继续' }).click()
    await expect(page.getByRole('heading', { name: 'DeepSeek Harness 测试宿主' })).toBeVisible()
    await expect(page).toHaveURL(target)
    await expect(page.locator(root)).toHaveCount(0)
  })
}

test('authenticated settings save the welcome copy and give a preview without auth', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' })
  await page.route('**/__gate/startup/start.js', route => route.abort())
  await page.goto(target)
  await page.getByLabel('接入授权码').fill(fixtureCode)
  await page.getByRole('button', { name: '验证并继续' }).click()
  await expect(page.getByRole('button', { name: '立即预览' })).toBeVisible()
  await page.getByLabel('欢迎语模板', { exact: true }).fill('已建立连接，{name}')
  await page.getByRole('button', { name: '保存', exact: true }).click()
  await expect(page.getByText('已保存。下次通过雨云入口验证时生效。')).toBeVisible()
  await page.getByRole('button', { name: '立即预览' }).click()
  await expect(page.locator(root)).toBeAttached()
  await expect(page.locator('.dsu-welcome.dsu-in .dsu-w4')).toContainText('已建立连接，' + fakeIdentity, { timeout: 12_000 })
  await expect(page.locator('#dsh-startup-auth')).toHaveCount(0)
})

test('a valid gateway session still completes startup if presentation is unavailable', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' })
  await page.route('**' + launch, route => route.abort())
  await page.goto('/')
  await reachAuthorization(page)
  const code = page.getByRole('textbox', { name: '接入授权码', exact: true })
  await code.fill(fixtureCode)
  await code.press('Enter')
  await expect(page.locator('.dsu-welcome.dsu-in .dsu-w4')).toHaveText('欢迎回来', { timeout: 14_000 })
  await expect(page.getByRole('heading', { name: 'DeepSeek Harness 测试宿主' })).toBeVisible()
})

test('public assets stay separate from the protected config, API and socket', async ({ request }) => {
  for (const path of [launch, '/dsh-startup/config', '/api/sessions']) {
    expect((await request.get(path, { headers: { Accept: 'application/json' } })).status()).toBe(401)
  }
  expect((await request.get('/__gate/startup/start.js')).ok()).toBe(true)
  expect((await request.get('/__gate/startup/private.json')).status()).toBe(404)
  const denied = await request.post('/access/verify', { form: { code: fixtureCode }, headers: { 'X-DSH-Startup': '1' } })
  expect(denied.status()).toBe(403)
  expect(denied.headers()['set-cookie']).toBeUndefined()
  const html = await (await request.get('/?token=do-not-echo&view=fixture')).text()
  expect(html).not.toContain('do-not-echo')
  expect(html).not.toContain(fakeIdentity)
  expect(html).toContain('value="/?view=fixture"')

  const status = await new Promise((resolve, reject) => {
    const upgrade = http.get('http://127.0.0.1:41237/api/socket', {
      headers: { Connection: 'Upgrade', Upgrade: 'websocket' }, timeout: 3000
    }, response => { response.resume(); resolve(response.statusCode) })
    upgrade.on('timeout', () => upgrade.destroy(new Error('Missing gateway upgrade response')))
    upgrade.on('error', reject)
    upgrade.on('upgrade', (_response, socket) => { socket.destroy(); reject(new Error('Unauthenticated upgrade accepted')) })
  })
  expect(status).toBe(401)
})
