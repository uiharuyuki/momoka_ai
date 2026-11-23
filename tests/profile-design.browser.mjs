import assert from 'node:assert/strict'
import { chromium } from 'playwright'
import { spawn } from 'node:child_process'

const base = process.env.UI_BASE_URL || 'http://127.0.0.1:4176/momoka_ai/'
let server
let browser
try {
  if (!process.env.UI_BASE_URL) {
    server = spawn(process.execPath, ['node_modules/vite/bin/vite.js', 'preview', '--host', '127.0.0.1', '--port', '4176', '--strictPort'], { stdio: 'pipe' })
    await new Promise((resolve, reject) => {
      const timeout = setTimeout(() => reject(Error('preview did not become ready')), 15000)
      server.once('error', reject)
      server.once('exit', code => { clearTimeout(timeout); reject(Error('preview exited: ' + code)) })
      server.stdout.on('data', chunk => { if (chunk.toString().includes('Local:')) { clearTimeout(timeout); resolve() } })
    })
  }
  browser = await chromium.launch({ headless: true, ...(process.env.CHROMIUM_EXECUTABLE ? { executablePath: process.env.CHROMIUM_EXECUTABLE } : {}), args: ['--no-sandbox'] })
  const page = await browser.newPage({ viewport: { width: 1440, height: 1000 }, reducedMotion: 'reduce' })
  const errors = []
  page.on('pageerror', error => errors.push(error.message))
  await page.goto(base + '#/profile')
  const viewer = page.locator('.profile-visual')
  await viewer.waitFor()
  assert.equal(await viewer.locator('h2').innerText(), '衣装を眺める')
  await viewer.locator('.outfit-poster').waitFor()
  await page.waitForFunction(() => {
    const el = document.querySelector('.profile-visual')
    return el?.getAttribute('data-state') === 'ready' || el?.getAttribute('data-state') === 'error'
  }, null, { timeout: 30000 })
  assert.equal(await viewer.locator('.outfit-views button').count(), 3)
  assert.equal(await viewer.locator('.outfit-views button').nth(0).innerText(), '正面')
  assert.equal(await viewer.locator('.outfit-views button').nth(2).innerText(), '後ろ姿')
  const state = await viewer.getAttribute('data-state')
  if (state === 'ready') {
    assert.equal(await viewer.locator('model-viewer').count(), 1)
    assert.equal(await viewer.locator('.outfit-views button').nth(1).isDisabled(), false)
  } else {
    assert.match(await viewer.getByRole('status').innerText(), /正面の画像を表示/)
    assert.equal(await viewer.locator('.outfit-poster').isVisible(), true)
  }
  await page.setViewportSize({ width: 390, height: 844 })
  const dimensions = await page.evaluate(() => ({ scroll: document.documentElement.scrollWidth, client: document.documentElement.clientWidth }))
  assert.ok(dimensions.scroll <= dimensions.client, JSON.stringify(dimensions))
  assert.deepEqual(errors, [])
  console.log(JSON.stringify({ status: 'passed', viewerState: state, mobileWidth: dimensions.client }))
} finally {
  if (browser) await browser.close()
  if (server) server.kill('SIGTERM')
}
