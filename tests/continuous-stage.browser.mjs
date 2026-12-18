// 地続きのステージの実ブラウザ確認。ビルド後、vite preview などで配信したURLに対して実行する。
//   REVIEW_BASE_URL=http://127.0.0.1:4302/momoka_ai/ REVIEW_ARTIFACTS_DIR=/tmp/out node tests/continuous-stage.browser.mjs
// 確認すること: ページを移動しても背景・ももかのDOMが同じ（アンマウントされない）、ページごとに構図が変わる、
// 見出しの一瞬表示（動きを減らす設定では出ない）、直接URL・戻る／進む、Talkの会話・入力途中・場面・衣装の保持、
// 衣装の切替（クロスフェード・先読み）、場面のジェスチャーは Talk だけ。
const { chromium } = await import(process.env.PLAYWRIGHT_MODULE || 'playwright')
import assert from 'node:assert/strict'
import { mkdir, writeFile } from 'node:fs/promises'

const base = process.env.REVIEW_BASE_URL || 'http://127.0.0.1:4302/momoka_ai/'
const out = process.env.REVIEW_ARTIFACTS_DIR
if (!out) throw new Error('Set REVIEW_ARTIFACTS_DIR to an owned artifact directory')
await mkdir(out, { recursive: true })
const browser = await chromium.launch({ args: ['--no-sandbox'] })
const results = []
async function check(name, run) {
  try { await run(); results.push({ name, passed: true }); console.log('PASS ' + name) }
  catch (error) { results.push({ name, passed: false, error: error.message }); console.log('FAIL ' + name + '\n  ' + error.message) }
}

async function openMenuIfNeeded(page) {
  const trigger = page.getByRole('button', { name: 'メニューを開く' })
  if (await trigger.isVisible()) await trigger.click()
}
async function go(page, label) {
  await openMenuIfNeeded(page)
  await page.getByRole('navigation', { name: 'メインナビゲーション' }).getByRole('link', { name: label, exact: true }).click()
}
// ステージの要素に目印を付け、同じ要素のまま残っているかを調べる（アンマウントされると目印が消える）。
async function tag(page) {
  await page.evaluate(() => {
    for (const selector of ['.stage-root', '.street-camera', '.momoka-portrait', '.portrait-stack']) {
      const element = document.querySelector(selector)
      element.__stageTag = selector
    }
  })
}
async function tagsIntact(page) {
  return page.evaluate(() => ['.stage-root', '.street-camera', '.momoka-portrait', '.portrait-stack']
    .every(selector => document.querySelectorAll(selector).length === 1 && document.querySelector(selector).__stageTag === selector))
}

