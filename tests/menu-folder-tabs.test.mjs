import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { test } from 'node:test'

const app = readFileSync(new URL('../src/App.css', import.meta.url), 'utf8')
const design = readFileSync(new URL('../src/pages/TalkDesign.css', import.meta.url), 'utf8')

test('menu is frosted glass without a dark accent fill', () => {
  assert.match(app, /--tab-glass:\s*rgb\(255 248 250 \/ 58%\)/)
  assert.match(design, /backdrop-filter:\s*blur\(10px\)/)
  assert.doesNotMatch(app + design, /--tab-accent/)
})

test('desktop tabs hang from the top edge: flat top, rounded bottom, current tab longer', () => {
  assert.match(design, /border-top:\s*0;\s*border-radius:\s*0 0 13px 13px/)
  assert.match(design, /a\[aria-current="page"\]\s*\{\s*padding-bottom:\s*24px/)
})

test('phone menu is a hanging MENU tab that drops a glass sheet from the top edge', () => {
  assert.match(app, /\.mobile-menu\s*\{[^}]*inset:\s*0 0 auto 0/s)
  assert.match(app, /translateY\(-102%\)/)
  assert.doesNotMatch(app, /--closed-frame/)
})

test('old pink bar menu styling is gone', () => {
  assert.doesNotMatch(design, /--menu-fill|--menu-ink/)
  assert.doesNotMatch(app, /--menu-fill|--menu-size/)
})

test('the old pink underline on the current tab is switched off', () => {
  assert.match(design, /\.navigation a\.active::after \{ content: none; \}/)
})

test('Talk no longer shows the side logo labels; other pages keep the header logo', () => {
  assert.match(design, /\.site-shell-talk:has\(\.talk-page\) \.site-header \.logo-placeholder \{ display: none; \}/)
  assert.doesNotMatch(design, /talk-label-reveal|--label-inset/)
})
