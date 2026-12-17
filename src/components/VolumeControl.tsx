import { useRef, type CSSProperties } from 'react'
import { useI18n } from '../lib/i18n'
import { DEFAULT_VOLUME, useVolume } from '../lib/volume'
import { IconVoice } from './icons'

/** Mute button + volume slider (uses the Voice mode's slider styles). */
export function VolumeControl({ className }: { className?: string }) {
  const { lang } = useI18n()
  const [volume, setVolume] = useVolume()
  const lastAudible = useRef(volume > 0 ? volume : DEFAULT_VOLUME)
  const muted = volume === 0
  const change = (v: number) => {
    if (v > 0) lastAudible.current = v
    setVolume(v)
  }
  const label = lang === 'ru' ? (muted ? 'Включить звук' : 'Выключить звук') : muted ? 'Unmute' : 'Mute'
  return (
    <div className={`dd-voice-volume${className ? ` ${className}` : ''}`}>
      <button
        type="button"
        className="dd-btn dd-btn--ghost dd-btn--icon dd-btn--sm"
        onClick={() => change(muted ? lastAudible.current : 0)}
        aria-pressed={muted}
        aria-label={label}
        title={label}
      >
        {muted ? <IconMutedSmall /> : <IconVoice size={18} />}
      </button>
      <input
        type="range"
        className="dd-voice-range"
        min={0}
        max={100}
        step={5}
        value={Math.round(volume * 100)}
        onChange={(e) => change(Number(e.target.value) / 100)}
        aria-label={lang === 'ru' ? 'Громкость' : 'Volume'}
        aria-valuetext={`${Math.round(volume * 100)}%`}
        style={{ '--val': `${Math.round(volume * 100)}%` } as CSSProperties}
      />
    </div>
  )
}

function IconMutedSmall() {
  return (
    <svg width={18} height={18} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={1.8} strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <path d="M4 9.5v5h3.5L12 18.5v-13L7.5 9.5H4Z" />
      <path d="m16 9.5 5 5M21 9.5l-5 5" />
    </svg>
  )
}