for (const [width, height, label] of [[1440, 900, 'pc'], [390, 844, 'phone']]) {
  const context = await browser.newContext({ viewport: { width, height } })
  const page = await context.newPage()
  const errors = []
  page.on('pageerror', error => errors.push(error.message))
  await page.goto(base)
  await page.locator('.momoka-portrait').evaluate(image => image.decode())
  await tag(page)

  await check(`${label}: menu changes keep the same stage DOM and change the composition`, async () => {
    const transforms = {}
    for (const [name, key] of [['Profile', 'profile'], ['Activities', 'activities'], ['Voice', 'voice'], ['Goods', 'goods'], ['Talk', 'talk']]) {
      await go(page, name)
      await page.waitForFunction(value => document.querySelector('.stage-root')?.dataset.page === value, key)
      assert.equal(await tagsIntact(page), true, `stage was remounted on ${name}`)
      await page.waitForTimeout(1300)
      transforms[key] = await page.evaluate(() => ({
        camera: getComputedStyle(document.querySelector('.street-camera')).transform,
        figure: getComputedStyle(document.querySelector('.character-stage')).transform,
      }))
      await page.screenshot({ path: `${out}/${label}-${key}.png` })
    }
    const figures = new Set(Object.values(transforms).map(value => value.figure))
    const cameras = new Set(Object.values(transforms).map(value => value.camera))
    assert.equal(figures.size, 5, JSON.stringify(transforms))
    assert.equal(cameras.size, 5, JSON.stringify(transforms))
  })

  await check(`${label}: the heading flashes for about one second on a menu change`, async () => {
    await go(page, 'Profile')
    await page.waitForTimeout(250)
    const flash = page.locator('.page-flash')
    assert.equal(await flash.count(), 1)
    assert.match(await flash.innerText(), /PROFILE[\s\S]*プロフィール/)
    await page.screenshot({ path: `${out}/${label}-flash-profile-250ms.png` })
    await page.waitForTimeout(600)
    await page.screenshot({ path: `${out}/${label}-flash-profile-850ms.png` })
    await page.waitForTimeout(700)
    assert.equal(await flash.count(), 0, 'flash must be gone after ~1.15s')
    assert.match(await page.locator('[aria-live="polite"].visually-hidden').innerText(), /Profile（プロフィール）を表示しました/)
    assert.equal(await page.title(), 'Profile | 小鳥遊ももか ワイヤーフレーム')
    assert.equal(await page.locator('h1').count(), 1)
  })

  await check(`${label}: Talk conversation, draft, scene and costume survive a round trip`, async () => {
    await go(page, 'Talk')
    await page.locator('.talk-page-intro').waitFor()
    await page.locator('#message-input').fill('こんにちは')
    await page.getByRole('button', { name: '送信', exact: true }).click()
    await page.locator('.message-character:not(.message-typing)').first().waitFor()
    await page.getByRole('group', { name: '場面を選ぶ' }).getByRole('button', { name: 'カフェ' }).click()
    await page.waitForFunction(() => document.querySelector('.stage-root')?.dataset.scene === 'cafe', null, { timeout: 8000 })
    await page.locator('#message-input').fill('途中まで書いた文')
    await go(page, 'Profile')
    await page.locator('main.profile-page').waitFor()
    await page.getByRole('group', { name: '衣装を選ぶ' }).getByRole('button', { name: /私服/ }).click()
    await page.waitForFunction(() => document.querySelector('.stage-root')?.dataset.costume === 'd1', null, { timeout: 8000 })
    assert.equal(await page.locator('.stage-root').getAttribute('data-scene'), 'cafe', 'scene kept on Profile')
    assert.equal(await tagsIntact(page), true)
    await go(page, 'Goods')
    await page.locator('main.goods-page').waitFor()
    await go(page, 'Talk')
    await page.locator('.talk-page-conversation').waitFor()
    assert.equal(await page.locator('.message-user').count(), 1)
    assert.equal(await page.locator('.message-character:not(.message-typing)').count(), 1)
    assert.equal(await page.locator('#message-input').inputValue(), '途中まで書いた文')
    assert.equal(await page.locator('.stage-root').getAttribute('data-scene'), 'cafe')
    assert.equal(await page.locator('.stage-root').getAttribute('data-costume'), 'd1')
    assert.equal(await page.getByRole('group', { name: '場面を選ぶ' }).getByRole('button', { name: 'カフェ' }).getAttribute('aria-pressed'), 'true')
    assert.equal(await tagsIntact(page), true)
    await page.screenshot({ path: `${out}/${label}-talk-after-roundtrip.png` })
    await page.getByRole('button', { name: '会話を閉じる（履歴は残ります）' }).click()
  })

  await check(`${label}: costumes cross-fade on the same portrait, overlays stay aligned, and come back to R1`, async () => {
    await go(page, 'Profile')
    await page.locator('main.profile-page').waitFor()
    const group = page.getByRole('group', { name: '衣装を選ぶ' })
    for (const [name, id] of [['カフェ', 'c2'], ['基本', 'r1'], ['私服', 'd1'], ['基本', 'r1']]) {
      await group.getByRole('button', { name: new RegExp(name) }).click()
      await page.waitForFunction(value => document.querySelector('.stage-root')?.dataset.costume === value, id, { timeout: 8000 })
      await page.waitForTimeout(150)
      const mid = await page.evaluate(() => [...document.querySelectorAll('[data-costume-id]')].map(image => ({ id: image.dataset.costumeId, opacity: Number(getComputedStyle(image).opacity) })))
      await page.waitForTimeout(800)
      const done = await page.evaluate(() => [...document.querySelectorAll('[data-costume-id]')].map(image => ({ id: image.dataset.costumeId, opacity: Number(getComputedStyle(image).opacity), active: image.hasAttribute('data-active') })))
      assert.equal(await page.locator('.portrait-stack').count(), 1)
      assert.ok(done.filter(item => item.active).length === 1 && done.find(item => item.active).id === id, JSON.stringify(done))
      assert.ok(done.every(item => item.active ? item.opacity === 1 : item.opacity === 0), JSON.stringify(done))
      assert.ok(mid.some(item => item.id === id && item.opacity > 0), 'new layer must be fading in: ' + JSON.stringify(mid))
      assert.equal(await group.getByRole('button', { name: new RegExp(name) }).getAttribute('aria-pressed'), 'true')
      if (label === 'pc') await page.screenshot({ path: `${out}/${label}-costume-${id}.png` })
    }
    assert.equal(await tagsIntact(page), true)
  })

  await check(`${label}: scene gestures work on Talk and are intentionally off elsewhere`, async () => {
    await go(page, 'Profile')
    await page.locator('main.profile-page').waitFor()
    await page.waitForTimeout(1100)
    const before = await page.locator('.stage-root').getAttribute('data-scene')
    await page.mouse.click(width * .25, height * .45)
    await page.mouse.move(width * .3, height * .5); await page.mouse.down(); await page.mouse.move(width * .05, height * .5, { steps: 8 }); await page.mouse.up()
    await page.waitForTimeout(900)
    assert.equal(await page.locator('.stage-root').getAttribute('data-scene'), before, 'scene must not change on Profile')
    assert.equal(await page.locator('.scene-picker').count(), 0)
    await go(page, 'Talk')
    await page.locator('.talk-page-intro').waitFor()
    await page.waitForTimeout(900)
    const art = await page.locator('.momoka-portrait').boundingBox()
    const x = Math.min(width - 20, art.x + art.width * .55)
    const y = Math.min(height - 120, art.y + art.height * .2)
    const scene0 = await page.locator('.stage-root').getAttribute('data-scene')
    await page.mouse.click(x, y)
    await page.waitForFunction(value => document.querySelector('.stage-root')?.dataset.scene !== value, scene0, { timeout: 8000 })
    // 背景のドラッグ（左へ＝次の場面）
    await page.waitForTimeout(900)
    const scene1 = await page.locator('.stage-root').getAttribute('data-scene')
    const sy = height * .18
    await page.mouse.move(width * .9, sy); await page.mouse.down(); await page.mouse.move(width * .45, sy, { steps: 12 }); await page.mouse.up()
    await page.waitForFunction(value => document.querySelector('.stage-root')?.dataset.scene !== value, scene1, { timeout: 8000 })
    // 横ホイール
    await page.waitForTimeout(1200)
    const scene2 = await page.locator('.stage-root').getAttribute('data-scene')
    await page.mouse.move(width * .85, height * .2)
    await page.mouse.wheel(120, 0)
    await page.waitForFunction(value => document.querySelector('.stage-root')?.dataset.scene !== value, scene2, { timeout: 8000 })
    // Profile では横ホイールで場面は変わらない
    await page.waitForTimeout(900)
    await go(page, 'Profile')
    await page.locator('main.profile-page').waitFor()
    await page.waitForTimeout(1200)
    const scene3 = await page.locator('.stage-root').getAttribute('data-scene')
    await page.mouse.move(width * .2, height * .4)
    await page.mouse.wheel(160, 0)
    await page.waitForTimeout(1200)
    assert.equal(await page.locator('.stage-root').getAttribute('data-scene'), scene3)
  })

  await check(`${label}: the tapioca portrait exists only for R1; other costumes stay neutral`, async () => {
    await page.evaluate(() => localStorage.setItem('momoka-portrait-mode', 'tapioca'))
    await page.reload()
    await page.locator('.momoka-portrait').evaluate(image => image.decode())
    await page.locator('main.profile-page').waitFor()
    assert.equal(await page.locator('.portrait-stack').getAttribute('data-portrait-mode'), 'tapioca')
    await page.getByRole('group', { name: '衣装を選ぶ' }).getByRole('button', { name: /カフェ/ }).click()
    await page.waitForFunction(() => document.querySelector('.stage-root')?.dataset.costume === 'c2', null, { timeout: 8000 })
    assert.equal(await page.locator('.portrait-stack').getAttribute('data-portrait-mode'), 'neutral')
    await page.waitForTimeout(700)
    assert.equal(await page.locator('.portrait-with-cup').evaluate(image => getComputedStyle(image).opacity), '0')
    await page.evaluate(() => localStorage.removeItem('momoka-portrait-mode'))
    await page.reload()
    await page.locator('.momoka-portrait').evaluate(image => image.decode())
    await tag(page)
  })

  await check(`${label}: no runtime errors`, async () => { assert.deepEqual(errors, []) })
  await context.close()
}

