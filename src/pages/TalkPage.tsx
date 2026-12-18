import { useEffect, useLayoutEffect, useRef, useState } from 'react'
import { flushSync } from 'react-dom'
import type { FormEvent } from 'react'
import momokaNeutral from '../assets/momoka-neutral.webp'
import momokaTapioca from '../assets/momoka-tapioca.webp'
import eyesHalf from '../assets/momoka-eyes-half.webp'
import eyesClosed from '../assets/momoka-eyes-closed.webp'
import mouthSmile from '../assets/momoka-mouth-smile.webp'
import sendArrow from '../assets/send-arrow.svg'
import { costumeById, costumes } from '../stage/costumes'
import { useCostume, type StagePage } from '../stage/stage'

type Message = { id: number; role: 'character' | 'user'; text: string }
type TalkMode = 'intro' | 'conversation'
export type PortraitMode = 'auto' | 'neutral' | 'tapioca'
type EyeState = 'open' | 'half' | 'closed'

const neutralReply = 'デモ用の固定返信だよ。今日は商店街を歩いていたよ。'
const tapiocaReply = 'デモ用の固定返信だよ。今日はタピオカミルクティーにしたよ。'
const INPUT_LIMIT = 100
function countInput(text: string) { return Array.from(text.trim()).length }

// 場面切替の仮実装: 話題から場面を決め、切替時にグリッチを挟む。
// 街は既存の背景、ほかは仮の背景画像（Picsum）。正式な背景ができたら差し替える。
type SceneId = 'street' | 'cafe' | 'room'
type Scene = { id: SceneId; url: string | null }
const sceneLabels: Record<SceneId, string> = { street: '街', cafe: 'カフェ', room: '自室' }
function sceneFor(text: string): SceneId | null {
  if (/紅茶|お菓子|カフェ|飲み物|タピオカ/.test(text)) return 'cafe'
  if (/休日|休みの日|気分転換|楽しみ/.test(text)) return 'street'
  if (/自己紹介|名字|読み方|活動/.test(text)) return 'room'
  return null
}
function placeholderUrl(id: SceneId) {
  return `https://picsum.photos/seed/${id}-${Math.random().toString(36).slice(2, 8)}/1600/900`
}
const SCENE_ORDER: SceneId[] = ['street', 'cafe', 'room']
const SWIPE_LIMIT = .2 // スワイプ・ドラッグで背景が動く量（画面幅に対する割合）。ここに届くと切り替わる。
const GLITCH_SWAP_MS = 240
const GLITCH_END_MS = 520

const topics = [
  { label: '好きな紅茶', question: 'ももかはどんな紅茶が好き？' },
  { label: '普段の活動', question: 'ももかは普段どんな活動をしているの？' },
  { label: '自己紹介', question: 'ももかの自己紹介を聞かせて。' },
  { label: '好きなお菓子', question: '紅茶に合わせるなら、どんなお菓子が好き？' },
  { label: '休日の過ごし方', question: 'ももかは休みの日に何をして過ごすの？' },
  { label: '名前の読み方', question: 'ももかの名字はどう読むの？' },
  { label: 'カフェの一杯', question: '今日の気分に合う飲み物を選んでくれる？' },
  { label: '最近の楽しみ', question: 'ももかが最近楽しみにしていることは何？' },
  { label: '気分転換', question: 'ももかはひと息つきたいとき、何をしているの？' },
]

type Side = 'left' | 'right'
type Bubble = { topic: typeof topics[number]; side: Side; tier: number; jitter: number }

// 吹き出しの置き場所は「人物の絵に対する比率」で決める（顔・髪を避ける安全線）。
// fy: 吹き出しの中心の高さ、left/right: 吹き出しの人物側の端（絵の幅に対する位置）。
// 規則: 左右に1つずつ（入らない画面では同じ側）、高さは顔の高さから胸の高さまでの5段に絞り、同じ段を続けて使わない。
// ランダムなのは「どの段か」と、人物から外へ離す小さなずれだけ。
const TIERS = [
  { fy: .20, left: .28, right: .87 },
  { fy: .27, left: .28, right: .87 },
  { fy: .34, left: .27, right: .86 },
  { fy: .41, left: .24, right: .85 },
  { fy: .48, left: .21, right: .86 },
]

function sample<T>(pool: T[]) {
  return pool[Math.floor(Math.random() * pool.length)]
}

function drawBubble(neighbor?: Bubble, previous?: Bubble): Bubble {
  const topic = sample(topics.filter(item => item !== previous?.topic && item !== neighbor?.topic))
  const side: Side = neighbor ? (neighbor.side === 'left' ? 'right' : 'left') : sample<Side>(['left', 'right'])
  const tiers = TIERS.map((_, index) => index).filter(index =>
    index !== previous?.tier && (!neighbor || Math.abs(index - neighbor.tier) >= 2))
  return { topic, side, tier: sample(tiers), jitter: Math.random() * .03 }
}

