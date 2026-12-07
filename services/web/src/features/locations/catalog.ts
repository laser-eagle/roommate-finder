const base = '/locations/2026-11-18.0'
const limit = 10
type Entry = [key: string, id: string, label: string, rank: number, country: string]
interface Manifest { pages: string[]; countries: Record<string, string>; states: Record<string, string> }
export interface Suggestion { id: string; label: string }

const special: Record<string, string> = { ł: 'l', ø: 'o', ß: 'ss', æ: 'ae', œ: 'oe', đ: 'd', ð: 'd' }
export function fold(value: string) {
  return value.toLowerCase().replace(/[łøßæœđð]/g, c => special[c]).normalize('NFKD')
    .replace(/\p{M}/gu, '').trim().replace(/\s+/g, ' ')
}

// The app and catalog share an origin. Cache in-flight reads as well as recent pages.
const cache = new Map<string, Promise<unknown>>()
function read<T>(file: string): Promise<T> {
  const cached = cache.get(file)
  if (cached) return cached as Promise<T>
  const request = fetch(`${base}/${file}`, { signal: AbortSignal.timeout(10000) }).then(async response => {
    if (!response.ok || !response.body) throw new Error('Could not load location data')
    if (!file.endsWith('.gz')) return response.json()
    // Some static hosts send Content-Encoding: gzip, which fetch decodes automatically.
    const bytes = new Uint8Array(await response.arrayBuffer())
    if (bytes[0] !== 0x1f || bytes[1] !== 0x8b) return JSON.parse(new TextDecoder().decode(bytes))
    const decoded = new Blob([bytes]).stream().pipeThrough(new DecompressionStream('gzip'))
    return new Response(decoded).json()
  })
  cache.set(file, request)
  if (cache.size > 20) cache.delete(cache.keys().next().value!)
  request.catch(() => { if (cache.get(file) === request) cache.delete(file) })
  return request
}

function pageFor(pages: string[], key: string) {
  let low = 0
  let high = pages.length
  while (low + 1 < high) {
    const mid = Math.floor((low + high) / 2)
    if (pages[mid] <= key) low = mid
    else high = mid
  }
  return low
}

async function cityRows(key: string, qualifiers: string[], { pages, countries, states }: Manifest) {
  const page = pageFor(pages, key)
  let rows: Entry[]
  if (!qualifiers.length && pages[page + 1]?.startsWith(key)) {
    const top = await read<Record<string, Entry[]>>(`prefixes-${key.codePointAt(0)! % 32}.gz`)
    rows = top[key] ?? []
  } else {
    const entries = await read<Entry[]>(`cities-${page}.gz`)
    rows = entries.filter(([name, , label, , country]) => {
      if (!qualifiers.length) return name.startsWith(key)
      if (name !== key) return false
      const region = fold(label).split(/\s*,\s*/).slice(1)
      const stateCode = region.at(-1)?.toUpperCase() ?? ''
      const aliases = country === 'GB' ? ['united kingdom'] : country === 'US'
        ? ['united states of america', fold(states?.[stateCode] ?? '')] : []
      const terms = [...region, fold(countries[country]), country.toLowerCase(), ...aliases]
      return qualifiers.every(q => terms.some(term => term.startsWith(q)))
    })
    rows.sort((a, b) => Number(b[0] === key) - Number(a[0] === key) || b[3] - a[3] || a[2].localeCompare(b[2]))
  }
  return rows
}

export async function findCities(query: string): Promise<Suggestion[]> {
  const text = fold(query)
  if (!text) return []
  const manifest = await read<Manifest>('catalog.json')
  // A comma can belong to the actual city name or introduce a region qualifier.
  const rows = [...await cityRows(text, [], manifest)]
  for (const comma of [...text.matchAll(/,/g)].reverse()) {
    const key = text.slice(0, comma.index).trim()
    const qualifiers = text.slice(comma.index + 1).split(',').map(part => part.trim()).filter(Boolean)
    if (key) rows.push(...await cityRows(key, qualifiers, manifest))
  }
  const unique = new Map<string, Suggestion>()
  for (const [, id, label] of rows) {
    unique.set(id, { id, label })
    if (unique.size === limit) break
  }
  return [...unique.values()]
}

export async function resolveCity(label: string) {
  const matches = (await findCities(label)).filter(city => fold(city.label) === fold(label))
  if (matches.length === 1) return matches[0].id
  const key = fold(label)
  if (!key || key.includes(',')) return undefined
  const { pages } = await read<Manifest>('catalog.json')
  const entries = await read<Entry[]>(`cities-${pageFor(pages, key)}.gz`)
  const exact = entries.filter(([name]) => name === key)
  return exact.length === 1 ? exact[0][1] : undefined
}

export async function findNeighborhoods(cityId: string, query: string, excluded: string[]): Promise<Suggestion[]> {
  const bucket = parseInt(cityId.slice(0, 2), 16)
  const groups = await read<Record<string, (string | [string, string])[]>>(`neighborhoods-${bucket}.gz`)
  const typed = fold(query)
  const used = new Set(excluded.map(fold))
  const names = new Map<string, string>()
  for (const entry of groups[cityId] ?? []) {
    const [name, alias] = typeof entry === 'string' ? [entry, entry] : entry
    const key = fold(name)
    if (!used.has(key) && (key.startsWith(typed) || fold(alias).startsWith(typed))) names.set(key, name)
  }
  return [...names].sort(([a], [b]) => Number(b === typed) - Number(a === typed) || a.localeCompare(b))
    .slice(0, limit).map(([id, label]) => ({ id, label }))
}

// Locate the neighborhood at the caret so earlier and later selections survive a replacement.
export function neighborhoodToken(value: string, caret: number) {
  const fields: { start: number; end: number; name: string }[] = []
  let quoted = false
  let startIndex = 0
  for (let i = 0; i <= value.length; i++) {
    if (value[i] === '"') quoted = !quoted
    if (i === value.length || (value[i] === ',' && !quoted)) {
      const name = value.slice(startIndex, i).trim().replace(/^"|"$/g, '').replace(/""/g, '"')
      fields.push({ start: startIndex, end: i, name })
      startIndex = i + 1
    }
  }
  const current = fields.find(field => caret <= field.end) ?? fields[fields.length - 1]
  const { start, end } = current
  const before = value.slice(0, start)
  const after = value.slice(end)
  return {
    query: current.name,
    excluded: fields.filter(field => field !== current && field.name).map(field => field.name),
    replace(name: string) {
      const token = /[",]/.test(name) ? '"' + name.replace(/"/g, '""') + '"' : name
      const replacement = before + (start ? ' ' : '') + token
      return { value: replacement + after, caret: replacement.length }
    },
  }
}
