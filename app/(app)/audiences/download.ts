/** Starts a file download through the site (the session cookie goes along). */
export function download(href: string) {
  const a = document.createElement("a")
  a.href = href
  a.download = ""
  document.body.appendChild(a)
  a.click()
  a.remove()
}