function BubbleOutline({ shape }: { shape: string }) {
  const outline = useRef<SVGSVGElement>(null)
  useLayoutEffect(() => {
    const svg = outline.current
    const button = svg?.parentElement
    const stage = button?.closest('.character-stage')
    const portrait = stage?.querySelector('.momoka-portrait')
    const path = svg?.querySelector('path')
    if (!button || !stage || !portrait || !path) return

    const aim = () => {
      const body = button.getBoundingClientRect()
      const art = portrait.getBoundingClientRect()
      // Both portraits share the same mouth anchor on their transparent canvas.
      const mouthX = art.left + art.width * .68
      const mouthY = art.top + art.height * .295
      const edge = mouthX < body.left + body.width / 2 ? body.left : body.right
      const dy = mouthY - (body.top + body.height / 2)
      const dx = Math.abs(mouthX - edge)
      const reach = Math.min(14, body.height / 4)
      const halfBase = reach * .56
      const slope = Math.max(-halfBase, Math.min(halfBase, reach * dy / Math.max(1, dx)))
      const mid = body.height / 2 + slope * .3
      const tip = mid + slope
      const r = Math.min(16, body.height / 2 - 11)
      const w = body.width - .5
      const h = body.height - .5
      // Draw the tail into the same perimeter as the body for a seamless join.
      path.setAttribute('d', [
        `M ${r} .5 H ${w-r} Q ${w} .5 ${w} ${r} V ${h-r} Q ${w} ${h} ${w-r} ${h}`,
        `H ${r} Q .5 ${h} .5 ${h-r} V ${mid + halfBase}`,
        `L ${-reach} ${tip} L .5 ${mid - halfBase}`,
        `V ${r} Q .5 .5 ${r} .5 Z`,
      ].join(' '))
    }
    aim()
    const observer = new ResizeObserver(aim)
    observer.observe(button)
    observer.observe(portrait)
    observer.observe(stage)
    // 他のページから戻った時、ももかは CSS の transform で動いてくる（大きさの変化として検知されない）。動き終わったら向け直す。
    stage.addEventListener('transitionend', aim)
    return () => { observer.disconnect(); stage.removeEventListener('transitionend', aim) }
  }, [shape])
  return <svg className="bubble-outline" ref={outline} aria-hidden="true"><path /></svg>
}

const TAIL = 14
const EDGE_GAP = 8

function placeBubbles(container: HTMLElement, buttons: HTMLElement[], bubbles: Bubble[]) {
  const stage = container.closest('.character-stage')
  const portrait = stage?.querySelector('.momoka-portrait')
  if (!portrait) return
  const box = container.getBoundingClientRect()
  const art = portrait.getBoundingClientRect()
  const composer = document.querySelector('.intro-composer')?.getBoundingClientRect()
  const minTop = box.top + 56
  const maxBottom = (composer ? composer.top : box.bottom) - 12
  // 場面ボタンも避ける（先に置いたものとして扱う）。
  const picker = document.querySelector('.scene-picker')?.getBoundingClientRect()
  const placed: DOMRect[] = picker ? [picker] : []
  buttons.forEach((button, index) => {
    const bubble = bubbles[index]
    const w = button.offsetWidth
    const h = button.offsetHeight
    const xFor = (tierIndex: number, side: Side) => side === 'left'
      ? art.left + art.width * (TIERS[tierIndex].left - bubble.jitter) - TAIL - w
      : art.left + art.width * (TIERS[tierIndex].right + bubble.jitter) + TAIL
    const fits = (x: number) => x >= box.left + EDGE_GAP && x + w <= box.right - EDGE_GAP
    // 画面に収まる（段・側）の組を、希望に近い順に探す。狭い画面では顔側へはみ出さない段へ寄る。
    const other: Side = bubble.side === 'left' ? 'right' : 'left'
    const order = TIERS.map((_, tierIndex) => tierIndex).sort((a, b) => Math.abs(a - bubble.tier) - Math.abs(b - bubble.tier))
    // どこにも収まらない極小画面は、右側の顔に近い段へ寄せ、画面端で止める（はみ出しは数px）。
    let tierIndex = Math.min(bubble.tier, 2)
    let side: Side = 'right'
    let x = xFor(tierIndex, side)
    search: for (const candidate of order) {
      for (const candidateSide of [bubble.side, other]) {
        const candidateX = xFor(candidate, candidateSide)
        if (fits(candidateX)) { tierIndex = candidate; side = candidateSide; x = candidateX; break search }
      }
    }
    x = Math.max(box.left + EDGE_GAP, Math.min(box.right - EDGE_GAP - w, x))
    const tier = TIERS[tierIndex]
    let y = art.top + art.height * tier.fy - h / 2
    y = Math.max(minTop, Math.min(maxBottom - h, y))
    // 先に置いたもの（別の吹き出し・場面ボタン）と重なる時は、いちばん近い空きへずらす。
    const clashes = (top: number) => placed.some(other =>
      x < other.right + EDGE_GAP && x + w > other.left - EDGE_GAP &&
      top < other.bottom + EDGE_GAP && top + h > other.top - EDGE_GAP)
    if (clashes(y)) {
      const origin = y
      const spots = placed.flatMap(other => [other.bottom + EDGE_GAP, other.top - EDGE_GAP - h])
        .filter(top => top >= minTop && top + h <= maxBottom)
        .sort((a, b) => Math.abs(a - origin) - Math.abs(b - origin))
      y = spots.find(top => !clashes(top)) ?? y
    }
    placed.push(new DOMRect(x, y, w, h))
    button.style.left = `${x - box.left}px`
    button.style.top = `${y - box.top}px`
    button.dataset.side = side
  })
}

