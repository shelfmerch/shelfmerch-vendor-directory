import { notify } from '@/lib/feedback'
import { DirectorySelect } from '@/components/ui/DirectorySelect'
import { FloatingInput } from '@/components/ui/FloatingField'
import { useAuth } from '@/hooks/useAuth'
import { useMatchMedia } from '@/hooks/useMatchMedia'
import { Dialog, DropdownMenu } from 'radix-ui'
import { ChevronLeft, MoreHorizontal, Plus, Search, SlidersHorizontal, UserRound, X } from 'lucide-react'
import { useCallback, useEffect, useState, type FormEvent } from 'react'
import { ConfirmDialog } from '@/components/ConfirmDialog'
import { Button } from '@/components/ui/button'
import { ApiError } from '@/services/api'
import {
  inviteEmployee,
  listEmployees,
  resendInvitation,
  revokeInvitation,
  updateEmployee,
  updateEmployeeStatus,
} from '@/services/employees'
import type { DirectoryEntry, DirectoryRole, DirectoryStatus } from '@/types/directory'

const statusLabel: Record<DirectoryStatus, string> = {
  active: 'Active',
  inactive: 'Inactive',
  invited: 'Invited',
  expired: 'Expired',
  revoked: 'Revoked',
}

const roleLabel: Record<DirectoryRole, string> = {
  admin: 'Admin',
  employee: 'Employee',
}

type ConfirmState = {
  title: string
  body: string
  confirmLabel: string
  action: () => Promise<string>
}

