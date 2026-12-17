import { useEffect, useState } from 'react'
import { formatCountdown, msUntilReset } from '../lib/daily'
import { useI18n } from '../lib/i18n'

export function Countdown() {
  const { t } = useI18n()
  const [ms, setMs] = useState(() => msUntilReset())
  useEffect(() => {
    const id = window.setInterval(() => setMs(msUntilReset()), 1000)
    return () => window.clearInterval(id)
  }, [])
  return (
    <div className="dd-countdown">
      <span className="dd-label">{t('nextIn')}</span>
      <span className="dd-countdown__time">{formatCountdown(ms)}</span>
      <span className="dd-countdown__tz dd-subtle">{t('resetNote')}</span>
    </div>
  )
}