function TopicSuggestions({ onChoose }: { onChoose: (question: string) => void }) {
  const [visible, setVisible] = useState(() => {
    const first = drawBubble()
    return [first, drawBubble(first)]
  })
  const container = useRef<HTMLDivElement>(null)

  function cycle(index: number) {
    setVisible(current => current.map((bubble, i) =>
      i === index ? drawBubble(current[1 - index], bubble) : bubble))
  }

  useLayoutEffect(() => {
    const element = container.current
    const stage = element?.closest('.character-stage')
    const portrait = stage?.querySelector('.momoka-portrait')
    if (!element || !stage || !portrait) return
    const run = () => placeBubbles(element, [...element.querySelectorAll<HTMLElement>('.hero-topic')], visible)
    run()
    const observer = new ResizeObserver(run)
    observer.observe(element)
    observer.observe(portrait)
    element.querySelectorAll('.hero-topic').forEach(button => observer.observe(button))
    if (portrait instanceof HTMLImageElement && !portrait.complete) portrait.addEventListener('load', run, { once: true })
    // 他のページから戻った直後は、ももかがまだ動いている。動き終わったら置き直す。
    stage.addEventListener('transitionend', run)
    return () => { observer.disconnect(); stage.removeEventListener('transitionend', run) }
  }, [visible])

  return (
    <div className="hero-topics" ref={container} role="group" aria-label="質問の候補">
      {visible.map(({ topic, side, tier }, index) => (
        <button key={index} className="hero-topic" type="button" onClick={() => onChoose(topic.question)}
          data-side={side}
          onAnimationIteration={() => cycle(index)}>
          <BubbleOutline shape={`${side}-${tier}`} />{topic.label}
        </button>
      ))}
    </div>
  )
}