export function EmployeesPage() {
  const { employee } = useAuth()
  const narrow = useMatchMedia('(max-width: 800px)')
  const [items, setItems] = useState<DirectoryEntry[]>([])
  const [total, setTotal] = useState<number | null>(null)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)
  const [search, setSearch] = useState('')
  const [role, setRole] = useState<DirectoryRole | ''>('')
  const [status, setStatus] = useState<DirectoryStatus | ''>('')
  const [inviteOpen, setInviteOpen] = useState(false)
  const [editing, setEditing] = useState<DirectoryEntry | null>(null)
  const [confirm, setConfirm] = useState<ConfirmState | null>(null)
  const [pending, setPending] = useState(false)

  const load = useCallback(async () => {
    setLoading(true)
    setError(null)

    try {
      const body = await listEmployees({ search, role, status })
      setItems(body.data.items)
      setTotal(body.data.total)
    } catch (caught) {
      setError(caught instanceof ApiError ? caught.message : 'Unable to load employees.')
    } finally {
      setLoading(false)
    }
  }, [search, role, status])

  useEffect(() => {
    const handle = window.setTimeout(() => {
      void load()
    }, 200)

    return () => {
      window.clearTimeout(handle)
    }
  }, [load])

  const run = async (action: () => Promise<string>) => {
    if (pending) return
    setPending(true)
    setError(null)

    try {
      const result = await action()
      notify(result)
      setInviteOpen(false)
      setEditing(null)
      setConfirm(null)
      await load()
    } catch {
      // Delivery can fail after the invitation has already been saved.
      await load()
    } finally {
      setPending(false)
    }
  }

  const showMobileForm = narrow && (inviteOpen || Boolean(editing))
  const filteredList = !search.trim() && !role && !status && total === items.length
  const activeAdmins = items.filter(
    (entry) => entry.kind === 'account' && entry.role === 'admin' && entry.status === 'active',
  )
  const soleAdminId = filteredList && activeAdmins.length === 1 ? activeAdmins[0]?.id : null

  return (
    <section className="employees-page">
      <div className={showMobileForm ? 'hidden' : undefined}>
      <header className="page-heading employees-heading">
        <div className="employees-title">
          <h1>Employees</h1>
          {total !== null ? (
            <span className="vendor-count-pill" aria-label={`${total} matching employees`}>
              {total}
            </span>
          ) : null}
        </div>
        <Button
          type="button"
          className="employees-add h-9 rounded-md px-3"
          aria-label="Invite Employee"
          title="Invite Employee"
          onClick={() => setInviteOpen(true)}
        >
          <Plus />
          <span className="employees-add-label">Invite Employee</span>
        </Button>
      </header>
      <div className="panel employees-panel">
        <header className="employees-directory-heading">
          <h2>Directory access</h2>
        </header>
        <div className="employee-toolbar">
          <label className="vendor-search">
            <Search size={16} />
            <input
              value={search}
              onChange={(event) => setSearch(event.target.value)}
              placeholder={narrow ? 'Search employees...' : 'Search name or email'}
              aria-label="Search employees"
            />
          </label>
          {narrow ? (
            <EmployeeFilterSheet
              role={role}
              status={status}
              onApply={(nextRole, nextStatus) => {
                setRole(nextRole)
                setStatus(nextStatus)
              }}
            />
          ) : null}
        </div>
        <div className="filters">
          <label className="relative">
            <Search size={16} className="absolute left-3 top-3 text-muted-foreground" />
            <input
              value={search}
              onChange={(event) => setSearch(event.target.value)}
              placeholder="Search name or email"
              aria-label="Search employees"
              className="w-full pl-9"
            />
          </label>
          <DirectorySelect
            label="Filter by role"
            value={role}
            options={{ '': 'All roles', ...roleLabel }}
            onChange={setRole}
          />
          <DirectorySelect
            label="Filter by status"
            value={status}
            options={{ '': 'All statuses', ...statusLabel }}
            onChange={setStatus}
          />
        </div>

        {error ? (
          <p role="alert" className="px-4 pb-3 text-sm text-destructive">
            {error}
          </p>
        ) : null}

        <div className="overflow-x-auto border-t">
          <table className="people-table w-full min-w-[720px] text-left text-sm">
            <thead className="border-b border-border text-muted-foreground">
              <tr>
                <th className="px-4 py-3 font-medium">Name</th>
                <th className="px-4 py-3 font-medium">Email address</th>
                <th className="px-4 py-3 font-medium">Role</th>
                <th className="px-4 py-3 font-medium">Status</th>
                <th className="px-4 py-3 font-medium">Date</th>
                <th className="px-4 py-3 font-medium">Actions</th>
              </tr>
            </thead>
            <tbody>
              {loading ? (
                <tr>
                  <td className="px-4 py-8 text-muted-foreground" colSpan={6}>
                    Loading employees
                  </td>
                </tr>
              ) : null}
              {!loading && items.length === 0 ? (
                <tr>
                  <td className="px-4 py-8 text-muted-foreground" colSpan={6}>
                    No employees match these filters.
                  </td>
                </tr>
              ) : null}
              {!loading
                ? items.map((entry) => (
                    <tr
                      key={`${entry.kind}-${entry.id}`}
                      className="border-b border-border last:border-0"
                    >
                      <td data-label="Name" className="px-4 py-3 font-medium">
                        {entry.name}
                      </td>
                      <td data-label="Email" className="px-4 py-3">
                        {entry.email}
                      </td>
                      <td data-label="Role" className="px-4 py-3">
                        {roleLabel[entry.role]}
                      </td>
                      <td data-label="Status" className="px-4 py-3">
                        <span className="state" data-status={entry.status}>
                          {statusLabel[entry.status]}
                        </span>
                        {entry.delivery === 'failed' ? ' · Email not sent' : ''}
                      </td>
                      <td data-label="Date" className="px-4 py-3 text-muted-foreground">
                        {new Date(entry.date).toLocaleDateString()}
                      </td>
                      <td data-label="Actions" className="px-4 py-3">
                        <div className="flex gap-3">
                          {entry.kind === 'account' ? (
                            <>
                              <TextButton onClick={() => setEditing(entry)}>Edit</TextButton>
                              <TextButton
                                onClick={() =>
                                  setConfirm({
                                    title:
                                      entry.status === 'active'
                                        ? 'Deactivate employee'
                                        : 'Activate employee',
                                    body:
                                      entry.status === 'active'
                                        ? `${entry.name} will no longer be able to sign in.`
                                        : `${entry.name} will be able to sign in again.`,
                                    confirmLabel:
                                      entry.status === 'active' ? 'Deactivate' : 'Activate',
                                    action: async () => {
                                      await updateEmployeeStatus(
                                        entry.id,
                                        entry.status !== 'active',
                                      )
                                      return entry.status === 'active'
                                        ? 'Employee deactivated'
                                        : 'Employee activated'
                                    },
                                  })
                                }
                              >
                                {entry.status === 'active' ? 'Deactivate' : 'Activate'}
                              </TextButton>
                            </>
                          ) : null}
                          {entry.kind === 'invitation' && entry.status !== 'revoked' ? (
                            <>
                              <TextButton
                                disabled={pending}
                                onClick={() =>
                                  void run(async () => {
                                    await resendInvitation(entry.id)
                                    return 'Invitation sent'
                                  })
                                }
                              >
                                Resend
                              </TextButton>
                              <TextButton
                                onClick={() =>
                                  setConfirm({
                                    title: 'Revoke invitation',
                                    body: `${entry.email} will not be able to accept this invitation.`,
                                    confirmLabel: 'Revoke',
                                    action: async () => {
                                      await revokeInvitation(entry.id)
                                      return 'Invitation revoked'
                                    },
                                  })
                                }
                              >
                                Revoke
                              </TextButton>
                            </>
                          ) : null}
                        </div>
                      </td>
                    </tr>
                  ))
                : null}
            </tbody>
          </table>
        </div>
        <ul className="employee-cards">
          {loading ? <li className="employee-card-note">Loading employees</li> : null}
          {!loading && items.length === 0 ? (
            <li className="employee-card-note">No employees match these filters.</li>
          ) : null}
          {!loading
            ? items.map((entry) => {
                const self = entry.kind === 'account' && entry.id === employee?.id
                const lastAdmin = entry.id === soleAdminId && entry.status === 'active'
                const dateLabel = entry.kind === 'account' ? 'Joined' : 'Invited'

                return (
                  <li key={`${entry.kind}-${entry.id}`} className="employee-card">
                    <span className="employee-avatar" aria-hidden="true">
                      {initials(entry.name)}
                    </span>
                    <div className="employee-card-copy">
                      <p className="employee-card-name">
                        {entry.name}
                        {self ? <span className="employee-you">You</span> : null}
                      </p>
                      <p className="employee-card-email">{entry.email}</p>
                      <div className="employee-card-meta">
                        <span className="employee-role-chip">{roleLabel[entry.role]}</span>
                        <span className="state" data-status={entry.status}>
                          {statusLabel[entry.status]}
                        </span>
                        {entry.delivery === 'failed' ? (
                          <span className="employee-delivery">Email not sent</span>
                        ) : null}
                      </div>
                      <p className="employee-card-date">
                        {dateLabel} {new Date(entry.date).toLocaleDateString()}
                      </p>
                    </div>
                    <EmployeeMenu
                      entry={entry}
                      pending={pending}
                      hideAccessChange={self || lastAdmin}
                      onEdit={() => setEditing(entry)}
                      onStatus={() =>
                        setConfirm({
                          title: entry.status === 'active' ? 'Deactivate employee' : 'Activate employee',
                          body:
                            entry.status === 'active'
                              ? `${entry.name} will no longer be able to sign in.`
                              : `${entry.name} will be able to sign in again.`,
                          confirmLabel: entry.status === 'active' ? 'Deactivate' : 'Activate',
                          action: async () => {
                            await updateEmployeeStatus(entry.id, entry.status !== 'active')
                            return entry.status === 'active' ? 'Employee deactivated' : 'Employee activated'
                          },
                        })
                      }
                      onResend={() =>
                        void run(async () => {
                          await resendInvitation(entry.id)
                          return 'Invitation sent'
                        })
                      }
                      onRevoke={() =>
                        setConfirm({
                          title: 'Revoke invitation',
                          body: `${entry.email} will not be able to accept this invitation.`,
                          confirmLabel: 'Revoke',
                          action: async () => {
                            await revokeInvitation(entry.id)
                            return 'Invitation revoked'
                          },
                        })
                      }
                    />
                  </li>
                )
              })
            : null}
        </ul>
      </div>
      </div>

      {inviteOpen ? (
        <EmployeeForm
          presentation={showMobileForm ? 'screen' : 'dialog'}
          mode="invite"
          pending={pending}
          onCancel={() => setInviteOpen(false)}
          onSubmit={(input) =>
            void run(async () => {
              await inviteEmployee(input)
              return 'Invitation sent'
            })
          }
        />
      ) : null}
      {editing ? (
        <EmployeeForm
          presentation={showMobileForm ? 'screen' : 'dialog'}
          mode="edit"
          entry={editing}
          pending={pending}
          onCancel={() => setEditing(null)}
          onSubmit={(input) => {
            const save = async () => {
              await updateEmployee(editing.id, { name: input.name, role: input.role })
              return 'Employee updated'
            }

            if (input.role !== editing.role) {
              setEditing(null)
              setConfirm({
                title: 'Change role',
                body: `${editing.name} will become ${roleLabel[input.role].toLowerCase()}.`,
                confirmLabel: 'Change role',
                action: save,
              })
              return
            }

            void run(save)
          }}
        />
      ) : null}
      {confirm ? (
        <ConfirmDialog
          title={confirm.title}
          body={confirm.body}
          confirmLabel={confirm.confirmLabel}
          pending={pending}
          onCancel={() => setConfirm(null)}
          onConfirm={() => void run(confirm.action)}
        />
      ) : null}
    </section>
  )
}

