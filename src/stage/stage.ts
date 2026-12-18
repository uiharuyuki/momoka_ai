import { createContext, useCallback, useContext, useRef, useState } from 'react'
import { costumeById, type CostumeId } from './costumes'

// ステージ（背景のカメラ・ももかの立ち絵）は、ルーターの外側に1つだけ置き、ページを移動してもアンマウントしない。
// どのページを表示しているかは URL から決める。ページごとの構図（カメラの寄せ方・ももかの位置と大きさ）は
// ステージの data-page 属性に対する CSS（src/stage/Stage.css）で決める。
export type StagePage = 'talk' | 'profile' | 'voice' | 'activities' | 'goods' | 'other'

export function pageFor(pathname: string): StagePage {
  switch (pathname) {
    case '/': return 'talk'
    case '/profile': return 'profile'
    case '/voice': return 'voice'
    case '/activities': return 'activities'
    case '/goods': return 'goods'
    default: return 'other'
  }
}

// ページを切り替えた時に一瞬大きく出す見出し（英字／日本語）。
// index はメニューの並び（Talk / Profile / Activities / Voice / Goods）の番号。
export const pageTitles: Record<StagePage, { en: string; ja: string; label: string; index: string }> = {
  talk: { en: 'TALK', ja: 'ももかと話す', label: 'Talk', index: '01' },
  profile: { en: 'PROFILE', ja: 'プロフィール', label: 'Profile', index: '02' },
  activities: { en: 'ACTIVITIES', ja: '活動', label: 'Activities', index: '03' },
  voice: { en: 'VOICE', ja: 'ボイス', label: 'Voice', index: '04' },
  goods: { en: 'GOODS', ja: 'グッズ', label: 'Goods', index: '05' },
  other: { en: 'NOT FOUND', ja: 'ページが見つかりません', label: 'Not found', index: '--' },
}

export type CostumeState = {
  costume: CostumeId
  loaded: CostumeId[]
  pending: CostumeId | null
  chooseCostume: (id: CostumeId) => void
  prefetchCostume: (id: CostumeId) => void
}

// 衣装の状態はここ1か所で持つ。初回は基本R1だけを読み込み、ほかの衣装はボタンを押した（または指を乗せた）時に先読みして、
// 読み込めてから切り替える。切替の見た目（同じ立ち絵のクロスフェード）はステージ側で行う。
export function useCostumeState(): CostumeState {
  const [costume, setCostume] = useState<CostumeId>('r1')
  const [loaded, setLoaded] = useState<CostumeId[]>(['r1'])
  const [pending, setPending] = useState<CostumeId | null>(null)
  const requests = useRef(new Map<CostumeId, Promise<void>>())
  const latest = useRef<CostumeId>('r1')

  const load = useCallback((id: CostumeId) => {
    if (id === 'r1') return Promise.resolve()
    let request = requests.current.get(id)
    if (!request) {
      const image = new Image()
      image.src = costumeById[id].src
      request = image.decode().catch(() => new Promise<void>((resolve, reject) => {
        if (image.complete && image.naturalWidth) resolve()
        else { image.onload = () => resolve(); image.onerror = reject }
      })).then(() => setLoaded(previous => previous.includes(id) ? previous : [...previous, id]))
      request.catch(() => requests.current.delete(id))
      requests.current.set(id, request)
    }
    return request
  }, [])

  const chooseCostume = useCallback((id: CostumeId) => {
    latest.current = id
    setPending(id)
    load(id).then(() => {
      // 新しい衣装の層を透明のまま1フレーム描いてから切り替える（クロスフェードを確実に動かすため）。
      requestAnimationFrame(() => requestAnimationFrame(() => {
        if (latest.current !== id) return
        setCostume(id)
        setPending(null)
      }))
    }, () => {
      // 読み込めなかった時は切り替えない（今の衣装のまま）。
      if (latest.current === id) setPending(null)
    })
  }, [load])

  const prefetchCostume = useCallback((id: CostumeId) => { void load(id).catch(() => undefined) }, [load])

  return { costume, loaded, pending, chooseCostume, prefetchCostume }
}

export const CostumeContext = createContext<CostumeState | null>(null)

export function useCostume() {
  const value = useContext(CostumeContext)
  if (!value) throw new Error('CostumeContext is missing')
  return value
}
