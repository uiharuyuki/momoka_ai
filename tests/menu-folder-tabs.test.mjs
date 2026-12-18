import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { test } from 'node:test'

const app = readFileSync(new URL('../src/App.css', import.meta.url), 'utf8')
const design = readFileSync(new URL('../src/pages/TalkDesign.css', import.meta.url), 'utf8')

test('menu uses the same paper fill and line colours as the composer', () => {
  assert.match(app, /--tab-paper:\s*#fff7f2/)
  assert.match(app, /--tab-line:\s*#d99bad/)
  assert.match(design, /--scene-paper:\s*#fff7f2/)
  assert.match(design, /--scene-line:\s*#d99bad/)
})

test('desktop tabs hang from the top edge: flat top, rounded bottom, current tab longer', () => {
  assert.match(design, /border-top:\s*0;\s*border-radius:\s*0 0 14px 14px/)
  assert.match(design, /a\[aria-current="page"\]\s*\{\s*padding-bottom:\s*24px/)
})

test('phone menu is a hanging MENU tab that drops a paper sheet from the top edge', () => {
  assert.match(app, /\.mobile-menu\s*\{[^}]*inset:\s*0 0 auto 0/s)
  assert.match(app, /translateY\(-102%\)/)
  assert.doesNotMatch(app, /--closed-frame/)
})

test('old pink bar menu styling is gone', () => {
  assert.doesNotMatch(design, /--menu-fill|--menu-ink/)
  assert.doesNotMatch(app, /--menu-fill|--menu-size/)
})