function initials(name: string): string {
  const letters = name
    .trim()
    .split(/\s+/)
    .slice(0, 2)
    .map((part) => part[0] ?? '')
    .join('')
    .toUpperCase()

  return letters || '?'
}

function EmployeeFilterSheet({
  role,
  status,
  onApply,
}: {
  role: DirectoryRole | ''
  status: DirectoryStatus | ''
  onApply: (role: DirectoryRole | '', status: DirectoryStatus | '') => void
}) {
  const [open, setOpen] = useState(false)
  const [draftRole, setDraftRole] = useState<DirectoryRole | ''>(role)
  const [draftStatus, setDraftStatus] = useState<DirectoryStatus | ''>(status)
  const count = (role ? 1 : 0) + (status ? 1 : 0)
  const roles: { value: DirectoryRole | ''; label: string }[] = [
    { value: '', label: 'All roles' },
    { value: 'admin', label: 'Admin' },
    { value: 'employee', label: 'Employee' },
  ]
  const statuses: { value: DirectoryStatus | ''; label: string }[] = [
    { value: '', label: 'All statuses' },
    ...Object.entries(statusLabel).map(([value, label]) => ({
      value: value as DirectoryStatus,
      label,
    })),
  ]

  return (
    <Dialog.Root
      open={open}
      onOpenChange={(next) => {
        if (next) {
          setDraftRole(role)
          setDraftStatus(status)
        }
        setOpen(next)
      }}
    >
      <Dialog.Trigger
        type="button"
        className="employee-filter-button directory-control inline-flex shrink-0 items-center justify-center"
        aria-label={count > 0 ? `Filters, ${count} active` : 'Filters'}
      >
        <SlidersHorizontal size={16} />
        <span className="vendor-filter-label">Filters</span>
        {count > 0 ? <span className="vendor-filter-count">{count}</span> : null}
      </Dialog.Trigger>
      <Dialog.Portal>
        <Dialog.Overlay className="more-overlay" />
        <Dialog.Content className="vendor-filter-sheet fixed z-[70] flex flex-col bg-white text-sm shadow-[0_-8px_24px_#00000014]">
          <div className="flex items-center justify-between gap-3 px-3 pt-3">
            <Dialog.Title className="font-medium">Filters</Dialog.Title>
            <Dialog.Close
              type="button"
              className="grid size-11 place-items-center rounded-md text-neutral-500 hover:bg-neutral-100 hover:text-black"
              aria-label="Close filters"
            >
              <X size={16} />
            </Dialog.Close>
          </div>
          <div className="grid min-h-0 flex-1 gap-4 overflow-y-auto px-3 py-3">
            <div className="grid gap-2" role="radiogroup" aria-label="Role">
              <p className="text-xs font-medium text-neutral-500">Role</p>
              {roles.map((option) => (
                <button
                  key={option.label}
                  type="button"
                  role="radio"
                  aria-checked={draftRole === option.value}
                  className="employee-filter-option"
                  data-checked={draftRole === option.value ? '' : undefined}
                  onClick={() => setDraftRole(option.value)}
                >
                  {option.label}
                </button>
              ))}
            </div>
            <div className="grid gap-2" role="radiogroup" aria-label="Status">
              <p className="text-xs font-medium text-neutral-500">Status</p>
              {statuses.map((option) => (
                <button
                  key={option.label}
                  type="button"
                  role="radio"
                  aria-checked={draftStatus === option.value}
                  className="employee-filter-option"
                  data-checked={draftStatus === option.value ? '' : undefined}
                  onClick={() => setDraftStatus(option.value)}
                >
                  {option.label}
                </button>
              ))}
            </div>
          </div>
          <div className="flex items-center justify-between gap-2 border-t px-3 py-3">
            <button
              type="button"
              className="h-11 px-1 text-sm font-medium disabled:text-neutral-400"
              disabled={!draftRole && !draftStatus && !role && !status}
              onClick={() => {
                setDraftRole('')
                setDraftStatus('')
              }}
            >
              Clear All
            </button>
            <Button
              type="button"
              className="h-11 rounded-md px-3"
              onClick={() => {
                onApply(draftRole, draftStatus)
                setOpen(false)
              }}
            >
              Apply Filters
            </Button>
          </div>
        </Dialog.Content>
      </Dialog.Portal>
    </Dialog.Root>
  )
}

