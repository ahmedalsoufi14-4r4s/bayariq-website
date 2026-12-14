// A small read-only client for the DataSpace API. Version 1 only reads: it can send GET
// requests and nothing else (there is no way to pass another method).
//   - the key is sent the way mapping.api.auth says (a header of its own, Bearer, or Basic);
//   - each request gives up after timeoutMs, and is tried again up to `retries` times when the
//     network fails or the API answers 408, 429 or 5xx (after 1 s, 2 s, 4 s…, at most 30 s, or
//     what its Retry-After header asks);
//   - requests are spaced so there are never more than requestsPerSecond;
//   - getAll() follows the pages (page number, offset or cursor) until the last one.
// The key is never printed: error messages carry the status and the path only, and anything that
// looks like the key is blanked out of them anyway. client.test.js tests it with a stand-in fetch.
import { readField } from './mapItems.js'

export class ApiError extends Error {
  constructor(message, status = null) {
    super(message)
    this.name = 'ApiError'
    this.status = status
  }
}

const RETRY_STATUSES = new Set([408, 429, 500, 502, 503, 504])
const MAX_WAIT_MS = 30_000
// A safety stop: no catalogue has more pages than this; a paging mistake must not loop forever.
const MAX_PAGES = 5000

const wait = (ms) => new Promise((done) => setTimeout(done, ms))

// The headers that carry the key, by the auth style.
export function authHeaders({ auth, headerName, key }) {
  if (auth === 'bearer') return { Authorization: `Bearer ${key}` }
  if (auth === 'basic') {
    return { Authorization: `Basic ${Buffer.from(key).toString('base64')}` }
  }
  if (auth === 'header') return { [headerName]: key }
  throw new ApiError(`Unknown auth style "${auth}" in mapping.js`)
}

// How long to wait before try number `attempt` (1, 2, 3…): Retry-After when the API says, else
// 1 s, 2 s, 4 s… (at most 30 s).
export function retryDelay(attempt, retryAfter = null) {
  const seconds = Number(retryAfter)
  if (retryAfter !== null && Number.isFinite(seconds) && seconds >= 0) {
    return Math.min(seconds * 1000, MAX_WAIT_MS)
  }
  return Math.min(1000 * 2 ** (attempt - 1), MAX_WAIT_MS)
}

// options: { baseUrl, key, auth, headerName, timeoutMs, retries, requestsPerSecond }, plus for the
// tests a stand-in fetch, sleep and clock.
export function createApiClient(options) {
  const {
    baseUrl,
    key,
    timeoutMs = 15000,
    retries = 3,
    requestsPerSecond = 2,
    fetch: fetchImpl = globalThis.fetch,
    sleep = wait,
    now = Date.now,
  } = options
  if (!baseUrl || !key) {
    throw new ApiError('The API base URL or key is missing (.env.secret)')
  }
  const root = baseUrl.replace(/\/+$/, '')
  const headers = { Accept: 'application/json', ...authHeaders(options) }
  const gap = 1000 / requestsPerSecond
  let lastRequestAt = -Infinity

  // Never let the key reach a message, whatever the API or the network put in it.
  const hide = (message) => String(message).split(key).join('***')

  async function keepToRateLimit() {
    const waitMs = lastRequestAt + gap - now()
    if (waitMs > 0) await sleep(waitMs)
    lastRequestAt = now()
  }

  // One GET with its tries. Gives the parsed JSON.
  async function get(path, query = {}) {
    const url = new URL(`${root}${path.startsWith('/') ? path : `/${path}`}`)
    for (const [name, value] of Object.entries(query)) {
      if (value !== undefined && value !== null) {
        url.searchParams.set(name, String(value))
      }
    }
    for (let attempt = 0; ; attempt += 1) {
      await keepToRateLimit()
      let response
      try {
        response = await fetchImpl(url, {
          method: 'GET',
          headers,
          signal: AbortSignal.timeout(timeoutMs),
        })
      } catch (error) {
        if (attempt < retries) {
          await sleep(retryDelay(attempt + 1))
          continue
        }
        throw new ApiError(
          hide(`No answer from the API for ${url.pathname}: ${error.message}`),
        )
      }
      if (response.ok) {
        try {
          return await response.json()
        } catch {
          throw new ApiError(`The API's answer for ${url.pathname} is not JSON`)
        }
      }
      if (RETRY_STATUSES.has(response.status) && attempt < retries) {
        await sleep(
          retryDelay(attempt + 1, response.headers.get('retry-after')),
        )
        continue
      }
      const hint =
        response.status === 401 || response.status === 403
          ? ' (check the key, the auth style in mapping.js, and whether our IP must be allowed)'
          : ''
      throw new ApiError(
        hide(`The API answered ${response.status} for ${url.pathname}${hint}`),
        response.status,
      )
    }
  }

  // Every record of an endpoint (mapping.api.items), page after page. extraQuery is added to
  // each request (the "changed since" time).
  async function getAll(endpoint, extraQuery = {}) {
    const {
      path,
      query = {},
      itemsAt = '',
      paging = { style: 'none' },
    } = endpoint
    const listOf = (answer) => {
      const list = itemsAt ? readField(answer, itemsAt) : answer
      if (!Array.isArray(list)) {
        throw new ApiError(
          `The API's answer for ${path} has no list at "${itemsAt || '(the answer itself)'}" (mapping.js, itemsAt)`,
        )
      }
      return list
    }
    const base = { ...query, ...extraQuery }
    const records = []

    if (paging.style === 'none') return listOf(await get(path, base))

    let page = paging.firstPage ?? 1
    let offset = 0
    let cursor = null
    for (let count = 0; count < MAX_PAGES; count += 1) {
      const pageQuery = { ...base }
      if (paging.style === 'page') {
        pageQuery[paging.pageParam] = page
        pageQuery[paging.sizeParam] = paging.size
      } else if (paging.style === 'offset') {
        pageQuery[paging.offsetParam] = offset
        pageQuery[paging.limitParam] = paging.size
      } else if (paging.style === 'cursor') {
        if (cursor !== null) pageQuery[paging.cursorParam] = cursor
      } else {
        throw new ApiError(
          `Unknown paging style "${paging.style}" in mapping.js`,
        )
      }
      const answer = await get(path, pageQuery)
      const list = listOf(answer)
      records.push(...list)
      if (paging.style === 'cursor') {
        cursor = readField(answer, paging.nextAt) ?? null
        if (cursor === null || cursor === '' || list.length === 0)
          return records
      } else {
        // A page shorter than the page size is the last one.
        if (list.length < paging.size) return records
        page += 1
        offset += list.length
      }
    }
    throw new ApiError(
      `Stopped after ${MAX_PAGES} pages of ${path}: check the paging in mapping.js`,
    )
  }

  return { get, getAll }
}
