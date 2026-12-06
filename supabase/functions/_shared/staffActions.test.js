import { describe, expect, it } from 'vitest'
import { inviteStaff, setStaffActive } from './staffActions.js'

const USER_ID = '00000000-0000-0000-0000-000000000042'
const PANEL = 'https://example.github.io/bayariq-website/admin.html'

// Stand-ins for the two Supabase clients, which record what was asked of them.
// rpcAnswers: { is_owner: { data, error }, add_staff_member: { error }, ... }
function fakes({ rpcAnswers = {}, invite, ban } = {}) {
  const calls = []
  const callerDb = {
    async rpc(name, args) {
      calls.push(['rpc', name, args])
      return rpcAnswers[name] ?? { data: null, error: null }
    },
  }
  const adminAuth = {
    async inviteUserByEmail(email, options) {
      calls.push(['invite', email, options])
      return (
        invite ?? {
          data: { user: { id: USER_ID, last_sign_in_at: null } },
          error: null,
        }
      )
    },
    async deleteUser(id) {
      calls.push(['delete', id])
      return { error: null }
    },
    async updateUserById(id, changes) {
      calls.push(['update', id, changes])
      return ban ?? { error: null }
    },
  }
  return { callerDb, adminAuth, calls }
}
const owner = { is_owner: { data: true, error: null } }
const input = {
  email: '  Manager@Example.com ',
  name: ' سعيد ',
  branchId: 'kilo-14',
  redirectTo: PANEL,
}

describe('inviteStaff', () => {
  it('invites a manager: the email, then the staff row with the owner’s own login', async () => {
    const { callerDb, adminAuth, calls } = fakes({ rpcAnswers: owner })
    const result = await inviteStaff({ input, callerDb, adminAuth })
    expect(result).toEqual({
      status: 200,
      body: { ok: true, userId: USER_ID, resent: false },
    })
    expect(calls).toEqual([
      ['rpc', 'is_owner', undefined],
      [
        'invite',
        'manager@example.com',
        { redirectTo: PANEL, data: { display_name: 'سعيد' } },
      ],
      [
        'rpc',
        'add_staff_member',
        { p_user_id: USER_ID, p_name: 'سعيد', p_branch: 'kilo-14' },
      ],
    ])
  })

  it('sends no email for someone who is not an owner', async () => {
    const { callerDb, adminAuth, calls } = fakes({
      rpcAnswers: { is_owner: { data: false, error: null } },
    })
    const result = await inviteStaff({ input, callerDb, adminAuth })
    expect(result).toEqual({
      status: 403,
      body: { ok: false, code: 'not_allowed' },
    })
    expect(calls.some(([kind]) => kind === 'invite')).toBe(false)
  })

  it('checks the form before asking anything', async () => {
    for (const [change, code] of [
      [{ name: '' }, 'invalid_name'],
      [{ email: 'not an email' }, 'invalid_email'],
      [{ branchId: '' }, 'unknown_branch'],
      [{ redirectTo: 'https://evil.example/' }, 'invalid_request'],
    ]) {
      const { callerDb, adminAuth, calls } = fakes({ rpcAnswers: owner })
      const result = await inviteStaff({
        input: { ...input, ...change },
        callerDb,
        adminAuth,
      })
      expect(result.body).toEqual({ ok: false, code })
      expect(calls).toEqual([])
    }
  })

  it('says when the email already has a login', async () => {
    const { callerDb, adminAuth } = fakes({
      rpcAnswers: owner,
      invite: { data: null, error: { status: 422, code: 'email_exists' } },
    })
    const result = await inviteStaff({ input, callerDb, adminAuth })
    expect(result.body).toEqual({ ok: false, code: 'email_taken' })
  })

  it('sends the email again to someone invited who has not chosen a password yet', async () => {
    const { callerDb, adminAuth, calls } = fakes({
      rpcAnswers: {
        ...owner,
        add_staff_member: { error: { message: 'already_staff' } },
      },
    })
    const result = await inviteStaff({ input, callerDb, adminAuth })
    expect(result.body).toEqual({ ok: true, userId: USER_ID, resent: true })
    expect(calls.some(([kind]) => kind === 'delete')).toBe(false)
  })

  it('takes the new login away again when the database refuses the staff row', async () => {
    const { callerDb, adminAuth, calls } = fakes({
      rpcAnswers: {
        ...owner,
        add_staff_member: { error: { message: 'unknown_branch' } },
      },
    })
    const result = await inviteStaff({ input, callerDb, adminAuth })
    expect(result.body).toEqual({ ok: false, code: 'unknown_branch' })
    expect(calls.at(-1)).toEqual(['delete', USER_ID])
  })
})

describe('setStaffActive', () => {
  it('turns the row off with the owner’s login, then blocks the login', async () => {
    const { callerDb, adminAuth, calls } = fakes()
    const result = await setStaffActive({
      input: { userId: USER_ID, active: false },
      callerDb,
      adminAuth,
    })
    expect(result).toEqual({
      status: 200,
      body: { ok: true, loginChanged: true },
    })
    expect(calls).toEqual([
      ['rpc', 'set_staff_active', { p_user_id: USER_ID, p_active: false }],
      ['update', USER_ID, { ban_duration: '876000h' }],
    ])
  })

  it('unblocks the login when it is turned on again', async () => {
    const { callerDb, adminAuth, calls } = fakes()
    await setStaffActive({
      input: { userId: USER_ID, active: true },
      callerDb,
      adminAuth,
    })
    expect(calls.at(-1)).toEqual(['update', USER_ID, { ban_duration: 'none' }])
  })

  it('passes on the database’s refusal and changes no login', async () => {
    for (const code of ['not_yourself', 'last_owner', 'not_allowed']) {
      const { callerDb, adminAuth, calls } = fakes({
        rpcAnswers: { set_staff_active: { error: { message: code } } },
      })
      const result = await setStaffActive({
        input: { userId: USER_ID, active: false },
        callerDb,
        adminAuth,
      })
      expect(result.body).toEqual({ ok: false, code })
      expect(calls.some(([kind]) => kind === 'update')).toBe(false)
    }
  })

  it('refuses a request that is not one', async () => {
    const { callerDb, adminAuth, calls } = fakes()
    for (const bad of [
      { userId: 'x', active: false },
      { userId: USER_ID, active: 'no' },
      null,
    ]) {
      const result = await setStaffActive({ input: bad, callerDb, adminAuth })
      expect(result.body.ok).toBe(false)
    }
    expect(calls).toEqual([])
  })

  it('says when the login itself could not be blocked', async () => {
    const { callerDb, adminAuth } = fakes({ ban: { error: { status: 500 } } })
    const result = await setStaffActive({
      input: { userId: USER_ID, active: false },
      callerDb,
      adminAuth,
    })
    expect(result.body).toEqual({ ok: true, loginChanged: false })
  })
})