function EmployeeMenu({
  entry,
  pending,
  hideAccessChange,
  onEdit,
  onStatus,
  onResend,
  onRevoke,
}: {
  entry: DirectoryEntry
  pending: boolean
  hideAccessChange: boolean
  onEdit: () => void
  onStatus: () => void
  onResend: () => void
  onRevoke: () => void
}) {
  const accountActions = entry.kind === 'account'
  const invitationActions = entry.kind === 'invitation' && entry.status !== 'revoked'
  const showStatus = accountActions && !(hideAccessChange && entry.status === 'active')

  if (!accountActions && !invitationActions) {
    return null
  }

  return (
    <DropdownMenu.Root>
      <DropdownMenu.Trigger
        type="button"
        aria-label={`Actions for ${entry.name}`}
        className="employee-menu grid place-items-center rounded-full text-neutral-600 hover:bg-neutral-100 hover:text-black"
      >
        <MoreHorizontal size={16} />
      </DropdownMenu.Trigger>
      <DropdownMenu.Portal>
        <DropdownMenu.Content
          align="end"
          sideOffset={4}
          className="z-40 min-w-44 rounded-lg border bg-white p-1 text-sm shadow-[0_4px_16px_#00000012]"
        >
          {accountActions ? (
            <DropdownMenu.Item
              className="cursor-pointer rounded-md px-2 py-2 outline-none data-highlighted:bg-neutral-100"
              onSelect={onEdit}
            >
              Edit
            </DropdownMenu.Item>
          ) : null}
          {showStatus ? (
            <DropdownMenu.Item
              className="cursor-pointer rounded-md px-2 py-2 outline-none data-highlighted:bg-neutral-100"
              onSelect={onStatus}
            >
              {entry.status === 'active' ? 'Deactivate' : 'Activate'}
            </DropdownMenu.Item>
          ) : null}
          {invitationActions ? (
            <>
              <DropdownMenu.Item
                className="cursor-pointer rounded-md px-2 py-2 outline-none data-highlighted:bg-neutral-100"
                disabled={pending}
                onSelect={onResend}
              >
                Resend Invitation
              </DropdownMenu.Item>
              <DropdownMenu.Item
                className="cursor-pointer rounded-md px-2 py-2 outline-none data-highlighted:bg-neutral-100"
                onSelect={onRevoke}
              >
                Revoke Invitation
              </DropdownMenu.Item>
            </>
          ) : null}
        </DropdownMenu.Content>
      </DropdownMenu.Portal>
    </DropdownMenu.Root>
  )
}

