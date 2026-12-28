// Public API location only. All secret handling stays at the extraction service.
export function extractionURL(origin: string | undefined) {
  if (!origin) return null
  try {
    const url = new URL(origin)
    if (url.protocol !== 'https:' || url.origin !== origin.replace(/\/$/, '')) return null
    return url.origin + '/api/v1/extract'
  } catch {
    return null
  }
}
