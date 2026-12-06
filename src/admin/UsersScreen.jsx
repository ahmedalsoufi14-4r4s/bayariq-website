import { useEffect, useState } from 'react'
import {
  CheckIcon,
  ClockIcon,
  PauseIcon,
  PlusIcon,
} from '../components/Icons.jsx'
import {
  BUTTON_ACCENT,
  BUTTON_MAIN,
  BUTTON_OUTLINE,
} from '../components/styles.js'
import store from '../data/store.json'
import { useLanguage } from '../i18n/LanguageContext.js'
import {
  inviteStaff,
  listStaff,
  setStaffActive,
  setStaffBranch,
} from '../lib/backend/admin.js'
import {
  STAFF_NAME_MAX,
  cleanInvite,
  inviteProblem,
} from '../lib/staffRules.js'
import { fillIn } from '../lib/text.js'
import Field from './Field.jsx'
import { INPUT } from './fields.js'
import MessageArea from './MessageArea.jsx'

// The branches a manager may be given (an inactive branch is not even in the build).
const BRANCHES = store.branches.filter((branch) => branch.active !== false)
const BRANCH_IDS = BRANCHES.map((branch) => branch.id)

// The branches as big buttons to tap, one per row (a radio group, so the keyboard's arrow keys
// move between them).
function BranchChoice({ name, legend, hint, value, onChange }) {
  const { localize } = useLanguage()
  return (
    <fieldset aria-describedby={hint ? `${name}-hint` : undefined}>
      <legend className="font-bold">{legend}</legend>
      <div className="mt-1 grid gap-2 sm:grid-cols-2">
        {BRANCHES.map((branch) => (
          <label
            key={branch.id}
            className={`flex min-h-12 cursor-pointer items-center gap-3 rounded-xl border px-3 transition duration-150 ease-out hover:bg-main-soft ${
              value === branch.id
                ? 'border-main-ink bg-main-soft font-bold'
                : 'border-line'
            }`}
          >
            <input
              type="radio"
              name={name}
              value={branch.id}
              checked={value === branch.id}
              onChange={() => onChange(branch.id)}
              className="size-5 accent-main-ink"
            />
            {localize(branch, 'district')}
          </label>
        ))}
      </div>
      {hint && (
        <p id={`${name}-hint`} className="mt-1 text-sm text-muted">
          {hint}
        </p>
      )}
    </fieldset>
  )
}

// "Invite a branch manager": name, email and branch. Checked here with the same rules as the Edge
// Function, so most mistakes are said before anything is sent.
function InviteForm({ onSent, onCancel, onProblem }) {
  const { t } = useLanguage()
  const texts = t.admin.users
  const [name, setName] = useState('')
  const [email, setEmail] = useState('')
  const [branchId, setBranchId] = useState('')
  const [isBusy, setIsBusy] = useState(false)

  async function handleSubmit(event) {
    event.preventDefault()
    const invite = cleanInvite({ name, email, branchId })
    const problem = inviteProblem(invite, BRANCH_IDS)
    if (problem) {
      onProblem(problem)
      return
    }
    setIsBusy(true)
    const result = await inviteStaff(invite)
    setIsBusy(false)
    if (result.ok) onSent(invite, result.resent)
    else onProblem(result.code)
  }

  return (
    <form
      onSubmit={handleSubmit}
      aria-labelledby="invite-title"
      noValidate
      className="space-y-4 rounded-2xl border border-line bg-surface p-4 shadow-sm"
    >
      <h2 id="invite-title" className="text-xl font-bold">
        {texts.inviteTitle}
      </h2>
      <Field id="invite-name" label={texts.name} hint={texts.nameHint}>
        <input
          id="invite-name"
          value={name}
          onChange={(event) => setName(event.target.value)}
          maxLength={STAFF_NAME_MAX}
          autoComplete="off"
          autoFocus
          aria-describedby="invite-name-hint"
          className={INPUT}
        />
      </Field>
      <Field id="invite-email" label={texts.email} hint={texts.emailHint}>
        <input
          id="invite-email"
          type="email"
          dir="ltr"
          value={email}
          onChange={(event) => setEmail(event.target.value)}
          autoComplete="off"
          aria-describedby="invite-email-hint"
          className={INPUT}
        />
      </Field>
      <BranchChoice
        name="invite-branch"
        legend={texts.branch}
        hint={texts.branchHint}
        value={branchId}
        onChange={setBranchId}
      />
      <div className="grid grid-cols-2 gap-2">
        <button
          type="submit"
          disabled={isBusy}
          className={`${BUTTON_ACCENT} min-h-12 px-4`}
        >
          {isBusy ? texts.sending : texts.send}
        </button>
        <button
          type="button"
          onClick={onCancel}
          className={`${BUTTON_OUTLINE} min-h-12 px-4`}
        >
          {texts.cancel}
        </button>
      </div>
    </form>
  )
}

