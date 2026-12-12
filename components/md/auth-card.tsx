"use client"

import "./auth-card.css"

import { ChevronLeft } from "lucide-react"
import Link from "next/link"
import { useEffect } from "react"

import { useToast } from "@/components/md/toast"

/**
 * The sign-in pages (owner reference 2026-12-12): grey page, one white card.
 * Left half: an inset gradient panel with the name and a headline (hidden on
 * narrow windows). Right half: the asterisk mark and the page's own content.
 * Status screens (`center`) show their icon instead of the asterisk.
 */
export function AuthCard(props: { wide?: boolean; center?: boolean; foot?: React.ReactNode; children: React.ReactNode }) {
  return (
    <div className="am sa" data-look="light">
      <div className="auth">
        <div className="sa-card">
          <div className="sa-art">
            <ArtFilter />
            <div className="sa-brand"><span className="sa-mark">M</span>MasterDB</div>
            <div className="sa-pitch">
              <p>You can easily</p>
              <p className="sa-head">Keep every list clean, consented and ready.</p>
            </div>
          </div>
          <div className="sa-side">
            <div className={`auth-card ${props.wide ? "wide" : ""} ${props.center ? "auth-center" : ""}`}>
              {!props.center && <AuthStar />}
              {props.children}
              {props.foot && <p className="auth-foot">{props.foot}</p>}
            </div>
          </div>
        </div>
      </div>
    </div>
  )
}

/**
 * The warp for the panel's gradient (auth-card.css, `.sa-art::before`): low-frequency noise pushes the blurred
 * colours a little out of place, so the light reads as real rather than as flat circles. Static, so the browser
 * draws it once per size.
 */
function ArtFilter() {
  return (
    <svg className="sa-filters" width="0" height="0" aria-hidden="true" focusable="false">
      <filter id="sa-warp" x="-20%" y="-20%" width="140%" height="140%" colorInterpolationFilters="sRGB">
        <feTurbulence type="fractalNoise" baseFrequency="0.0035 0.0065" numOctaves="2" seed="11" result="noise" />
        <feDisplacementMap in="SourceGraphic" in2="noise" scale="110" xChannelSelector="R" yChannelSelector="G" />
      </filter>
    </svg>
  )
}

/** The orange six-arm mark above the title. */
function AuthStar() {
  return (
    <svg className="sa-star" viewBox="0 0 24 24" aria-hidden="true">
      <path d="M12 2v20M3.34 7l17.32 10M3.34 17 20.66 7" />
    </svg>
  )
}

export function BackToLogin() {
  return <Link className="go-back" href="/login"><ChevronLeft />Go back</Link>
}

/**
 * Sign-in errors show as a toast at the bottom centre, not as a card above
 * the form. `error` is the error object, so the same message after a new
 * failed try shows again; `text` is what the toast says (null = no toast).
 * `until` makes it a live countdown ("{time}" in the text).
 */
export function useErrorToast(error: unknown, text: string | null, until?: number) {
  const toast = useToast()
  useEffect(() => {
    if (error && text) toast(text, "bad", { until })
  }, [error, text, until, toast])
}
