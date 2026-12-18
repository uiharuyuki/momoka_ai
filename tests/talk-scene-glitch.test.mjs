import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { test } from 'node:test'

const talk = readFileSync(new URL('../src/pages/TalkPage.tsx', import.meta.url), 'utf8')
const css = readFileSync(new URL('../src/pages/TalkDesign.css', import.meta.url), 'utf8')

test('topic words choose a scene and a change runs the glitch swap', () => {
  assert.match(talk, /function sceneFor/)
  assert.match(talk, /switchScene\(normalized\)/)
  assert.match(talk, /runGlitch\(\(\) => setStageScene/)
  assert.match(talk, /data-glitch=\{glitching/)
})

test('glitch only touches background and character, and respects reduced motion', () => {
  assert.match(css, /prefers-reduced-motion: no-preference\)\s*\{[^@]*\.talk-page\[data-glitch\] \.street-camera/)
  assert.doesNotMatch(css, /\[data-glitch\][^{]*(message-form|conversation-panel|intro-composer)/)
  assert.match(talk, /prefers-reduced-motion: reduce[\s\S]{0,60}swap\(\)/)
})

test('placeholder scene images are temporary (Picsum)', () => {
  assert.match(talk, /picsum\.photos/)
  assert.doesNotMatch(talk, /scene-tag/)
})

test('scenes can also be switched by hand through the same glitch entry', () => {
  assert.match(talk, /function changeScene/)
  assert.match(talk, /onClick=\{\(\) => changeScene\(id\)\}/)
  assert.match(talk, /aria-label="場面を選ぶ"/)
})

test('manual gestures: tap the character, swipe or drag sideways, horizontal wheel — never over controls', () => {
  assert.match(talk, /function stepScene/)
  assert.match(talk, /addEventListener\('pointerup', up\)/)
  assert.match(talk, /addEventListener\('wheel', wheel/)
  assert.match(talk, /closest\(blocked\)/)
  assert.match(talk, /\.conversation-panel, \.intro-composer, \.scene-picker, \.hero-topics/)
  assert.match(css, /\.talk-page \{ touch-action: pan-y pinch-zoom; \}/)
})

test('swipe and drag move the background with the finger and show the next scene before settling', () => {
  assert.match(talk, /className="scene-peek"/)
  assert.match(talk, /function commit\(side: Side\)/)
  assert.match(talk, /flushSync\(\(\) => setStageScene/)
  assert.match(talk, /setPointerCapture/)
  assert.match(css, /\.scene-peek\[data-side='prev'\]/)
})
