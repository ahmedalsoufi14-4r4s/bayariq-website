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
  changeStaffEmail,
  deleteStaff,
  inviteStaff,
  listStaff,
  setStaffActive,
  setStaffBranch,
  setStaffName,
} from '../lib/backend/admin.js'
import {
  STAFF_NAME_MAX,
  cleanEmail,
  cleanInvite,
  cleanName,
  inviteProblem,
  isEmail,
  isStaffName,
} from '../lib/staffRules.js'
import { fillIn } from '../lib/text.js'
import Field from './Field.jsx'
import { INPUT } from './fields.js'
import MessageArea from './MessageArea.jsx'

// The branches a manager may be given (an inactive branch is not even in the build).
const BRANCHES = store.branches.filter((branch) => branch.active !== false)
const BRANCH_IDS = BRANCHES.map((branch) => branch.id)

const CHOICE =
  'flex min-h-12 cursor-pointer items-center gap-3 rounded-xl border px-3 py-2 transition duration-150 ease-out hover:bg-main-soft'
const chosen = (isChosen) =>
  isChosen ? 'border-main-ink bg-main-soft font-bold' : 'border-line'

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
            className={`${CHOICE} ${chosen(value === branch.id)}`}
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

// "Branch manager" or "Owner", each with what it may do, so nobody makes an owner by mistake.
function RoleChoice({ value, onChange }) {
  const { t } = useLanguage()
  const texts = t.admin.users
  const roles = [
    ['manager', texts.roleManager, texts.roleManagerHint],
    ['owner', texts.roleOwner, texts.roleOwnerHint],
  ]
  return (
    <fieldset>
      <legend className="font-bold">{texts.role}</legend>
      <div className="mt-1 grid gap-2 sm:grid-cols-2">
        {roles.map(([role, label, hint]) => (
          <label key={role} className={`${CHOICE} ${chosen(value === role)}`}>
            <input
              type="radio"
              name="invite-role"
              value={role}
              checked={value === role}
              onChange={() => onChange(role)}
              aria-describedby={`invite-role-${role}-hint`}
              className="size-5 shrink-0 accent-main-ink"
            />
            <span>
              {label}
              <span
                id={`invite-role-${role}-hint`}
                className="block text-sm font-normal text-muted"
              >
                {hint}
              </span>
            </span>
          </label>
        ))}
      </div>
    </fieldset>
  )
}

// A question before something that matters, with "yes" and "no".
function Question({ text, yes, no, onYes, onNo }) {
  return (
    <div
      role="alertdialog"
      aria-label={text}
      className="space-y-3 rounded-xl border border-line bg-canvas p-3"
    >
      <p className="font-bold">{text}</p>
      <div className="flex flex-wrap gap-2">
        <button
          type="button"
          autoFocus
          onClick={onYes}
          className={`${BUTTON_MAIN} min-h-11 px-5`}
        >
          {yes}
        </button>
        <button
          type="button"
          onClick={onNo}
          className={`${BUTTON_OUTLINE} min-h-11 px-5`}
        >
          {no}
        </button>
      </div>
    </div>
  )
}

