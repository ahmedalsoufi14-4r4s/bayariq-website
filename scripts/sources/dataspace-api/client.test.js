import { describe, expect, it } from 'vitest'
import { ApiError, authHeaders, createApiClient, retryDelay } from './client.js'

const KEY = 'secret-key-123'

// A stand-in fetch: answers in order, and keeps every request it got.
function fakeFetch(answers) {
  const requests = []
  const fetch = async (url, init) => {
    requests.push({ url: new URL(url), init })
    const next = answers.shift()
    if (next instanceof Error) throw next
    return {
      ok: next.status >= 200 && next.status < 300,
      status: next.status,
      headers: new Headers(next.headers ?? {}),
      json: async () => next.body,
    }
  }
  return { fetch, requests }
}

// A clock that only moves when the client waits, and the waits it was asked for.
function fakeTime() {
  let time = 0
  const waits = []
  return {
    now: () => time,
    sleep: async (ms) => {
      waits.push(ms)
      time += ms
    },
    waits,
  }
}

const client = (answers, options = {}) => {
  const { fetch, requests } = fakeFetch(answers)
  const time = fakeTime()
  return {
    api: createApiClient({
      baseUrl: 'https://api.example.test/v1/',
      key: KEY,
      auth: 'header',
      headerName: 'X-API-Key',
      requestsPerSecond: 1000,
      fetch,
      sleep: time.sleep,
      now: time.now,
      ...options,
    }),
    requests,
    time,
  }
}

describe('auth styles', () => {
  it('sends the key the way the mapping says', () => {
    expect(
      authHeaders({ auth: 'header', headerName: 'X-API-Key', key: 'k' }),
    ).toEqual({
      'X-API-Key': 'k',
    })
    expect(authHeaders({ auth: 'bearer', key: 'k' })).toEqual({
      Authorization: 'Bearer k',
    })
    expect(authHeaders({ auth: 'basic', key: 'user:pass' })).toEqual({
      Authorization: `Basic ${Buffer.from('user:pass').toString('base64')}`,
    })
    expect(() => authHeaders({ auth: 'cookie', key: 'k' })).toThrow(ApiError)
  })
})

describe('get', () => {
  it('only ever sends GET, with the key, to the base URL and path', async () => {
    const { api, requests } = client([{ status: 200, body: { ok: 1 } }])
    expect(await api.get('/items', { page: 2, empty: null })).toEqual({ ok: 1 })
    expect(requests[0].init.method).toBe('GET')
    expect(requests[0].init.headers['X-API-Key']).toBe(KEY)
    expect(requests[0].url.href).toBe(
      'https://api.example.test/v1/items?page=2',
    )
  })

  it('tries again after a network error, 429 and 503, waiting longer each time', async () => {
    const { api, time } = client([
      new Error('socket hang up'),
      { status: 429, headers: { 'retry-after': '5' } },
      { status: 503 },
      { status: 200, body: [1] },
    ])
    expect(await api.get('/items')).toEqual([1])
    expect(time.waits).toEqual([1000, 5000, 4000])
  })

  it('gives up after the retries, and never retries a 401', async () => {
    const tooMany = client(
      [{ status: 500 }, { status: 500 }, { status: 500 }],
      { retries: 2 },
    )
    await expect(tooMany.api.get('/items')).rejects.toThrow('answered 500')
    expect(tooMany.requests).toHaveLength(3)

    const refused = client([{ status: 401 }])
    await expect(refused.api.get('/items')).rejects.toThrow(/401.*IP/)
    expect(refused.requests).toHaveLength(1)
  })

  it('never puts the key in an error message', async () => {
    const { api } = client(
      [
        new Error(`failed for https://x/?key=${KEY}`),
        new Error(`failed for https://x/?key=${KEY}`),
      ],
      { retries: 1 },
    )
    const error = await api.get('/items').catch((caught) => caught)
    expect(error).toBeInstanceOf(ApiError)
    expect(error.message).not.toContain(KEY)
    expect(error.message).toContain('***')
  })

  it('keeps to the rate limit', async () => {
    const { api, time } = client(
      [
        { status: 200, body: 1 },
        { status: 200, body: 2 },
        { status: 200, body: 3 },
      ],
      { requestsPerSecond: 2 },
    )
    await api.get('/a')
    await api.get('/b')
    await api.get('/c')
    expect(time.waits).toEqual([500, 500])
  })

  it('refuses to start without an address or a key', () => {
    expect(() =>
      createApiClient({ baseUrl: '', key: KEY, auth: 'bearer' }),
    ).toThrow('.env.secret')
  })

  it('backs off 1 s, 2 s, 4 s…, at most 30 s', () => {
    expect([1, 2, 3, 6, 10].map((attempt) => retryDelay(attempt))).toEqual([
      1000, 2000, 4000, 30000, 30000,
    ])
    expect(retryDelay(1, '2')).toBe(2000)
  })
})

describe('getAll follows the pages', () => {
  it('by page number until a short page', async () => {
    const { api, requests } = client([
      { status: 200, body: { data: [1, 2] } },
      { status: 200, body: { data: [3, 2] } },
      { status: 200, body: { data: [5] } },
    ])
    const records = await api.getAll(
      {
        path: '/items',
        query: { active: 'true' },
        itemsAt: 'data',
        paging: {
          style: 'page',
          pageParam: 'p',
          sizeParam: 'n',
          size: 2,
          firstPage: 1,
        },
      },
      { updated_since: '2027-01-01T00:00:00.000Z' },
    )
    expect(records).toEqual([1, 2, 3, 2, 5])
    expect(
      requests.map((request) => request.url.searchParams.get('p')),
    ).toEqual(['1', '2', '3'])
    expect(requests[0].url.searchParams.get('active')).toBe('true')
    expect(requests[0].url.searchParams.get('updated_since')).toBe(
      '2027-01-01T00:00:00.000Z',
    )
  })

  it('by offset', async () => {
    const { api, requests } = client([
      { status: 200, body: [1, 2] },
      { status: 200, body: [] },
    ])
    const records = await api.getAll({
      path: '/items',
      paging: {
        style: 'offset',
        offsetParam: 'skip',
        limitParam: 'take',
        size: 2,
      },
    })
    expect(records).toEqual([1, 2])
    expect(
      requests.map((request) => request.url.searchParams.get('skip')),
    ).toEqual(['0', '2'])
  })

  it('by cursor', async () => {
    const { api, requests } = client([
      { status: 200, body: { items: [1], next: 'abc' } },
      { status: 200, body: { items: [2], next: null } },
    ])
    const records = await api.getAll({
      path: '/items',
      itemsAt: 'items',
      paging: { style: 'cursor', cursorParam: 'after', nextAt: 'next' },
    })
    expect(records).toEqual([1, 2])
    expect(requests[1].url.searchParams.get('after')).toBe('abc')
  })

  it('says where the list was expected when it is not there', async () => {
    const { api } = client([{ status: 200, body: { rows: [] } }])
    await expect(
      api.getAll({
        path: '/items',
        itemsAt: 'data',
        paging: { style: 'none' },
      }),
    ).rejects.toThrow('itemsAt')
  })
})
