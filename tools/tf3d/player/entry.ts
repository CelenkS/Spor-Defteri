// Spor Defteri için oynatıcı paketi: TalktoFit web oynatıcısı (MIT) + three.js (MIT), tek ES modülü.
export { ExercisePlayer } from './index'
export type { Mistake, PlayerOptions } from './index'

/** WebGL bağlamını hemen bırakır (iOS Safari'de bağlam sayısı sınırlı). */
export function releaseCanvas(canvas: HTMLCanvasElement) {
  const gl = (canvas.getContext('webgl2') || canvas.getContext('webgl')) as WebGLRenderingContext | null
  gl?.getExtension('WEBGL_lose_context')?.loseContext()
}
