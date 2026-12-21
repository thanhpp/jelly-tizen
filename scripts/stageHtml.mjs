// The packaged index.html: the TV loads it from file://, where Chrome refuses module scripts, so the
// SystemJS script tags must carry neither nomodule nor crossorigin, and Samsung's webapis.js loads first.
export const WEBAPIS_TAG = '<script src="$WEBAPIS/webapis/webapis.js"></script>'

export const normalizeIndexHtml = (html) => {
  if (!html.includes('<head>')) throw new Error('index.html has no <head>')
  if (!/vite-legacy-entry/.test(html)) throw new Error('index.html has no SystemJS entry')
  const plain = html.replace(/<script\b[^>]*>/g, (tag) => tag.replace(/ (crossorigin|nomodule)(="[^"]*")?(?=[\s>])/g, ''))
  return plain.replace('<head>', `<head>\n    ${WEBAPIS_TAG}`)
}
