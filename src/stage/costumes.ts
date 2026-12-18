import momokaNeutral from '../assets/momoka-neutral.webp'
import momokaD1 from '../assets/momoka-d1.webp'
import momokaC2 from '../assets/momoka-c2.webp'

// 衣装は「基本R1・私服D1・カフェC2」の3種（キャラクター設定_正本.mdの仮決定）。
// 3枚とも1024×1536の透過WebPで、顔の位置は momoka-neutral.webp とピクセル単位で一致させてある
// （D1・C2は生成後に顔の範囲を元画像の画素へ置き換え済み）。そのため、まばたき・半目・笑顔の重ね絵は全衣装で共通に使える。
// overlays: false にすると、その衣装では目と口の重ね絵を出さない（顔の位置が合わない衣装を追加する時のための切替）。
// tapioca: タピオカを飲む絵（momoka-tapioca.webp）があるのは基本R1だけ。ほかの衣装では飲まない。
export type CostumeId = 'r1' | 'd1' | 'c2'
export type Costume = { id: CostumeId; code: string; label: string; description: string; src: string; overlays: boolean; tapioca: boolean }

export const costumes: Costume[] = [
  { id: 'r1', code: 'R1', label: '基本', description: '深緑のスウェットとブラウンのプリーツスカート', src: momokaNeutral, overlays: true, tapioca: true },
  { id: 'd1', code: 'D1', label: '私服', description: 'オートミール色のカーディガンとデニムのロングスカート', src: momokaD1, overlays: true, tapioca: false },
  { id: 'c2', code: 'C2', label: 'カフェ', description: '白いブラウスとミルクティー色のエプロン', src: momokaC2, overlays: true, tapioca: false },
]

export const costumeById = Object.fromEntries(costumes.map(costume => [costume.id, costume])) as Record<CostumeId, Costume>