// 直接URLを開く・戻る／進む・動きを減らす設定
{
  const context = await browser.newContext({ viewport: { width: 1280, height: 800 }, reducedMotion: 'reduce' })
  const page = await context.newPage()
  const errors = []
  page.on('pageerror', error => errors.push(error.message))
  await check('direct URL to #/profile shows the stage composition immediately, with no flash', async () => {
    await page.goto(base + '#/profile')
    await page.locator('main.profile-page').waitFor()
    await page.locator('.momoka-portrait').evaluate(image => image.decode())
    assert.equal(await page.locator('.stage-root').getAttribute('data-page'), 'profile')
    assert.equal(await page.locator('.page-flash').count(), 0)
    assert.ok(await page.locator('.momoka-portrait').evaluate(image => image.getBoundingClientRect().width > 300))
    await page.screenshot({ path: `${out}/direct-profile-reduced.png` })
  })
  await tag(page)
  await check('reduced motion: no flash, instant camera, history back/forward keeps the same stage', async () => {
    await go(page, 'Voice')
    await page.locator('main.voice-page').waitFor()
    assert.equal(await page.locator('.page-flash').count(), 0)
    assert.equal(await page.locator('.character-stage').evaluate(element => getComputedStyle(element).transitionDuration), '0s')
    await page.goBack()
    await page.locator('main.profile-page').waitFor()
    assert.equal(await page.locator('.stage-root').getAttribute('data-page'), 'profile')
    await page.goForward()
    await page.locator('main.voice-page').waitFor()
    assert.equal(await page.locator('.stage-root').getAttribute('data-page'), 'voice')
    await page.goBack()
    await page.locator('main.profile-page').waitFor()
    assert.match(page.url(), /#\/profile$/)
    assert.equal(await tagsIntact(page), true, 'stage must survive back/forward')
  })
  await check('unknown route shows NotFound on the stage', async () => {
    await page.goto(base + '#/no-such-page')
    await page.locator('main.notfound-page').waitFor()
    assert.equal(await page.locator('.stage-root').getAttribute('data-page'), 'other')
    assert.equal(await page.locator('h1').innerText(), 'ページが見つかりません')
  })
  await check('reduced motion: no runtime errors', async () => { assert.deepEqual(errors, []) })
  await context.close()
}

await browser.close()
await writeFile(out + '/results.json', JSON.stringify(results, null, 2))
const failed = results.filter(result => !result.passed)
console.log(JSON.stringify({ tested: results.length, failed: failed.length }))
assert.deepEqual(failed, [])
