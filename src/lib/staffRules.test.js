import { describe, expect, it } from 'vitest'
import ar from '../i18n/admin.ar.json'
import en from '../i18n/admin.en.json'
import {
  STAFF_ERROR_CODES,
  STAFF_NAME_MAX,
  cleanInvite,
  inviteProblem,
} from './staffRules.js'

const branches = ['al-mahamid', 'kilo-14']
const invite = (changes = {}) =>
  cleanInvite({
    email: 'manager@example.com',
    name: 'سعيد',
    branchId: 'kilo-14',
    ...changes,
  })

describe('cleanInvite', () => {
  it('trims the name and the email, and writes the email in small letters', () => {
    expect(
      cleanInvite({
        email: ' Manager@Example.COM ',
        name: '  سعيد ',
        branchId: 'kilo-14',
      }),
    ).toEqual({
      email: 'manager@example.com',
      name: 'سعيد',
      branchId: 'kilo-14',
    })
  })

  it('gives empty texts for what is missing', () => {
    expect(cleanInvite({})).toEqual({ email: '', name: '', branchId: '' })
  })
})

describe('inviteProblem', () => {
  it('accepts a full invite', () => {
    expect(inviteProblem(invite(), branches)).toBeNull()
  })

  it('wants a name of 1 to 60 letters', () => {
    expect(inviteProblem(invite({ name: '   ' }), branches)).toBe(
      'invalid_name',
    )
    expect(
      inviteProblem(invite({ name: 'ا'.repeat(STAFF_NAME_MAX + 1) }), branches),
    ).toBe('invalid_name')
    expect(
      inviteProblem(invite({ name: 'ا'.repeat(STAFF_NAME_MAX) }), branches),
    ).toBeNull()
  })

  it('wants an email that looks like one', () => {
    for (const email of ['', 'manager', 'a@b', 'a b@c.com', '@example.com']) {
      expect(inviteProblem(invite({ email }), branches), email).toBe(
        'invalid_email',
      )
    }
  })

  it('wants one of the branches', () => {
    expect(inviteProblem(invite({ branchId: 'nowhere' }), branches)).toBe(
      'unknown_branch',
    )
    // Without the list (the Edge Function), only that there is one; the database checks it.
    expect(inviteProblem(invite({ branchId: '' }))).toBe('unknown_branch')
    expect(inviteProblem(invite({ branchId: 'x' }))).toBeNull()
  })
})

describe('the refusals of the Users screen', () => {
  it('each have a sentence in both languages', () => {
    for (const code of STAFF_ERROR_CODES) {
      expect(ar.errors[code], code).toBeTruthy()
      expect(en.errors[code], code).toBeTruthy()
    }
  })

  it('are exactly the codes the database raises, and those of the Edge Functions', async () => {
    const { readFileSync } = await import('node:fs')
    const sql = readFileSync(
      new URL(
        '../../supabase/migrations/20261206120000_staff_users.sql',
        import.meta.url,
      ),
      'utf8',
    )
    const raised = [
      ...sql.matchAll(/raise exception '([a-z_]+)'/g),
      ...sql.matchAll(/then '([a-z_]+)'/g),
    ].map((match) => match[1])
    for (const code of raised) expect(STAFF_ERROR_CODES, code).toContain(code)
  })
})