// ステージ全体（背景のカメラ・場面・ももかの立ち絵）と、Talkの会話を1つの部品で持つ。
// App のルーターの外側に1つだけ置き、ページを移動してもアンマウントしない。だから会話・入力途中の文字・場面・衣装は
// 他のページへ行って戻っても残る。Talk 以外のページでは、会話の部品（話題の吹き出し・入力欄・会話パネル・場面ボタン）は出さず、
// ステージは背景として読み上げから外す（aria-hidden）。ページごとの構図は data-page 属性に対する CSS（src/stage/Stage.css）で決める。
export function TalkStage({ portraitMode: preference, page }: { portraitMode: PortraitMode; page: StagePage }) {
  const isTalk = page === 'talk'
  const pageRef = useRef(page)
  useLayoutEffect(() => { pageRef.current = page }, [page])
  const { costume, loaded } = useCostume()
  const outfit = costumeById[costume]
  const costumeRef = useRef(outfit)
  useLayoutEffect(() => { costumeRef.current = outfit }, [outfit])
  const [mode, setMode] = useState<TalkMode>('intro')
  const [messages, setMessages] = useState<Message[]>([])
  const [input, setInput] = useState('')
  const [replyPending, setReplyPending] = useState(false)
  const [eyeState, setEyeState] = useState<EyeState>('open')
  const [smile, setSmile] = useState(false)
  const [sipping, setSipping] = useState(false)
  const cupImage = useRef<HTMLImageElement>(null)
  // タピオカを飲む絵は基本R1だけにある。ほかの衣装の時は、飲まずに普通の表情のまま。
  const portraitMode = outfit.tapioca && (preference === 'tapioca' || (preference === 'auto' && sipping)) ? 'tapioca' : 'neutral'
  const portraitModeRef = useRef<PortraitMode>(portraitMode)
  useLayoutEffect(() => { portraitModeRef.current = portraitMode }, [portraitMode])
  const scene = useRef<HTMLDivElement>(null)
  const [stageScene, setStageScene] = useState<Scene>({ id: 'street', url: null })
  const [glitching, setGlitching] = useState(false)
  const sceneRef = useRef<SceneId>('street')
  const glitchTimers = useRef<number[]>([])
  const history = useRef<HTMLDivElement>(null)
  const textInput = useRef<HTMLInputElement>(null)
  const composing = useRef(false)
  const nextId = useRef(1)
  const replyTimer = useRef<number | null>(null)
  const smileTimer = useRef<number | null>(null)

  useEffect(() => {
    const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)')
    const timers = new Set<number>()
    let cancelled = false
    let blinkPhase: EyeState = 'open'
    let idleActive = false
    const clearTimers = () => {
      timers.forEach(timer => window.clearTimeout(timer))
      timers.clear()
    }
    const applyEyes = () => setEyeState(blinkPhase === 'open' && idleActive ? 'half' : blinkPhase)
    const neutralize = () => {
      blinkPhase = 'open'
      idleActive = false
      applyEyes()
      if (smileTimer.current !== null) {
        window.clearTimeout(smileTimer.current)
        smileTimer.current = null
      }
      setSmile(false)
      setSipping(false)
    }
    const allowed = () => !cancelled && preference !== 'tapioca' && !document.hidden && !reducedMotion.matches
    const later = (callback: () => void, delay: number) => {
      const timer = window.setTimeout(() => {
        timers.delete(timer)
        if (allowed()) callback()
      }, delay)
      timers.add(timer)
    }
    const scheduleBlink = () => {
      later(() => {
        blinkPhase = 'half'
        applyEyes()
        later(() => { blinkPhase = 'closed'; applyEyes() }, 45)
        later(() => { blinkPhase = 'half'; applyEyes() }, 130)
        later(() => {
          blinkPhase = 'open'
          applyEyes()
          scheduleBlink()
        }, 180)
      }, 4000 + Math.random() * 4000)
    }
    const scheduleIdle = () => {
      later(() => {
        idleActive = true
        applyEyes()
        later(() => {
          idleActive = false
          applyEyes()
          scheduleIdle()
        }, 1000 + Math.random() * 1000)
      }, 20000 + Math.random() * 20000)
    }
    const takeSip = () => {
      if (!cupImage.current?.naturalWidth || smileTimer.current !== null || !costumeRef.current.tapioca) {
        later(takeSip, 3000)
        return
      }
      setSipping(true)
      later(() => {
        setSipping(false)
        later(takeSip, 16000 + Math.random() * 8000)
      }, 3600)
    }
    const sync = () => {
      clearTimers(); neutralize()
      if (allowed()) { scheduleBlink(); scheduleIdle() }
      if (allowed() && preference === 'auto') later(takeSip, 7000)
    }
    document.addEventListener('visibilitychange', sync)
    reducedMotion.addEventListener('change', sync)
    sync()
    return () => {
      cancelled = true
      clearTimers()
      document.removeEventListener('visibilitychange', sync)
      reducedMotion.removeEventListener('change', sync)
    }
  }, [preference])

  useEffect(() => () => {
    if (replyTimer.current !== null) window.clearTimeout(replyTimer.current)
    if (smileTimer.current !== null) window.clearTimeout(smileTimer.current)
  }, [])

  useEffect(() => {
    const stage = scene.current
    if (!stage) return
    const pointerMotion = window.matchMedia('(hover: hover) and (pointer: fine) and (prefers-reduced-motion: no-preference)')
    let frame = 0
    let x = 0
    let y = 0

    function update() {
      frame = 0
      stage?.style.setProperty('--look-x', x.toFixed(3))
      stage?.style.setProperty('--look-y', y.toFixed(3))
    }
    function track(event: PointerEvent) {
      if (!pointerMotion.matches || event.pointerType === 'touch') return
      x = 1 - 2 * event.clientX / window.innerWidth
      y = 1 - 2 * event.clientY / window.innerHeight
      if (!frame) frame = requestAnimationFrame(update)
    }
    function recenter() {
      cancelAnimationFrame(frame)
      x = y = 0
      update()
    }
    stage.addEventListener('pointermove', track, { passive: true })
    stage.addEventListener('pointerleave', recenter)
    window.addEventListener('blur', recenter)
    pointerMotion.addEventListener('change', recenter)
    return () => {
      cancelAnimationFrame(frame)
      stage.removeEventListener('pointermove', track)
      stage.removeEventListener('pointerleave', recenter)
      window.removeEventListener('blur', recenter)
      pointerMotion.removeEventListener('change', recenter)
    }
  }, [])

  // 会話パネルは Talk 以外のページでは出さないので、戻ってきて出し直した時も最新の発言まで送る。
  useEffect(() => {
    const element = history.current
    if (element) element.scrollTop = element.scrollHeight
  }, [messages, isTalk, mode])

  function runGlitch(swap: () => void) {
    glitchTimers.current.forEach(id => window.clearTimeout(id))
    glitchTimers.current = []
    if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) { swap(); return }
    setGlitching(true)
    glitchTimers.current.push(window.setTimeout(swap, GLITCH_SWAP_MS))
    glitchTimers.current.push(window.setTimeout(() => setGlitching(false), GLITCH_END_MS))
  }

  // 仮の背景画像は、切替の前に先読みして貯めておく（スワイプで隣の場面がすぐ見えるように）。使うたびに新しい画像を用意する。
  type PooledImage = { url: string; ready: boolean; onReady?: () => void }
  const pool = useRef<Partial<Record<SceneId, PooledImage>>>({})
  function pooled(id: SceneId): PooledImage | null {
    if (id === 'street') return null
    let entry = pool.current[id]
    if (!entry) {
      const created: PooledImage = { url: placeholderUrl(id), ready: false }
      entry = created
      pool.current[id] = created
      const image = new Image()
      image.onload = () => { created.ready = true; created.onReady?.() }
      image.src = created.url
    }
    return entry
  }
  // 先読みは Talk にいる時だけ（外部の画像サービスへの通信を、場面を切り替えられるページに限る）。
  useEffect(() => {
    if (!isTalk) return
    SCENE_ORDER.filter(id => id !== stageScene.id).forEach(id => pooled(id))
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [stageScene.id, isTalk])

  // 会話の話題からも、場面ボタンからも、同じ入口で切り替える。
  function changeScene(next: SceneId) {
    if (next === sceneRef.current) return
    sceneRef.current = next
    const entry = pooled(next)
    if (!entry) { runGlitch(() => setStageScene({ id: next, url: null })); return }
    const apply = () => {
      if (sceneRef.current !== next) return
      runGlitch(() => { delete pool.current[next]; setStageScene({ id: next, url: entry.url }) })
    }
    if (entry.ready) apply()
    else entry.onReady = apply
  }

  function stepScene(direction: 1 | -1) {
    const index = SCENE_ORDER.indexOf(sceneRef.current)
    changeScene(SCENE_ORDER[(index + direction + SCENE_ORDER.length) % SCENE_ORDER.length])
  }
  const stepSceneRef = useRef(stepScene)
  useLayoutEffect(() => { stepSceneRef.current = stepScene })

  // 手動切替: 立ち絵をタップ＝次の場面（グリッチ）。背景の左右スワイプ／マウスの左右ドラッグ＝背景が指に付いて動き、
  // 隣の場面が少し見えて、離すと続きがアニメーションで切り替わる。横スクロール（トラックパッドの横スワイプ・Shift＋ホイール）は
  // 同じ動きを自動で行う。ボタン類・会話欄の上では働かない。
  useEffect(() => {
    const element = scene.current
    const camera = element?.querySelector<HTMLElement>('.street-camera')
    const peek = element?.querySelector<HTMLElement>('.scene-peek')
    if (!element || !camera || !peek) return
    const blocked = 'button, input, textarea, a, .conversation-panel, .intro-composer, .scene-picker, .hero-topics'
    type Side = 'next' | 'prev'
    type Neighbor = { id: SceneId; entry: PooledImage | null }
    const isReady = (neighbor: Neighbor) => !neighbor.entry || neighbor.entry.ready
    const reduced = () => window.matchMedia('(prefers-reduced-motion: reduce)').matches
    let start: { x: number; y: number; id: number; onCharacter: boolean } | null = null
    let dragging = false
    let busy = false
    let prepared: Record<Side, Neighbor> | null = null
    let shownSide: Side | null = null
    let wheelSum = 0
    let wheelAt = 0

    function make(direction: 1 | -1): Neighbor {
      const id = SCENE_ORDER[(SCENE_ORDER.indexOf(sceneRef.current) + direction + SCENE_ORDER.length) % SCENE_ORDER.length]
      const neighbor: Neighbor = { id, entry: pooled(id) }
      if (neighbor.entry && !neighbor.entry.ready) neighbor.entry.onReady = () => { if (shownSide && prepared?.[shownSide] === neighbor) paintPeek(neighbor) }
      return neighbor
    }
    function paintPeek(neighbor: Neighbor) {
      peek!.style.backgroundImage = neighbor.entry?.ready ? `url("${neighbor.entry.url}")` : ''
    }
    function showPeek(side: Side) {
      if (!prepared) prepared = { next: make(1), prev: make(-1) }
      if (shownSide === side) return
      shownSide = side
      const neighbor = prepared[side]
      peek!.dataset.on = ''
      peek!.dataset.side = side
      peek!.dataset.scene = neighbor.id
      paintPeek(neighbor)
    }
    function hidePeek() {
      camera!.style.transition = ''
      delete peek!.dataset.on
      peek!.style.backgroundImage = ''
      shownSide = null
      prepared = null
    }
    function moveTo(offset: number, animate: boolean) {
      if (animate) void camera!.offsetWidth // 直前の位置から動き出すように、先に位置を確定させる
      camera!.style.transition = animate ? 'translate 320ms cubic-bezier(.2, .8, .2, 1)' : 'none'
      camera!.style.translate = offset ? `${offset}px 0` : ''
    }
    function settle(done: () => void) {
      if (reduced()) { done(); return }
      let finished = false
      const finish = () => { if (finished) return; finished = true; camera!.removeEventListener('transitionend', finish); done() }
      camera!.addEventListener('transitionend', finish)
      window.setTimeout(finish, 420)
    }
    const sleep = (ms: number) => new Promise(resolve => window.setTimeout(resolve, ms))
    async function commit(side: Side) {
      const neighbor = prepared?.[side]
      if (!neighbor) { cancelBack(); return }
      busy = true
      // 画像がまだ届いていなければ、その場で少し待つ（届かなければ元へ戻す）。
      for (let waited = 0; !isReady(neighbor) && waited < 1500; waited += 50) await sleep(50)
      if (!isReady(neighbor)) { cancelBack(); return }
      const width = element!.clientWidth
      moveTo(side === 'next' ? -width : width, !reduced())
      settle(() => {
        sceneRef.current = neighbor.id
        delete pool.current[neighbor.id]
        flushSync(() => setStageScene({ id: neighbor.id, url: neighbor.entry?.url ?? null }))
        moveTo(0, false)
        hidePeek()
        busy = false
      })
    }
    function cancelBack() {
      busy = true
      moveTo(0, !reduced())
      settle(() => { hidePeek(); busy = false })
    }
    function autoSlide(side: Side) {
      if (busy) return
      showPeek(side)
      void commit(side)
    }

    function down(event: PointerEvent) {
      // 場面のジェスチャーは Talk だけ。ほかのページでは本文の操作・スクロールを優先して、意図して無効にする。
      if (pageRef.current !== 'talk') return
      if (busy || !event.isPrimary || (event.pointerType === 'mouse' && event.button !== 0)) return
      if ((event.target as Element).closest(blocked)) return
      const art = element?.querySelector('.momoka-portrait')?.getBoundingClientRect()
      const onCharacter = !!art && event.clientX > art.left + art.width * .3 && event.clientX < art.left + art.width * .8 &&
        event.clientY > art.top + art.height * .08 && event.clientY < art.bottom
      start = { x: event.clientX, y: event.clientY, id: event.pointerId, onCharacter }
    }
    function move(event: PointerEvent) {
      if (!start || event.pointerId !== start.id) return
      const dx = event.clientX - start.x
      const dy = event.clientY - start.y
      if (!dragging) {
        if (Math.abs(dx) < 12 || Math.abs(dx) < Math.abs(dy) * 1.2) return
        dragging = true
        element!.setPointerCapture(event.pointerId)
        element!.classList.add('is-dragging')
        window.getSelection()?.removeAllRanges()
      }
      // 背景は画面幅の20%まで指に付いて動く（隣の場面がその分だけ見える）。20%に届いた時点で、残りを自動で切り替える。
      const limit = element!.clientWidth * SWIPE_LIMIT
      const side: Side = dx < 0 ? 'next' : 'prev'
      showPeek(side)
      if (Math.abs(dx) < limit) { moveTo(dx, false); return }
      moveTo(side === 'next' ? -limit : limit, false)
      start = null
      dragging = false
      element!.classList.remove('is-dragging')
      void commit(side)
    }
    function up(event: PointerEvent) {
      if (!start || event.pointerId !== start.id) return
      const { x, y, onCharacter } = start
      const wasDragging = dragging
      start = null
      dragging = false
      element!.classList.remove('is-dragging')
      const dx = event.clientX - x
      const dy = event.clientY - y
      if (wasDragging) cancelBack()
      else if (Math.hypot(dx, dy) < 10 && onCharacter) stepSceneRef.current(1)
    }
    function cancel() {
      if (!dragging) { start = null; return }
      start = null
      dragging = false
      element!.classList.remove('is-dragging')
      cancelBack()
    }
    function wheel(event: WheelEvent) {
      if (pageRef.current !== 'talk') return
      if ((event.target as Element).closest('.conversation-panel')) return
      if (Math.abs(event.deltaX) <= Math.abs(event.deltaY)) return
      const now = performance.now()
      if (busy || now - wheelAt < 900) { wheelSum = 0; return }
      wheelSum += event.deltaX
      if (Math.abs(wheelSum) >= 60) {
        autoSlide(wheelSum > 0 ? 'next' : 'prev')
        wheelSum = 0
        wheelAt = now
      }
    }
    element.addEventListener('pointerdown', down)
    element.addEventListener('pointermove', move)
    element.addEventListener('pointerup', up)
    element.addEventListener('pointercancel', cancel)
    element.addEventListener('wheel', wheel, { passive: true })
    return () => {
      element.removeEventListener('pointerdown', down)
      element.removeEventListener('pointermove', move)
      element.removeEventListener('pointerup', up)
      element.removeEventListener('pointercancel', cancel)
      element.removeEventListener('wheel', wheel)
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  function switchScene(text: string) {
    const next = sceneFor(text)
    if (next) changeScene(next)
  }

  function submitText(text: string) {
    const normalized = text.trim()
    if (!normalized || countInput(text) > INPUT_LIMIT || composing.current || replyPending) return

    const userId = nextId.current++
    const answerId = nextId.current++
    setMessages((previous) => [...previous, { id: userId, role: 'user', text: normalized }])
    setReplyPending(true)
    setInput('')
    setMode('conversation')
    switchScene(normalized)
    if (replyTimer.current !== null) window.clearTimeout(replyTimer.current)
    replyTimer.current = window.setTimeout(() => {
      const mockReply = portraitModeRef.current === 'tapioca' ? tapiocaReply : neutralReply
      setMessages((previous) => [...previous, { id: answerId, role: 'character', text: mockReply }])
      replyTimer.current = null
      if (portraitModeRef.current === 'neutral' && !document.hidden && !window.matchMedia('(prefers-reduced-motion: reduce)').matches) {
        if (smileTimer.current !== null) window.clearTimeout(smileTimer.current)
        setSmile(true)
        smileTimer.current = window.setTimeout(() => { smileTimer.current = null; setSmile(false) }, 2200)
      }
      setReplyPending(false)
      textInput.current?.focus()
    }, 650)
  }

  function sendMessage(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    submitText(input)
  }

  function chooseTopic(question: string) {
    setInput(previous => {
      if (!previous.trim() || topics.some(topic => topic.question === previous)) return question
      return previous.endsWith(question) ? previous : previous + ' ' + question
    })
    const field = textInput.current
    if (!field) return
    field.focus({ preventScroll: true })
    requestAnimationFrame(() => {
      // 選択範囲があるとき（直後に全選択して入力し直す操作など）は壊さない。
      if (field.selectionStart === field.selectionEnd) field.setSelectionRange(field.value.length, field.value.length)
      field.scrollIntoView({ block: 'center', inline: 'nearest',
        behavior: window.matchMedia('(prefers-reduced-motion: reduce)').matches ? 'instant' : 'smooth' })
    })
  }

  function closeTalk() {
    setMode('intro')
    setEyeState('open')
    setSmile(false)
    if (smileTimer.current !== null) { window.clearTimeout(smileTimer.current); smileTimer.current = null }
  }

  const inputCount = countInput(input)
  const counter = (
    <p id="input-limit" className="wire-note" aria-live="polite">
      {inputCount} / 100文字{inputCount > INPUT_LIMIT && <span className="limit-warning">100文字以内に短くしてね。</span>}
    </p>
  )
  const composer = (
    <>
    <form className="message-form" onSubmit={sendMessage}>
      <label className="visually-hidden" htmlFor="message-input">メッセージ（100文字まで）</label>
      <input ref={textInput} id="message-input" name="message" value={input}
        aria-describedby="input-limit" aria-invalid={countInput(input) > INPUT_LIMIT}
        placeholder="ももかに話しかけてみてね" autoComplete="off"
        onChange={(event) => setInput(event.target.value)}
        onCompositionStart={() => { composing.current = true }}
        onCompositionEnd={() => { composing.current = false }}
        onKeyDown={(event) => {
          if (event.key === 'Enter' && (event.nativeEvent.isComposing || event.keyCode === 229)) event.preventDefault()
        }} />
      <button type="submit" aria-label="送信" disabled={!input.trim() || countInput(input) > INPUT_LIMIT || replyPending}>
        <img className="send-icon" src={sendArrow} alt="" width="24" height="24" />
      </button>
    </form>
    {mode === 'conversation' && counter}
    </>
  )

  // Talk の時だけ、ステージ自体が本文（main）になる。ほかのページでは本文は別の <main> で、ステージは背景。
  // 要素の種類を変えるとアンマウントされるので、div のまま role と id だけを切り替える。
  return (
    <div ref={scene} className={`talk-page stage-root talk-page-${isTalk ? mode : 'away'}`} data-page={page}
      role={isTalk ? 'main' : undefined} id={isTalk ? 'main-content' : undefined} aria-hidden={isTalk ? undefined : true}
      data-glitch={glitching ? 'on' : undefined} data-scene={stageScene.id} data-costume={costume}>
      {isTalk && <h1 className="visually-hidden">Talk</h1>}
      <div className="street-camera" aria-hidden="true">
        <div className="scene-photo" data-on={stageScene.url ? '' : undefined}
          style={stageScene.url ? { backgroundImage: `url("${stageScene.url}")` } : undefined} />
        <div className="scene-peek" />
        <div className="glitch-bars"><i /><i /><i /></div>
      </div>
      {isTalk && <div className="scene-picker" role="group" aria-label="場面を選ぶ" title="ももかをタップ、または背景を左右にスワイプしても切り替えられます">
        {(Object.keys(sceneLabels) as SceneId[]).map(id => (
          <button key={id} type="button" aria-pressed={stageScene.id === id} onClick={() => changeScene(id)}>{sceneLabels[id]}</button>
        ))}
      </div>}

      <section className="character-stage" aria-label="キャラクター表示エリア">
        <div className="portrait-depth">
          <div className="portrait-stack" data-portrait-mode={portraitMode} data-eye-state={eyeState} data-smile={smile}
            data-overlays={outfit.overlays ? undefined : 'off'}>
            <div className="portrait-empty-handed">
              {/* 衣装の切替: 同じ立ち絵の上で、新しい衣装の層をふわっと重ねてから古い層を消す（クロスフェード）。
                  基本R1の絵は位置の基準（吹き出しの配置・テスト）でもあるので、常に置いたまま透明度だけを変える。 */}
              <img className="momoka-portrait" data-costume-id="r1" data-active={costume === 'r1' ? '' : undefined}
                src={momokaNeutral} width="1024" height="1536"
                alt={portraitMode === 'neutral' && costume === 'r1' ? '商店街で振り向く小鳥遊ももか' : ''} fetchPriority="high" />
              {costumes.filter(item => item.id !== 'r1' && loaded.includes(item.id)).map(item => (
                <img key={item.id} className="portrait-layer" data-costume-id={item.id}
                  data-active={costume === item.id ? '' : undefined} src={item.src} width="1024" height="1536"
                  alt={costume === item.id ? `${item.label}衣装（${item.description}）の小鳥遊ももか` : ''} />
              ))}
              <img className="portrait-layer portrait-eyes eyes-half" src={eyesHalf} width="1024" height="1536" alt="" />
              <img className="portrait-layer portrait-eyes eyes-closed" src={eyesClosed} width="1024" height="1536" alt="" />
              <img className="portrait-layer portrait-mouth" src={mouthSmile} width="1024" height="1536" alt="" />
            </div>
            <img ref={cupImage} className="portrait-layer portrait-with-cup" src={momokaTapioca} width="1024" height="1536"
              alt={portraitMode === 'tapioca' ? 'タピオカミルクティーをストローで飲む小鳥遊ももか' : ''} />
          </div>
        </div>
        {isTalk && mode === 'intro' && <TopicSuggestions onChoose={chooseTopic} />}
      </section>

      {!isTalk ? null : mode === 'intro' ? (
        <section className="intro-composer" aria-label="会話を始める" aria-describedby="talk-preview-note">
          {composer}
          <div className="intro-feedback" hidden={!input}>{counter}</div>
          <p className="intro-note" id="talk-preview-note">デザイン確認用 · 固定返信です。実際のAIには送信しません。</p>
          {messages.length > 0 && (
            <button type="button" className="reopen-talk" onClick={() => setMode('conversation')}>会話を開く</button>
          )}
        </section>
      ) : (
        <section className="conversation-panel" aria-labelledby="conversation-title">
          <header className="conversation-heading">
            <div><span className="wire-label">DESIGN PREVIEW · 固定返信</span><h2 id="conversation-title">ももかと話す</h2></div>
            <button type="button" disabled={replyPending} className="reset-talk" aria-label="会話を閉じる（履歴は残ります）" onClick={closeTalk}>閉じる</button>
          </header>
          <div ref={history} className="conversation-log conversation-history" role="log" aria-label="会話履歴" aria-live="polite" aria-relevant="additions" tabIndex={0}>
            {messages.map((message) => (
              <article key={message.id} className={`message message-${message.role}`}>
                <span className="message-avatar" aria-hidden="true" />
                <div className="message-content">
                  <span className="message-author">{message.role === 'user' ? 'あなた' : '小鳥遊ももか（モック）'}</span>
                  <p>{message.text}</p>
                </div>
              </article>
            ))}
            {replyPending && (
              <article className="message message-character message-typing" aria-label="ももかが返信中">
                <span className="message-avatar" aria-hidden="true" />
                <div className="message-content">
                  <span className="message-author">小鳥遊ももか（モック）</span>
                  <p className="typing-dots" aria-hidden="true"><span>•</span><span>•</span><span>•</span></p>
                </div>
              </article>
            )}
          </div>
          {composer}
        </section>
      )}
    </div>
  )
}