// What a person's line says about them: on, invited (no password chosen yet) or off. Always an
// icon and words, never colour alone.
function StatusLine({ person }) {
  const { t } = useLanguage()
  const texts = t.admin.users.status
  const [Icon, text] = !person.active
    ? [PauseIcon, texts.off]
    : person.signedIn
      ? [CheckIcon, texts.active]
      : [ClockIcon, texts.invited]
  return (
    <p className="flex items-center gap-2 text-sm font-bold">
      <Icon className="size-5 shrink-0 text-main-ink" />
      {text}
    </p>
  )
}

// One person of the panel, with what an owner can do: move a manager, send the invite again, turn
// off (after a question) or on. Nobody can turn themselves off.
function PersonCard({ person, isBusy, onMove, onResend, onSetActive }) {
  const { t, localize } = useLanguage()
  const texts = t.admin.users
  const [isMoving, setIsMoving] = useState(false)
  const [newBranch, setNewBranch] = useState(person.branchId)
  const [isConfirming, setIsConfirming] = useState(false)
  const shownName = person.name || person.email
  const branch = BRANCHES.find((item) => item.id === person.branchId)
  const label = (action) =>
    fillIn(texts.actionLabel, { action, name: shownName })

  return (
    <li className="space-y-3 rounded-2xl border border-line bg-surface p-4 shadow-sm transition duration-200 ease-out hover:-translate-y-0.5 hover:shadow-md">
      <div className="space-y-1">
        <p className="text-lg font-bold">
          <bdi>{shownName}</bdi>
          {person.isMe && (
            <span className="ms-2 rounded-full bg-main-soft px-2 py-0.5 text-sm text-main-ink">
              {texts.me}
            </span>
          )}
        </p>
        <p className="text-sm break-all text-muted" dir="ltr">
          {person.email}
        </p>
        <p className="text-sm">
          {person.role === 'owner'
            ? texts.owner
            : fillIn(texts.managerOf, {
                branch: branch ? localize(branch, 'district') : person.branchId,
              })}
        </p>
        <StatusLine person={person} />
      </div>

      {isMoving ? (
        <form
          onSubmit={async (event) => {
            event.preventDefault()
            if (await onMove(person, newBranch)) setIsMoving(false)
          }}
          className="space-y-3"
        >
          <BranchChoice
            name={`move-${person.userId}`}
            legend={fillIn(texts.branchLabel, { name: shownName })}
            value={newBranch}
            onChange={setNewBranch}
          />
          <div className="grid grid-cols-2 gap-2">
            <button
              type="submit"
              disabled={isBusy || newBranch === person.branchId}
              className={`${BUTTON_MAIN} min-h-12 px-4 font-bold`}
            >
              {texts.saveBranch}
            </button>
            <button
              type="button"
              onClick={() => setIsMoving(false)}
              className={`${BUTTON_OUTLINE} min-h-12 px-4`}
            >
              {texts.cancel}
            </button>
          </div>
        </form>
      ) : (
        !person.isMe && (
          <div className="flex flex-wrap gap-2">
            {person.role === 'manager' && person.active && (
              <button
                type="button"
                onClick={() => {
                  setNewBranch(person.branchId)
                  setIsMoving(true)
                }}
                disabled={isBusy}
                aria-label={label(texts.changeBranch)}
                className={`${BUTTON_OUTLINE} min-h-11 px-5`}
              >
                {texts.changeBranch}
              </button>
            )}
            {person.active && !person.signedIn && (
              <button
                type="button"
                onClick={() => onResend(person)}
                disabled={isBusy}
                aria-label={label(texts.resend)}
                className={`${BUTTON_OUTLINE} min-h-11 px-5`}
              >
                {texts.resend}
              </button>
            )}
            <button
              type="button"
              onClick={() =>
                person.active
                  ? setIsConfirming(true)
                  : onSetActive(person, true)
              }
              disabled={isBusy}
              aria-label={label(person.active ? texts.turnOff : texts.turnOn)}
              className={`${person.active ? BUTTON_OUTLINE : BUTTON_MAIN} min-h-11 px-5`}
            >
              {person.active ? texts.turnOff : texts.turnOn}
            </button>
          </div>
        )
      )}

      {isConfirming && (
        <div
          role="alertdialog"
          aria-label={fillIn(texts.confirmOff, { name: shownName })}
          className="space-y-3 rounded-xl border border-line bg-canvas p-3"
        >
          <p className="font-bold">
            {fillIn(texts.confirmOff, { name: shownName })}
          </p>
          <div className="flex flex-wrap gap-2">
            <button
              type="button"
              autoFocus
              onClick={() => {
                setIsConfirming(false)
                onSetActive(person, false)
              }}
              className={`${BUTTON_MAIN} min-h-11 px-5`}
            >
              {texts.confirmOffYes}
            </button>
            <button
              type="button"
              onClick={() => setIsConfirming(false)}
              className={`${BUTTON_OUTLINE} min-h-11 px-5`}
            >
              {texts.confirmOffNo}
            </button>
          </div>
        </div>
      )}
    </li>
  )
}

