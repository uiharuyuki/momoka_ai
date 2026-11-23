import { useEffect, useRef, useState } from 'react'
import modelUrl from './IMG5038_v3.draco.glb?url'
import viewerUrl from './model-viewer.mjs?url'
import poster from './front.webp'
import './OutfitViewer.css'

const orbit = (deg: number) => `${deg}deg 88deg 102%`
const views = [[0, '正面'], [90, '横顔'], [180, '後ろ姿']] as const

type Viewer = HTMLElement & { cameraOrbit: string; jumpCameraToGoal(): void }
export function OutfitViewer() {
  const mount = useRef<HTMLDivElement>(null)
  const model = useRef<Viewer | null>(null)
  const [state, setState] = useState<'loading' | 'ready' | 'error'>('loading')
  useEffect(() => {
    const host = mount.current
    if (!host) return
    let active = true
    const el = document.createElement('model-viewer') as Viewer
    const fail = () => { if (active) setState('error') }
    const ready = () => { if (active) setState('ready') }
    el.addEventListener('error', fail); el.addEventListener('load', ready)
    void import(/* @vite-ignore */ viewerUrl).then(() => {
      if (!active) return
      for (const [key, val] of Object.entries({ src: modelUrl, alt: '銀紫のボブと白いケープの試作モデル', 'camera-controls': '', 'disable-zoom': '', 'disable-pan': '', 'camera-orbit': orbit(0), 'min-camera-orbit':'auto 88deg auto', 'max-camera-orbit':'auto 88deg auto', 'touch-action':'pan-y', 'interaction-prompt':'none', 'environment-image':'neutral', loading:'eager' })) el.setAttribute(key, val)
      host.append(el); model.current = el
    }).catch(fail)
    return () => { active = false; el.removeEventListener('error', fail); el.removeEventListener('load', ready); el.remove(); model.current = null }
  }, [])
  return <section className="profile-visual outfit-card" aria-labelledby="outfit-title" data-state={state}>
    <header className="outfit-head"><div><small>WARDROBE / 01</small><h2 id="outfit-title">衣装を眺める</h2></div><span>3D 試着室</span></header>
    <div className="outfit-stage">
      {state !== 'ready' && <img className="outfit-poster" src={poster} alt="白いケープを着た試作モデルの正面" />}
      <div className="outfit-canvas" ref={mount} hidden={state === 'error'} />
    </div>
    <div className="outfit-foot"><strong>白いケープ</strong><p>検証用モデル IMG5038 · ももか本人ではありません</p>
      <div className="outfit-views" role="group" aria-label="見る角度を選ぶ">{views.map(([angle, label]) => <button key={angle} type="button" disabled={state !== 'ready'} onClick={() => { const el = model.current; if (el) { el.cameraOrbit = orbit(angle); if (matchMedia('(prefers-reduced-motion: reduce)').matches) el.jumpCameraToGoal() } }}>{label}</button>)}</div>
      <p role="status">{state === 'ready' ? '左右にドラッグして回転' : state === 'loading' ? '3Dを読み込み中…' : '3Dを表示できないため、正面の画像を表示しています。'}</p>
    </div>
  </section>
}
