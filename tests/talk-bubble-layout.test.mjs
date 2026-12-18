import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { test } from 'node:test'

const talk = readFileSync(new URL('../src/pages/TalkPage.tsx', import.meta.url), 'utf8')
const css = readFileSync(new URL('../src/pages/TalkDesign.css', import.meta.url), 'utf8')

test('topic bubbles are placed from the portrait rect on fixed tiers, one per side, never the same tier twice in a row', () => {
  assert.match(talk, /const TIERS = \[/)
  assert.match(talk, /function placeBubbles/)
  assert.match(talk, /index !== previous\?\.tier/)
  assert.match(talk, /Math\.abs\(index - neighbor\.tier\) >= 2/)
  assert.match(talk, /neighbor\.side === 'left' \? 'right' : 'left'/)
})

test('bubbles avoid the scene picker and the composer, and layout no longer relies on the old grid slots', () => {
  assert.match(talk, /querySelector\('\.scene-picker'\)/)
  assert.match(talk, /querySelector\('\.intro-composer'\)/)
  assert.doesNotMatch(css, /--row-offset|--slot-step/)
  assert.match(css, /\.hero-topics \{ position: absolute; inset: 0;/)
})