// The Users screen (owners only): who can sign in to the panel, inviting a branch manager by email,
// moving a manager to another branch, and turning a login off or on. Inviting and turning off run
// in Supabase Edge Functions (they need the secret key, which never reaches the browser); the
// database checks every rule again (an owner only, never yourself, never the last owner).
function UsersScreen() {
  const { t, localize } = useLanguage()
  const texts = t.admin.users
  // undefined while loading, null when it failed.
  const [people, setPeople] = useState(undefined)
  const [isInviting, setIsInviting] = useState(false)
  const [message, setMessage] = useState(null)
  // The user being saved.
  const [busy, setBusy] = useState(null)

  // The list when the screen opens, and again after every change (load).
  useEffect(() => {
    let isCurrent = true
    listStaff()
      .catch(() => null)
      .then((list) => isCurrent && setPeople(list))
    return () => {
      isCurrent = false
    }
  }, [])

  async function load() {
    setPeople(await listStaff().catch(() => null))
  }

  function problem(code) {
    setMessage({
      tone: 'error',
      text: t.admin.errors[code] ?? t.admin.errors.unknown,
    })
  }

  const nameOf = (person) => person.name || person.email
  const branchName = (id) => {
    const branch = BRANCHES.find((item) => item.id === id)
    return branch ? localize(branch, 'district') : id
  }

  async function invited(invite, resent) {
    setIsInviting(false)
    setMessage({
      tone: 'done',
      text: fillIn(resent ? texts.done.resent : texts.done.invited, invite),
    })
    await load()
  }

  async function resend(person) {
    setBusy(person.userId)
    setMessage(null)
    const result = await inviteStaff({
      email: person.email,
      name: person.name,
      branchId: person.branchId,
    })
    setBusy(null)
    if (!result.ok) return problem(result.code)
    setMessage({
      tone: 'done',
      text: fillIn(texts.done.resent, { email: person.email }),
    })
  }

  // Moves a manager, with an Undo that moves them back. Gives true when it was saved.
  async function move(person, branchId) {
    setBusy(person.userId)
    setMessage(null)
    const result = await setStaffBranch(person.userId, branchId)
    setBusy(null)
    if (!result.ok) {
      problem(result.code)
      return false
    }
    await load()
    setMessage({
      tone: 'done',
      text: fillIn(texts.done.moved, {
        name: nameOf(person),
        branch: branchName(branchId),
      }),
      action: {
        label: texts.undo,
        onClick: () => move({ ...person, branchId }, person.branchId),
      },
    })
    return true
  }

  // Turns a login off (after the card's question) or on; turning off can be undone.
  async function setActive(person, active) {
    setBusy(person.userId)
    setMessage(null)
    const result = await setStaffActive(person.userId, active)
    setBusy(null)
    if (!result.ok) return problem(result.code)
    await load()
    const done = active
      ? texts.done.on
      : result.loginChanged === false
        ? texts.done.offNotBlocked
        : texts.done.off
    setMessage({
      tone: 'done',
      text: fillIn(done, { name: nameOf(person) }),
      ...(!active && {
        action: {
          label: texts.undo,
          onClick: () => setActive({ ...person, active: false }, true),
        },
      }),
    })
  }

  const owners = people?.filter((person) => person.role === 'owner') ?? []
  const managers = people?.filter((person) => person.role === 'manager') ?? []
  const group = (id, title, list) => (
    <section aria-labelledby={id} className="space-y-3">
      <h2 id={id} className="text-xl font-bold">
        {fillIn(title, { count: list.length })}
      </h2>
      <ul className="space-y-3">
        {list.map((person) => (
          <PersonCard
            key={person.userId}
            person={person}
            isBusy={busy === person.userId}
            onMove={move}
            onResend={resend}
            onSetActive={setActive}
          />
        ))}
      </ul>
    </section>
  )

  return (
    <main className="mx-auto max-w-4xl space-y-4 px-4 pt-6 pb-16">
      <h1 className="text-2xl font-bold">{texts.title}</h1>
      <p className="text-muted">{texts.intro}</p>
      <div className="sticky top-2 z-10">
        <MessageArea message={message} />
      </div>
      {isInviting ? (
        <InviteForm
          onSent={invited}
          onCancel={() => setIsInviting(false)}
          onProblem={problem}
        />
      ) : (
        <button
          type="button"
          onClick={() => {
            setMessage(null)
            setIsInviting(true)
          }}
          className={`${BUTTON_ACCENT} min-h-12 w-full gap-2 px-6 sm:w-auto`}
        >
          <PlusIcon className="size-5" />
          {texts.invite}
        </button>
      )}
      {people === undefined && <p>{t.admin.loading}</p>}
      {people === null && (
        <div role="alert" className="flex flex-wrap items-center gap-3">
          <p className="font-bold">{texts.loadFailed}</p>
          <button
            type="button"
            onClick={() => {
              setPeople(undefined)
              load()
            }}
            className={`${BUTTON_OUTLINE} min-h-11 px-5`}
          >
            {t.admin.errors.retry}
          </button>
        </div>
      )}
      {people && (
        <>
          {group('owners-title', texts.owners, owners)}
          {managers.length > 0 ? (
            group('managers-title', texts.managers, managers)
          ) : (
            <div className="space-y-2 rounded-2xl border border-dashed border-line p-6 text-center transition duration-200 ease-out hover:-translate-y-0.5 hover:shadow-md">
              <p className="text-lg font-bold">{texts.emptyTitle}</p>
              <p className="text-muted">{texts.empty}</p>
            </div>
          )}
        </>
      )}
    </main>
  )
}

export default UsersScreen
