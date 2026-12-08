import { describe, expect, it } from 'vitest'
import {
  changeStaffEmail,
  deleteStaff,
  inviteStaff,
  setStaffActive,
} from './staffActions.js'

const USER_ID = '00000000-0000-0000-0000-000000000042'
const PANEL = 'https://example.github.io/bayariq-website/admin.html'

// Stand-ins for the two Supabase clients, which record what was asked of them.
// rpcAnswers: { is_owner: { data, error }, add_staff_member: { error }, ... }
function fakes({
  rpcAnswers = {},
  invite,
  ban,
  closed,
  link,
  verified,
  changed,
} = {}) {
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
    async deleteUser(id, soft) {
      calls.push(soft ? ['softDelete', id] : ['delete', id])
      return closed ?? { error: null }
    },
    async generateLink(options) {
      calls.push(['link', options])
      return (
        link ?? {
          data: { properties: { hashed_token: 'hash-1' } },
          error: null,
        }
      )
    },
    async updateUserById(id, changes) {
      calls.push(['update', id, changes])
      return ban ?? { error: null }
    },
  }
  // The short session of an email change.
  const newAuth = () => ({
    async verifyOtp(options) {
      calls.push(['verify', options])
      return verified ?? { error: null }
    },
    async updateUser(changes, options) {
      calls.push(['updateUser', changes, options])
      return changed ?? { error: null }
    },
    async signOut(options) {
      calls.push(['signOut', options])
      return { error: null }
    },
  })
  return { callerDb, adminAuth, newAuth, calls }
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
        {
          p_user_id: USER_ID,
          p_name: 'سعيد',
          p_branch: 'kilo-14',
          p_role: 'manager',
        },
      ],
    ])
  })

  it('invites another owner, without a branch', async () => {
    const { callerDb, adminAuth, calls } = fakes({ rpcAnswers: owner })
    const result = await inviteStaff({
      input: { ...input, role: 'owner', branchId: 'kilo-14' },
      callerDb,
      adminAuth,
    })
    expect(result.body.ok).toBe(true)
    expect(calls.at(-1)[2]).toEqual({
      p_user_id: USER_ID,
      p_name: 'سعيد',
      p_branch: null,
      p_role: 'owner',
    })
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
      [{ role: 'boss' }, 'invalid_role'],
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

describe('deleteStaff', () => {
  it('marks the account deleted with the owner’s login, then closes the login for good (soft)', async () => {
    const { callerDb, adminAuth, calls } = fakes()
    const result = await deleteStaff({
      input: { userId: USER_ID },
      callerDb,
      adminAuth,
    })
    expect(result).toEqual({
      status: 200,
      body: { ok: true, loginChanged: true },
    })
    expect(calls).toEqual([
      ['rpc', 'delete_staff_member', { p_user_id: USER_ID }],
      ['softDelete', USER_ID],
    ])
  })

  it('passes on the database’s refusal and closes no login', async () => {
    for (const code of ['still_active', 'not_yourself', 'last_owner']) {
      const { callerDb, adminAuth, calls } = fakes({
        rpcAnswers: { delete_staff_member: { error: { message: code } } },
      })
      const result = await deleteStaff({
        input: { userId: USER_ID },
        callerDb,
        adminAuth,
      })
      expect(result.body).toEqual({ ok: false, code })
      expect(calls.some(([kind]) => kind === 'softDelete')).toBe(false)
    }
  })

  it('says when the login itself could not be closed', async () => {
    const { callerDb, adminAuth } = fakes({
      closed: { error: { status: 500 } },
    })
    const result = await deleteStaff({
      input: { userId: USER_ID },
      callerDb,
      adminAuth,
    })
    expect(result.body).toEqual({ ok: true, loginChanged: false })
  })
})

describe('changeStaffEmail', () => {
  const change = {
    userId: USER_ID,
    email: ' New@Example.com ',
    redirectTo: PANEL,
  }
  const allowed = {
    staff_email_for_change: { data: 'old@example.com', error: null },
  }

  it('asks the database, then asks for the change in a short session of that person', async () => {
    const { callerDb, adminAuth, newAuth, calls } = fakes({
      rpcAnswers: allowed,
    })
    const result = await changeStaffEmail({
      input: change,
      callerDb,
      adminAuth,
      newAuth,
    })
    expect(result).toEqual({ status: 200, body: { ok: true } })
    expect(calls).toEqual([
      [
        'rpc',
        'staff_email_for_change',
        { p_user_id: USER_ID, p_email: 'new@example.com' },
      ],
      ['link', { type: 'magiclink', email: 'old@example.com' }],
      ['verify', { type: 'magiclink', token_hash: 'hash-1' }],
      ['updateUser', { email: 'new@example.com' }, { emailRedirectTo: PANEL }],
      ['signOut', { scope: 'local' }],
    ])
  })

  it('makes no link when the database refuses', async () => {
    for (const code of ['not_allowed', 'same_email', 'not_signed_in']) {
      const { callerDb, adminAuth, newAuth, calls } = fakes({
        rpcAnswers: { staff_email_for_change: { error: { message: code } } },
      })
      const result = await changeStaffEmail({
        input: change,
        callerDb,
        adminAuth,
        newAuth,
      })
      expect(result.body).toEqual({ ok: false, code })
      expect(calls).toHaveLength(1)
    }
  })

  it('checks the request before asking anything', async () => {
    for (const [changes, code] of [
      [{ email: 'not an email' }, 'invalid_email'],
      [{ userId: 'x' }, 'invalid_request'],
      [{ redirectTo: 'https://evil.example/' }, 'invalid_request'],
    ]) {
      const { callerDb, adminAuth, newAuth, calls } = fakes({
        rpcAnswers: allowed,
      })
      const result = await changeStaffEmail({
        input: { ...change, ...changes },
        callerDb,
        adminAuth,
        newAuth,
      })
      expect(result.body).toEqual({ ok: false, code })
      expect(calls).toEqual([])
    }
  })

  it('ends the short session even when Supabase refuses the new email', async () => {
    const { callerDb, adminAuth, newAuth, calls } = fakes({
      rpcAnswers: allowed,
      changed: { error: { status: 422, code: 'email_exists' } },
    })
    const result = await changeStaffEmail({
      input: change,
      callerDb,
      adminAuth,
      newAuth,
    })
    expect(result.body).toEqual({ ok: false, code: 'email_taken' })
    expect(calls.at(-1)).toEqual(['signOut', { scope: 'local' }])
  })

  it('says so when the sign-in link cannot be made or used', async () => {
    for (const trouble of [
      { link: { data: null, error: { status: 500 } } },
      { verified: { error: { status: 403 } } },
    ]) {
      const { callerDb, adminAuth, newAuth, calls } = fakes({
        rpcAnswers: allowed,
        ...trouble,
      })
      const result = await changeStaffEmail({
        input: change,
        callerDb,
        adminAuth,
        newAuth,
      })
      expect(result.body).toEqual({ ok: false, code: 'change_failed' })
      expect(calls.some(([kind]) => kind === 'updateUser')).toBe(false)
    }
  })
})