function TextButton({
  children,
  onClick,
  disabled,
}: {
  children: string
  onClick: () => void
  disabled?: boolean
}) {
  return (
    <button
      type="button"
      className="text-sm text-[#066ac9] font-medium underline-offset-4 hover:underline"
      disabled={disabled}
      onClick={onClick}
    >
      {children}
    </button>
  )
}

function EmployeeForm({
  presentation,
  mode,
  entry,
  pending,
  onCancel,
  onSubmit,
}: {
  presentation: 'screen' | 'dialog'
  mode: 'invite' | 'edit'
  entry?: DirectoryEntry
  pending: boolean
  onCancel: () => void
  onSubmit: (input: { name: string; email: string; role: DirectoryRole }) => void
}) {
  const initialName = mode === 'edit' ? (entry?.name ?? '') : ''
  const initialEmail = mode === 'edit' ? (entry?.email ?? '') : ''
  const initialRole: DirectoryRole = mode === 'edit' ? (entry?.role ?? 'employee') : 'employee'
  const [name, setName] = useState(initialName)
  const [email, setEmail] = useState(initialEmail)
  const [role, setRole] = useState<DirectoryRole>(initialRole)
  const dirty = name !== initialName || email !== initialEmail || role !== initialRole
  const title = mode === 'invite' ? 'Invite Employee' : 'Edit Employee'
  const fieldId = mode === 'invite' ? 'invite' : 'edit'

  useEffect(() => {
    if (!dirty || pending) return
    const onLeave = (event: BeforeUnloadEvent) => {
      event.preventDefault()
    }
    window.addEventListener('beforeunload', onLeave)
    return () => window.removeEventListener('beforeunload', onLeave)
  }, [dirty, pending])

  const requestClose = () => {
    if (pending) return
    if (dirty && !window.confirm('Leave this form? Your unsaved changes will be lost.')) return
    onCancel()
  }

  const submit = (event: FormEvent) => {
    event.preventDefault()
    onSubmit({ name: name.trim(), email: email.trim(), role })
  }

  const fields = (
    <section>
      <header className="form-section-heading">
        <h2>
          <UserRound aria-hidden="true" />
          Employee
        </h2>
      </header>
      <div className="employee-form-fields">
        <FloatingInput
          id={`${fieldId}-name`}
          label="Full Name"
          required
          autoComplete="name"
          value={name}
          onChange={(event) => setName(event.target.value)}
        />
        <FloatingInput
          id={`${fieldId}-email`}
          label="Email Address"
          type="email"
          required={mode === 'invite'}
          disabled={mode === 'edit'}
          autoComplete="email"
          value={email}
          onChange={(event) => setEmail(event.target.value)}
        />
        <DirectorySelect
          label="Role"
          fieldLabel="Role"
          id={`${fieldId}-role`}
          required
          value={role}
          options={{ employee: roleLabel.employee, admin: roleLabel.admin }}
          onChange={setRole}
        />
      </div>
    </section>
  )

  const actions = (
    <div
      className={
        presentation === 'screen'
          ? 'form-actions'
          : 'flex justify-end gap-2 border-t px-5 py-4 [&_button]:h-9 [&_button]:rounded-md [&_button]:px-3'
      }
    >
      <Button type="button" variant="outline" onClick={requestClose} disabled={pending}>
        Cancel
      </Button>
      <Button type="submit" busy={pending}>
        {pending ? (mode === 'invite' ? 'Sending' : 'Saving') : mode === 'invite' ? 'Send Invitation' : 'Save Changes'}
      </Button>
    </div>
  )

  const form = (
    <form className="employee-form" onSubmit={submit}>
      {fields}
      {actions}
    </form>
  )

  if (presentation === 'screen') {
    return (
      <div className="employee-form-page">
        <header className="form-bar">
          <button type="button" aria-label="Back" onClick={requestClose}>
            <ChevronLeft aria-hidden="true" />
          </button>
          <h1>{title}</h1>
        </header>
        {form}
      </div>
    )
  }

  return (
    <Dialog.Root
      open
      onOpenChange={(open) => {
        if (!open) requestClose()
      }}
    >
      <Dialog.Portal>
        <Dialog.Overlay className="fixed inset-0 z-20 bg-black/25" />
        <Dialog.Content
          aria-describedby={undefined}
          className="fixed left-1/2 top-1/2 z-30 max-h-[90dvh] w-[min(420px,92vw)] -translate-x-1/2 -translate-y-1/2 overflow-y-auto rounded-xl border bg-white text-sm tracking-[-0.015em] shadow-xl"
        >
          <header className="flex items-center justify-between border-b px-5 py-3">
            <Dialog.Title className="text-base font-semibold">{title}</Dialog.Title>
            <Dialog.Close
              type="button"
              aria-label="Close"
              disabled={pending}
              className="grid size-8 place-items-center rounded-md text-neutral-500 hover:bg-neutral-100"
            >
              <X size={17} />
            </Dialog.Close>
          </header>
          {form}
        </Dialog.Content>
      </Dialog.Portal>
    </Dialog.Root>
  )
}
