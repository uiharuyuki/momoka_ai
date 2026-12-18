import { Link } from 'react-router-dom'
import { costumeById, costumes } from '../stage/costumes'
import { useCostume } from '../stage/stage'

// 基本情報は「キャラクター設定_正本.md」に確定・仮決定として書かれている値だけを使う。書かれていないもの、
// 公開してよいか判断を保留したもの（誕生日の日付）は「未設定」のまま。
const profileFacts = [
  { label: '誕生日', value: '未設定' },
  { label: '身長', value: '未設定' },
  { label: '好きなもの', value: 'ミルクティー・焼き菓子・小さな勝負ごと・新メニューを考えること' },
  { label: '活動テーマ', value: '質問回答型の雑談・お悩み相談を兼ねた雑談・作業配信（作品内の設定）' },
]

// 衣装ボタン。押すと、ステージの同じ立ち絵がその場で別の衣装へクロスフェードする（他のページ・Talkでも続く）。
function CostumePicker() {
  const { costume, pending, chooseCostume, prefetchCostume } = useCostume()
  return (
    <div className="costume-picker" role="group" aria-label="衣装を選ぶ" aria-describedby="costume-current">
      <span className="costume-picker-label" aria-hidden="true">OUTFIT</span>
      <div className="costume-options">
      {costumes.map(item => (
        <button key={item.id} type="button" aria-pressed={costume === item.id} aria-busy={pending === item.id ? true : undefined}
          onPointerEnter={() => prefetchCostume(item.id)} onFocus={() => prefetchCostume(item.id)}
          onClick={() => chooseCostume(item.id)}>
          <span className="costume-code" aria-hidden="true">{item.code}</span>{item.label}
        </button>
      ))}
      </div>
      <p id="costume-current" className="costume-current">{costumeById[costume].code} / {costumeById[costume].description}</p>
    </div>
  )
}

export function ProfilePage() {
  return (
    <main id="main-content" className="content-page stage-page profile-page">
      <div className="stage-sheet">
        <section className="profile-hero" aria-labelledby="profile-name">
          <header className="profile-identity">
            <p className="profile-kicker"><span className="stage-index">02</span>AI VTUBER</p>
            <h1 id="profile-name">小鳥遊ももか</h1>
            <p className="profile-romanized">MOMOKA TAKANASHI</p>
          </header>

          <CostumePicker />

          <div className="profile-intro-copy">
            <p className="profile-tagline">少し、話していく？</p>
            <p className="profile-summary">Webサイトであなたと話す、ひとりのAI VTuber。ここでは人柄や活動テーマを、短い言葉で紹介します。</p>
            <div className="profile-actions">
              <Link className="button-link profile-primary-action" to="/">ももかと話す</Link>
              <Link className="button-link" to="/voice">声を聴く</Link>
            </div>
            <div className="profile-socials" aria-label="外部アカウント（未設定）">
              <button type="button" disabled aria-label="XのURLは未設定">X</button>
              <button type="button" disabled aria-label="YouTubeのURLは未設定">YT</button>
            </div>
          </div>
        </section>

        <dl className="profile-facts" aria-label="基本情報">
          {profileFacts.map((fact) => <div key={fact.label} data-unset={fact.value === '未設定' ? '' : undefined}><dt>{fact.label}</dt><dd>{fact.value}</dd></div>)}
        </dl>

        <section className="profile-about" aria-labelledby="profile-about-title">
          <div className="profile-section-heading">
            <span>ABOUT MOMOKA</span>
            <h2 id="profile-about-title">ももかについて</h2>
          </div>
          <div className="profile-about-copy">
            <p>性格、好きなこと、話し方を、設定表ではなく一続きの紹介文として伝えるエリアです。正式なプロフィール文はキャラクター設定の確定後に差し替えます。</p>
            <div className="profile-tags" aria-label="プロフィール要素（仮）"><span>PERSONALITY</span><span>LIKES</span><span>STYLE</span></div>
          </div>
        </section>

        <section className="profile-ai-section" aria-labelledby="profile-ai-title">
          <div className="profile-section-heading">
            <span>AI IDENTITY</span>
            <h2 id="profile-ai-title">AIとしての特徴</h2>
          </div>
          <div className="profile-ai-grid">
            <article><span>01</span><h3>会話できる</h3><p>Talkページで、テキストを通じてキャラクターと話せます。</p></article>
            <article><span>02</span><h3>設定に基づく</h3><p>公開設定をもとに、キャラクターらしい返答を目指します。</p></article>
            <article><span>03</span><h3>セッション限定</h3><p>会話履歴はページ内だけで保持し、再読み込みでリセットします。</p></article>
          </div>
        </section>

        <section className="profile-related" aria-labelledby="profile-related-title">
          <div><span>MEET MOMOKA</span><h2 id="profile-related-title">もっと知る</h2></div>
          <nav aria-label="関連ページ">
            <Link to="/">Talk <span>会話する →</span></Link>
            <Link to="/voice">Voice <span>声を聴く →</span></Link>
            <Link to="/activities">Activities <span>活動を見る →</span></Link>
          </nav>
        </section>

        <p className="profile-credits">ILLUSTRATOR / LIVE2D CREDITS：未設定</p>
      </div>
    </main>
  )
}

export { ActivitiesPage, VoicePage, GoodsPage } from './CatalogPages'

export function NotFoundPage() {
  return (
    <main id="main-content" className="content-page stage-page notfound-page">
      <div className="stage-sheet">
        <div className="page-heading"><p className="stage-label">ERROR / 404</p><h1>ページが見つかりません</h1></div>
        <p className="back-to-talk"><Link to="/">Talkへ戻る</Link></p>
      </div>
    </main>
  )
}
