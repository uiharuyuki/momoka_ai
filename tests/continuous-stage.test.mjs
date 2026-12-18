import assert from 'node:assert/strict'
import { readFileSync, existsSync } from 'node:fs'
import { test } from 'node:test'

const read = path => readFileSync(new URL(path, import.meta.url), 'utf8')
const app = read('../src/App.tsx')
const talk = read('../src/pages/TalkPage.tsx')
const stage = read('../src/stage/stage.ts')
const costumes = read('../src/stage/costumes.ts')
const css = read('../src/stage/Stage.css')
const profile = read('../src/pages/ContentPages.tsx')

test('the stage (background + Momoka) lives outside the router and is never remounted by a route change', () => {
  const routes = app.indexOf('<Routes>')
  const stageAt = app.indexOf('<TalkStage ')
  assert.ok(stageAt > 0 && stageAt < routes, 'TalkStage must be rendered before (outside) <Routes>')
  assert.match(app, /<Route path="\/" element=\{null\} \/>/)
  // 要素の種類を変えるとアンマウントされるので、Talk かどうかで role と id だけを切り替える。
  assert.match(talk, /role=\{isTalk \? 'main' : undefined\} id=\{isTalk \? 'main-content' : undefined\}/)
  assert.match(talk, /data-page=\{page\}/)
  assert.match(css, /\.talk-page\.stage-root \{ position: fixed; inset: 0;/)
})

test('Talk conversation, draft, scene and costume state are owned by the persistent stage, not by a route', () => {
  assert.match(talk, /export function TalkStage/)
  assert.match(talk, /useState<TalkMode>\('intro'\)/)
  assert.match(talk, /const \[input, setInput\] = useState\(''\)/)
  assert.match(talk, /const \[stageScene, setStageScene\] = useState<Scene>/)
  assert.match(app, /useCostumeState\(\)/)
  assert.match(app, /<CostumeContext\.Provider value=\{costumeState\}>/)
})

test('every page has its own camera and character composition, Talk keeps its two layouts', () => {
  for (const page of ['profile', 'voice', 'activities', 'goods', 'other']) {
    assert.match(css, new RegExp(`\\.stage-root\\[data-page='${page}'\\] \\{ --cam: [^;]+; --fig: [^;]+; \\}`))
  }
  assert.match(css, /\.talk-page-away \.street-camera \{ transform: var\(--cam, none\); \}/)
  assert.match(talk, /talk-page-\$\{isTalk \? mode : 'away'\}/)
  const design = read('../src/pages/TalkDesign.css')
  assert.match(design, /\.talk-page-conversation \.street-camera \{ transform: translate\(-2\.4%, -\.5%\) scale\(1\.06\); \}/)
})

test('a menu change flashes the page heading for about one second, never on first load or with reduced motion', () => {
  assert.match(app, /const FLASH_MS = 1000/)
  assert.match(app, /if \(key !== shownKey\)/)
  assert.match(app, /prefers-reduced-motion: reduce\)'\)\.matches \? null/)
  assert.match(app, /className="page-flash" aria-hidden="true"/)
  assert.match(app, /aria-live="polite"/)
  assert.match(css, /animation: page-flash 1000ms/)
  assert.match(css, /@media \(prefers-reduced-motion: reduce\) \{ \.page-flash \{ display: none; \} \}/)
  for (const [en, ja] of [['PROFILE', 'プロフィール'], ['VOICE', 'ボイス'], ['ACTIVITIES', '活動'], ['GOODS', 'グッズ'], ['TALK', 'ももかと話す']]) {
    assert.match(stage, new RegExp(`en: '${en}', ja: '${ja}'`))
  }
})

test('three costumes share one face position; only the chosen one is fetched, then cross-fades in place', () => {
  for (const file of ['momoka-neutral.webp', 'momoka-d1.webp', 'momoka-c2.webp']) {
    assert.ok(existsSync(new URL(`../src/assets/${file}`, import.meta.url)), file)
  }
  assert.match(costumes, /id: 'r1', code: 'R1', label: '基本'/)
  assert.match(costumes, /id: 'd1', code: 'D1', label: '私服'/)
  assert.match(costumes, /id: 'c2', code: 'C2', label: 'カフェ'/)
  assert.match(costumes, /tapioca: true \}/)
  assert.equal((costumes.match(/tapioca: false/g) ?? []).length, 2)
  // 初回は R1 だけ。ほかはボタンで先読みしてから切り替える。
  assert.match(stage, /useState<CostumeId\[\]>\(\['r1'\]\)/)
  assert.match(stage, /image\.decode\(\)/)
  assert.match(talk, /loaded\.includes\(item\.id\)/)
  // 同じ立ち絵の上で、新しい層を重ねきってから古い層を消す。
  assert.match(css, /\[data-costume-id\]\[data-active\] \{ transition: opacity 420ms ease; \}/)
  assert.match(css, /\[data-costume-id\] \{ transition: opacity 260ms ease 420ms; \}/)
  // タピオカは R1 だけ。
  assert.match(talk, /outfit\.tapioca && \(preference === 'tapioca'/)
})

test('Profile offers three small costume buttons with pressed state', () => {
  assert.match(profile, /role="group" aria-label="衣装を選ぶ"/)
  assert.match(profile, /aria-pressed=\{costume === item\.id\}/)
  assert.match(profile, /onClick=\{\(\) => chooseCostume\(item\.id\)\}/)
  assert.match(css, /\.costume-options \{[^}]*background: var\(--tab-glass\)/)
})

test('scene gestures stay on Talk; other pages keep scrolling and reading instead', () => {
  assert.match(talk, /if \(pageRef\.current !== 'talk'\) return\n\s+if \(busy/)
  assert.match(talk, /function wheel\(event: WheelEvent\) \{\n\s+if \(pageRef\.current !== 'talk'\) return/)
  assert.match(talk, /\{isTalk && <div className="scene-picker"/)
})

test('content pages sit on the stage with thin lines and only a light paper veil', () => {
  for (const page of ['profile', 'voice', 'activities', 'goods']) {
    assert.match(profile + read('../src/pages/CatalogPages.tsx'), new RegExp(`className="content-page stage-page[^"]*${page}-page"`))
  }
  assert.match(css, /\.stage-page::before \{[^}]*position: fixed;[^}]*background: var\(--veil, none\);/s)
  assert.doesNotMatch(css, /\.stage-sheet \{[^}]*backdrop-filter/s)
})
