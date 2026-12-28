import { useEffect, useRef, useState, useSyncExternalStore, type ReactNode } from 'react'

/* One switch for all movement. It starts from the system setting and can be changed with the button in the top bar.
   CSS reads it from <html data-motion>, so nothing moves when it is off. */
const root = document.documentElement
const quiet = () => typeof matchMedia === 'function' && matchMedia('(prefers-reduced-motion: reduce)').matches
let saved: string | null = null
try { saved = localStorage.getItem('motion') } catch { /* storage can be blocked */ }
root.dataset.motion = saved ?? (quiet() ? 'off' : 'on')

export function setMotion(on: boolean) {
  root.dataset.motion = on ? 'on' : 'off'
  try { localStorage.setItem('motion', root.dataset.motion) } catch { /* then it lasts until the page is closed */ }
  window.dispatchEvent(new Event('motionchange'))
}
export const useMotion = () => useSyncExternalStore((f) => { window.addEventListener('motionchange', f); return () => window.removeEventListener('motionchange', f) }, () => root.dataset.motion === 'on')

/** Holds the animations inside it until it is on screen. */
export function Show({ children, className = '', as: Tag = 'div' }: { children: ReactNode; className?: string; as?: 'div' | 'section' | 'li' }) {
  const ref = useRef<HTMLElement>(null)
  const [go, setGo] = useState(!('IntersectionObserver' in window))
  useEffect(() => {
    if (go || !ref.current) return
    const eye = new IntersectionObserver(([e]) => { if (e.isIntersecting) { setGo(true); eye.disconnect() } }, { rootMargin: '0px 0px -12% 0px' })
    eye.observe(ref.current)
    return () => eye.disconnect()
  }, [go])
  return <Tag ref={ref as never} className={`show ${go ? 'go' : ''} ${className}`}>{children}</Tag>
}