// "Invite someone new": the kind of account, name, email and (for a manager) branch. Checked here
// with the same rules as the Edge Function, so most mistakes are said before anything is sent. An
// owner sees everything, so making one asks first.
function InviteForm({ onSent, onCancel, onProblem }) {
  const { t } = useLanguage()
  const texts = t.admin.users
  const [role, setRole] = useState('manager')
  const [name, setName] = useState('')
  const [email, setEmail] = useState('')
  const [branchId, setBranchId] = useState('')
  const [isBusy, setIsBusy] = useState(false)
  const [isConfirming, setIsConfirming] = useState(false)

  async function send(invite) {
    setIsConfirming(false)
    setIsBusy(true)
    const result = await inviteStaff(invite)
    setIsBusy(false)
    if (result.ok) onSent(invite, result.resent)
    else onProblem(result.code)
  }

  function handleSubmit(event) {
    event.preventDefault()
    const invite = cleanInvite({ name, email, branchId, role })
    const problem = inviteProblem(invite, BRANCH_IDS)
    if (problem) {
      onProblem(problem)
      return
    }
    if (role === 'owner') setIsConfirming(true)
    else send(invite)
  }

  const invite = cleanInvite({ name, email, branchId, role })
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
      <RoleChoice value={role} onChange={setRole} />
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
      {role === 'manager' && (
        <BranchChoice
          name="invite-branch"
          legend={texts.branch}
          hint={texts.branchHint}
          value={branchId}
          onChange={setBranchId}
        />
      )}
      {isConfirming ? (
        <Question
          text={fillIn(texts.confirmOwner, { name: invite.name })}
          yes={texts.confirmOwnerYes}
          no={texts.confirmOffNo}
          onYes={() => send(invite)}
          onNo={() => setIsConfirming(false)}
        />
      ) : (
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
      )}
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

// A new name: a box, Save and Cancel.
function NameForm({ id, label, initial, onSave, onCancel }) {
  const { t } = useLanguage()
  const texts = t.admin.users
  const [value, setValue] = useState(initial)
  const [isBusy, setIsBusy] = useState(false)
  return (
    <form
      onSubmit={async (event) => {
        event.preventDefault()
        setIsBusy(true)
        const isDone = await onSave(value)
        setIsBusy(false)
        if (isDone) onCancel()
      }}
      noValidate
      className="space-y-3"
    >
      <Field id={id} label={label}>
        <input
          id={id}
          value={value}
          onChange={(event) => setValue(event.target.value)}
          maxLength={STAFF_NAME_MAX}
          autoComplete="off"
          autoFocus
          className={INPUT}
        />
      </Field>
      <div className="grid grid-cols-2 gap-2">
        <button
          type="submit"
          disabled={isBusy}
          className={`${BUTTON_MAIN} min-h-12 px-4 font-bold`}
        >
          {texts.saveName}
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

// A new email, typed twice (a typo would lock the person out), then a question before the
// account moves: the old email stops working at once.
function EmailForm({ id, name, onProblem, onSave, onCancel }) {
  const { t } = useLanguage()
  const texts = t.admin.users
  const [first, setFirst] = useState('')
  const [second, setSecond] = useState('')
  const [isConfirming, setIsConfirming] = useState(false)
  const [isBusy, setIsBusy] = useState(false)
  const email = cleanEmail(first)

  function handleSubmit(event) {
    event.preventDefault()
    if (!isEmail(email)) onProblem('invalid_email')
    else if (cleanEmail(second) !== email) onProblem('emails_differ')
    else setIsConfirming(true)
  }

  async function move() {
    setIsBusy(true)
    const isDone = await onSave(email)
    setIsBusy(false)
    if (isDone) onCancel()
    else setIsConfirming(false)
  }

  const box = (boxId, label, value, setValue, hint) => (
    <Field id={boxId} label={label} hint={hint}>
      <input
        id={boxId}
        type="email"
        dir="ltr"
        value={value}
        onChange={(event) => {
          setValue(event.target.value)
          setIsConfirming(false)
        }}
        autoComplete="off"
        aria-describedby={hint ? `${boxId}-hint` : undefined}
        className={INPUT}
      />
    </Field>
  )

  return (
    <form onSubmit={handleSubmit} noValidate className="space-y-3">
      {box(
        id,
        fillIn(texts.newEmailLabel, { name }),
        first,
        setFirst,
        texts.newEmailHint,
      )}
      {box(`${id}-again`, texts.newEmailAgain, second, setSecond)}
      {isConfirming ? (
        <Question
          text={fillIn(texts.confirmEmail, { name })}
          yes={texts.confirmEmailYes}
          no={texts.confirmOffNo}
          onYes={move}
          onNo={() => setIsConfirming(false)}
        />
      ) : (
        <div className="grid grid-cols-2 gap-2">
          <button
            type="submit"
            disabled={isBusy}
            className={`${BUTTON_MAIN} min-h-12 px-4 font-bold`}
          >
            {texts.saveEmail}
          </button>
          <button
            type="button"
            onClick={onCancel}
            className={`${BUTTON_OUTLINE} min-h-12 px-4`}
          >
            {texts.cancel}
          </button>
        </div>
      )}
    </form>
  )
}

// One person of the panel, with what an owner can do: change the name or the email, move a
// manager, send the invite again, turn off (after a question) or on, and delete an account that
// is already off (after a question). Nobody turns off or deletes themselves.
function PersonCard({ person, isBusy, actions }) {
  const { t, localize } = useLanguage()
  const texts = t.admin.users
  // What the card shows under the person: their buttons, or one form or question.
  const [mode, setMode] = useState(null)
  const [newBranch, setNewBranch] = useState(person.branchId)
  const shownName = person.name || person.email
  const branch = BRANCHES.find((item) => item.id === person.branchId)
  const close = () => setMode(null)
  const button = (action, onClick, look = BUTTON_OUTLINE) => (
    <button
      type="button"
      onClick={onClick}
      disabled={isBusy}
      aria-label={fillIn(texts.actionLabel, { action, name: shownName })}
      className={`${look} min-h-11 px-3`}
    >
      {action}
    </button>
  )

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

      {mode === null && (
        <div className="grid grid-cols-2 gap-2">
          {person.active && button(texts.editName, () => setMode('name'))}
          {person.active &&
            person.signedIn &&
            button(texts.changeEmail, () => setMode('email'))}
          {!person.isMe &&
            person.role === 'manager' &&
            person.active &&
            button(texts.changeBranch, () => {
              setNewBranch(person.branchId)
              setMode('move')
            })}
          {!person.isMe &&
            person.active &&
            !person.signedIn &&
            button(texts.resend, () => actions.resend(person))}
          {!person.isMe &&
            (person.active
              ? button(texts.turnOff, () => setMode('confirmOff'))
              : button(
                  texts.turnOn,
                  () => actions.setActive(person, true),
                  BUTTON_MAIN,
                ))}
          {!person.isMe &&
            !person.active &&
            button(texts.delete, () => setMode('confirmDelete'))}
        </div>
      )}

      {mode === 'name' && (
        <NameForm
          id={`name-${person.userId}`}
          label={fillIn(texts.nameLabel, { name: shownName })}
          initial={person.name}
          onSave={(value) => actions.rename(person, value)}
          onCancel={close}
        />
      )}
      {mode === 'email' && (
        <EmailForm
          id={`email-${person.userId}`}
          name={shownName}
          onProblem={actions.problem}
          onSave={(email) => actions.changeEmail(person, email)}
          onCancel={close}
        />
      )}
      {mode === 'move' && (
        <form
          onSubmit={async (event) => {
            event.preventDefault()
            if (await actions.move(person, newBranch)) close()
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
              onClick={close}
              className={`${BUTTON_OUTLINE} min-h-12 px-4`}
            >
              {texts.cancel}
            </button>
          </div>
        </form>
      )}
      {mode === 'confirmOff' && (
        <Question
          text={fillIn(texts.confirmOff, { name: shownName })}
          yes={texts.confirmOffYes}
          no={texts.confirmOffNo}
          onYes={() => {
            close()
            actions.setActive(person, false)
          }}
          onNo={close}
        />
      )}
      {mode === 'confirmDelete' && (
        <Question
          text={fillIn(texts.confirmDelete, { name: shownName })}
          yes={texts.confirmDeleteYes}
          no={texts.confirmOffNo}
          onYes={() => {
            close()
            actions.remove(person)
          }}
          onNo={close}
        />
      )}
    </li>
  )
}

// The deleted accounts: a small folded link at the bottom, read only. Their names stay in the
// history of orders and offers.
function DeletedList({ people }) {
  const { t, localize } = useLanguage()
  const texts = t.admin.users
  const day = (isoText) =>
    new Intl.DateTimeFormat(t.dateLocale, {
      day: 'numeric',
      month: 'long',
      year: 'numeric',
    }).format(new Date(isoText))
  return (
    <details className="rounded-2xl border border-dashed border-line p-4">
      <summary className="flex min-h-11 cursor-pointer items-center font-bold text-main-ink hover:underline">
        {fillIn(texts.deletedTitle, { count: people.length })}
      </summary>
      <p className="mt-2 text-sm text-muted">{texts.deletedNote}</p>
      <ul className="mt-3 space-y-2">
        {people.map((person) => {
          const branch = BRANCHES.find((item) => item.id === person.branchId)
          return (
            <li key={person.userId} className="rounded-xl bg-canvas p-3">
              <p className="font-bold">
                <bdi>{person.name}</bdi>
              </p>
              <p className="text-sm text-muted">
                {person.role === 'owner'
                  ? texts.owner
                  : fillIn(texts.managerOf, {
                      branch: branch
                        ? localize(branch, 'district')
                        : person.branchId,
                    })}
                {' · '}
                {fillIn(texts.deletedOn, { date: day(person.deletedAt) })}
              </p>
            </li>
          )
        })}
      </ul>
    </details>
  )
}

// The Team screen (owners only): who can sign in to the panel, inviting a branch manager or an
// owner by email, changing a name or an email, moving a manager, turning a login off or on, and
// deleting an account that is off. Inviting, changing an email, turning off and deleting run in
// Supabase Edge Functions (they need the secret key, which never reaches the browser); the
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

  // Runs one change for a person: busy while it runs, the refusal said, the list loaded again.
  // Gives the backend's answer, or null when it was refused.
  async function change(person, run) {
    setBusy(person.userId)
    setMessage(null)
    const result = await run()
    setBusy(null)
    if (!result.ok) {
      problem(result.code)
      return null
    }
    await load()
    return result
  }

  async function invited(invite, resent) {
    setIsInviting(false)
    setMessage({
      tone: 'done',
      text: fillIn(resent ? texts.done.resent : texts.done.invited, invite),
    })
    await load()
  }

  const actions = {
    async resend(person) {
      const result = await change(person, () =>
        inviteStaff({
          email: person.email,
          name: person.name,
          role: person.role,
          branchId: person.branchId ?? '',
        }),
      )
      if (result) {
        setMessage({
          tone: 'done',
          text: fillIn(texts.done.resent, { email: person.email }),
        })
      }
    },

    // A new name, with an Undo that puts the old one back. Gives true when it was saved.
    async rename(person, value) {
      const name = cleanName(value)
      if (!isStaffName(name)) {
        problem('invalid_name')
        return false
      }
      if (!(await change(person, () => setStaffName(person.userId, name)))) {
        return false
      }
      setMessage({
        tone: 'done',
        text: fillIn(texts.done.named, { name }),
        action: {
          label: texts.undo,
          onClick: () => actions.rename({ ...person, name }, person.name),
        },
      })
      return true
    },

    problem,

    // Moves the login to the new email (checked and confirmed by the card's form); a link goes
    // there to sign in. Gives true when it moved.
    async changeEmail(person, email) {
      const result = await change(person, () =>
        changeStaffEmail(person.userId, email),
      )
      if (!result) return false
      setMessage({
        tone: 'done',
        text: fillIn(
          result.linkSent === false
            ? texts.done.emailChangedNoLink
            : texts.done.emailChanged,
          { email, name: nameOf(person) },
        ),
      })
      return true
    },

    // Moves a manager, with an Undo that moves them back. Gives true when it was saved.
    async move(person, branchId) {
      const result = await change(person, () =>
        setStaffBranch(person.userId, branchId),
      )
      if (!result) return false
      setMessage({
        tone: 'done',
        text: fillIn(texts.done.moved, {
          name: nameOf(person),
          branch: branchName(branchId),
        }),
        action: {
          label: texts.undo,
          onClick: () => actions.move({ ...person, branchId }, person.branchId),
        },
      })
      return true
    },

    // Turns a login off (after the card's question) or on; turning off can be undone.
    async setActive(person, active) {
      const result = await change(person, () =>
        setStaffActive(person.userId, active),
      )
      if (!result) return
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
            onClick: () =>
              actions.setActive({ ...person, active: false }, true),
          },
        }),
      })
    },

    // Deletes an account that is off (after the card's question). There is no Undo: the login
    // is closed for good.
    async remove(person) {
      const result = await change(person, () => deleteStaff(person.userId))
      if (!result) return
      setMessage({
        tone: 'done',
        text: fillIn(
          result.loginChanged === false
            ? texts.done.deletedNotClosed
            : texts.done.deleted,
          { name: nameOf(person) },
        ),
      })
    },
  }

  const current = people?.filter((person) => !person.deletedAt) ?? []
  const owners = current.filter((person) => person.role === 'owner')
  const managers = current.filter((person) => person.role === 'manager')
  const deleted = people?.filter((person) => person.deletedAt) ?? []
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
            actions={actions}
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
          {deleted.length > 0 && <DeletedList people={deleted} />}
        </>
      )}
    </main>
  )
}

export default UsersScreen
