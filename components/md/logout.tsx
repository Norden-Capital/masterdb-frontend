"use client"

import { useId, useRef, useState } from "react"

import { useSession } from "@/components/md/session"
import {
  AlertDialog, AlertDialogCancel, AlertDialogContent, AlertDialogDescription, AlertDialogFooter, AlertDialogHeader, AlertDialogTitle,
} from "@/components/ui/alert-dialog"
import { Button } from "@/components/ui/button"

/**
 * "Log out?" (the AtlasWings back office confirm): one section with the
 * question, one sentence and the buttons. Cancel gets the first focus, so
 * Enter or a stray tap never logs out. While it runs the dialog stays open
 * with "Logging out…" until the login page shows.
 */
export function LogoutDialog({ open, onOpenChange }: { open: boolean; onOpenChange: (open: boolean) => void }) {
  const { logout } = useSession()
  const [pending, setPending] = useState(false)
  const cancelRef = useRef<HTMLButtonElement>(null)
  return (
    <AlertDialog open={open} onOpenChange={(next) => { if (!pending) onOpenChange(next) }}>
      <AlertDialogContent size="sm" initialFocus={cancelRef} className="md-confirm">
        <AlertDialogHeader className="place-items-start text-left">
          <AlertDialogTitle>Log out?</AlertDialogTitle>
          <AlertDialogDescription className="text-left">You need your password and a two-factor code to log in again.</AlertDialogDescription>
        </AlertDialogHeader>
        <AlertDialogFooter>
          <AlertDialogCancel ref={cancelRef} disabled={pending}>Cancel</AlertDialogCancel>
          <Button className="bg-destructive text-white hover:bg-destructive/90" disabled={pending}
            onClick={() => { setPending(true); void logout() }}>
            {pending ? "Logging out…" : "Log out"}
          </Button>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  )
}

/**
 * Log out icon of the AtlasWings back office: a straight door (soft) and a
 * full arrow, cut apart. Same two tones as the other rail icons.
 */
export function LogoutIcon({ className }: { className?: string }) {
  const gap = `md-logout-gap-${useId().replace(/:/g, "")}`
  const arrow = "M7.4 10.6h7.35V7.45c0-.67.8-1 1.28-.54l5.1 4.55c.31.29.31.79 0 1.08l-5.1 4.55c-.48.46-1.28.13-1.28-.54V13.4H7.4a1.4 1.4 0 0 1 0-2.8Z"
  return (
    <svg viewBox="0 0 24 24" width={24} height={24} fill="currentColor" aria-hidden="true" className={className}>
      <mask id={gap} maskUnits="userSpaceOnUse" x="0" y="0" width="24" height="24">
        <rect width="24" height="24" fill="white" />
        <path d={arrow} fill="black" stroke="black" strokeWidth="2.5" strokeLinejoin="round" />
      </mask>
      <rect opacity={0.4} x="2.75" y="2.75" width="12" height="18.5" rx="3" mask={`url(#${gap})`} />
      <path d={arrow} />
    </svg>
  )
}
