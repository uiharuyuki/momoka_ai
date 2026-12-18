import { useEffect, useLayoutEffect, useState } from 'react'
import { Route, Routes, useLocation } from 'react-router-dom'
import { Footer, Header, InformationDialog, type InfoTopic } from './components/Wireframe'
import { navigation } from './navigation'
import { ActivitiesPage, GoodsPage, NotFoundPage, ProfilePage, VoicePage } from './pages/ContentPages'
import { TalkStage, type PortraitMode } from './pages/TalkPage'
import { CostumeContext, pageFor, pageTitles, useCostumeState, type StagePage } from './stage/stage'
import './App.css'
import './pages/TalkDesign.css'
import './stage/Stage.css'

const FLASH_MS = 1000

// ページを切り替えた時に一瞬だけ大きく出す見出し。飾りなので読み上げからは外し、現在のページは aria-live で伝える。
function PageFlash({ page }: { page: StagePage }) {
  const title = pageTitles[page]
  return (
    <div className="page-flash" aria-hidden="true" data-page={page}>
      <span className="page-flash-index">{title.index} / 05</span>
      <span className="page-flash-en">{title.en}</span>
      <span className="page-flash-ja">{title.ja}</span>
    </div>
  )
}

function App() {
  const [info, setInfo] = useState<InfoTopic | 'サイト情報' | null>(null)
  const [portraitMode, setPortraitMode] = useState<PortraitMode>(() => {
    try {
      const saved = localStorage.getItem('momoka-portrait-mode')
      return saved === 'neutral' || saved === 'tapioca' ? saved : 'auto'
    } catch {
      return 'auto'
    }
  })
  function choosePortrait(value: PortraitMode) {
    setPortraitMode(value)
    try { localStorage.setItem('momoka-portrait-mode', value) } catch { /* Keep the choice for this visit. */ }
  }
  const costumeState = useCostumeState()
  const { pathname, key } = useLocation()
  const page = pageFor(pathname)
  const isTalk = page === 'talk'
  const [flash, setFlash] = useState<{ key: string; page: StagePage } | null>(null)
  const [announcement, setAnnouncement] = useState('')
  const [shownKey, setShownKey] = useState(key)

  useLayoutEffect(() => {
    document.body.classList.toggle('talk-is-open', isTalk)
    const title = navigation.find((item) => item.path === pathname)?.label ?? 'Not found'
    document.title = `${title} | 小鳥遊ももか ワイヤーフレーム`
    document.getElementById('root')?.scrollTo(0, 0)
    window.scrollTo(0, 0)
    return () => document.body.classList.remove('talk-is-open')
  }, [isTalk, pathname])

  // 2回目以降のページ移動（メニュー・リンク・戻る／進む）で、見出しを一瞬出して読み上げにも伝える。
  // 最初に開いた時（URLを直接開いた時を含む）は出さない。動きを減らす設定では見出しを出さず、本文だけを出す。
  if (key !== shownKey) {
    setShownKey(key)
    const title = pageTitles[page]
    setAnnouncement(`${title.label}（${title.ja}）を表示しました`)
    setFlash(window.matchMedia('(prefers-reduced-motion: reduce)').matches ? null : { key, page })
  }
  useEffect(() => {
    if (!flash) return
    const timer = window.setTimeout(() => setFlash(null), FLASH_MS + 150)
    return () => window.clearTimeout(timer)
  }, [flash])

  return (
    <CostumeContext.Provider value={costumeState}>
      <div className={`site-shell site-stage ${isTalk ? 'site-shell-talk' : ''}`} data-page={page} data-flash={flash ? '' : undefined}>
        <a className="skip-link" href="#main-content" onClick={(event) => {
          event.preventDefault()
          const main = document.getElementById('main-content')
          if (!main) return
          if (!main.hasAttribute('tabindex')) main.setAttribute('tabindex', '-1')
          main.focus()
        }}>本文へ移動</a>
        <Header onInfo={() => setInfo('サイト情報')} />
        {/* ステージ（背景とももか）はルーターの外側に1つだけ。ルートが変わってもアンマウントしない。 */}
        <TalkStage portraitMode={portraitMode} page={page} />
        {flash && <PageFlash key={flash.key} page={flash.page} />}
        <p className="visually-hidden" aria-live="polite" aria-atomic="true">{announcement}</p>
        <Routes>
          <Route path="/" element={null} />
          <Route path="/profile" element={<ProfilePage />} />
          <Route path="/activities" element={<ActivitiesPage />} />
          <Route path="/voice" element={<VoicePage />} />
          <Route path="/goods" element={<GoodsPage />} />
          <Route path="*" element={<NotFoundPage />} />
        </Routes>
        <Footer onInfo={setInfo} />
        {info && <InformationDialog topic={info} choose={setInfo} close={() => setInfo(null)}
          portraitMode={portraitMode} choosePortrait={choosePortrait} />}
      </div>
    </CostumeContext.Provider>
  )
}

export default App
