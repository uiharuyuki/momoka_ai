import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { test } from 'node:test'

const profile = readFileSync(new URL('../src/pages/ContentPages.tsx', import.meta.url), 'utf8')
const css = readFileSync(new URL('../src/App.css', import.meta.url), 'utf8')

test('Profile opens as a character-first AI VTuber hero instead of a document grid', () => {
  for (const className of ['profile-hero', 'profile-identity', 'profile-intro-copy', 'profile-facts', 'profile-about', 'profile-ai-section', 'profile-related']) {
    assert.match(profile, new RegExp(`className="${className}`))
  }
  assert.match(profile, /<h1[^>]*>小鳥遊ももか<\/h1>/)
  assert.match(profile, /MOMOKA TAKANASHI/)
  assert.match(profile, /AI VTUBER/)
  assert.doesNotMatch(profile, /BASIC PROFILE|SPEECH STYLE|CHARACTER DETAILS/)
})

// 2026-12-18 変更: Profile は別の静止画（momoka-approved.webp）を出さず、ステージの同じ立ち絵が寄って片側に立つ。
// 「ももかが一瞬消えたり、別のももかが出たりしない」ため。3Dビューアを使わない点は従来どおり。
test('Profile uses the one stage portrait (no second static portrait) and no 3D viewer', () => {
  assert.doesNotMatch(profile, /momoka-approved\.webp|<img/)
  assert.match(profile, /aria-label="衣装を選ぶ"/)
  assert.doesNotMatch(profile, /OutfitViewer|model-viewer|\.glb/)
})

test('Skip link moves focus to main without rewriting the router hash', () => {
  const app = readFileSync(new URL('../src/App.tsx', import.meta.url), 'utf8')
  assert.match(app, /className="skip-link"[\s\S]*event\.preventDefault\(\)[\s\S]*main\.focus\(\)/)
})

test('Profile provides Talk and Voice routes without embedding a full audio library', () => {
  assert.match(profile, /to="\/"[^>]*>ももかと話す<\/Link>/)
  assert.match(profile, /to="\/voice"[^>]*>声を聴く<\/Link>/)
  assert.doesNotMatch(profile, /<audio/)
})

// 2026-12-18 変更: 旧レイアウト（左に立ち絵の枠・右に本文のグリッド）から、場面の上の構図へ。
// 意図は同じ「キャラクター優先・スマホでは読む順に縦へ」: 横長ではももかが左に大きく立ち、本文は右の列。
// 縦長ではももかが上、本文は下から重なり、名前 → 衣装 → 紹介文の順に読む。
test('Profile geometry keeps the character first and collapses in mobile reading order', () => {
  const stage = readFileSync(new URL('../src/stage/Stage.css', import.meta.url), 'utf8')
  assert.match(stage, /@media \(min-width: 721px\) and \(min-aspect-ratio: 6\/5\)[\s\S]*\.stage-root\[data-page='profile'\] \{[^}]*--fig: translate\(-[\d.]+vw/)
  assert.match(stage, /\.profile-page \{ --sheet-x: 5\dvw;/)
  assert.match(stage, /@media not all and \(min-width: 721px\) and \(min-aspect-ratio: 6\/5\)[\s\S]*\.profile-page \{ --sheet-top: \d+dvh; \}/)
  const order = ['className="profile-identity"', '<CostumePicker />', 'className="profile-intro-copy"', 'className="profile-facts"']
  const positions = order.map(token => profile.indexOf(token))
  assert.ok(positions.every((position, index) => position > 0 && (index === 0 || position > positions[index - 1])), JSON.stringify(positions))
  assert.doesNotMatch(css, /\.profile-visual|\.profile-view-switcher/)
})

test('Profile basic facts use only canon values and keep unset items visibly provisional', () => {
  assert.match(profile, /\{ label: '誕生日', value: '未設定' \}/)
  assert.match(profile, /\{ label: '身長', value: '未設定' \}/)
  assert.match(profile, /ミルクティー・焼き菓子・小さな勝負ごと・新メニューを考えること/)
  assert.match(profile, /data-unset=\{fact\.value === '未設定'/)
})
