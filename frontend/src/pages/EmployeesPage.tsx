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

const fieldClass =
  'mt-2 h-11 w-full rounded-lg border border-border bg-white px-3 text-sm outline-none focus-visible:ring-2 focus-visible:ring-primary/15'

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
  const [items, setItems] = useState<DirectoryEntry[]>([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)
  const [notice, setNotice] = useState<string | null>(null)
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
    setPending(true)
    setError(null)
    setNotice(null)

    try {
      setNotice(await action())
      setInviteOpen(false)
      setEditing(null)
      setConfirm(null)
      await load()
    } catch (caught) {
      setError(caught instanceof ApiError ? caught.message : 'The request could not be completed.')
      await load()
    } finally {
      setPending(false)
    }
  }

  return (
    <section>
      <div className="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <h2 className="text-2xl font-semibold tracking-tight">Employees</h2>
          <p className="mt-2 text-sm text-muted-foreground">
            Manage who can access your vendor directory.
          </p>
        </div>
        <Button type="button" className="h-11" onClick={() => setInviteOpen(true)}>
          Invite Employee
        </Button>
      </div>

      <div className="mt-6 grid gap-3 sm:grid-cols-3">
        <input
          value={search}
          onChange={(event) => setSearch(event.target.value)}
          placeholder="Search name or email"
          aria-label="Search employees"
          className="h-11 rounded-lg border border-border bg-white px-3 text-sm outline-none"
        />
        <select
          aria-label="Filter by role"
          value={role}
          onChange={(event) => setRole(event.target.value as DirectoryRole | '')}
          className="h-11 rounded-lg border border-border bg-white px-3 text-sm"
        >
          <option value="">All roles</option>
          <option value="admin">Admin</option>
          <option value="employee">Employee</option>
        </select>
        <select
          aria-label="Filter by status"
          value={status}
          onChange={(event) => setStatus(event.target.value as DirectoryStatus | '')}
          className="h-11 rounded-lg border border-border bg-white px-3 text-sm"
        >
          <option value="">All statuses</option>
          <option value="active">Active</option>
          <option value="invited">Invited</option>
          <option value="expired">Expired</option>
          <option value="inactive">Inactive</option>
          <option value="revoked">Revoked</option>
        </select>
      </div>

      {notice ? <p className="mt-4 text-sm">{notice}</p> : null}
      {error ? (
        <p role="alert" className="mt-4 text-sm text-destructive">
          {error}
        </p>
      ) : null}

      <div className="mt-6 overflow-x-auto rounded-xl border border-border bg-white">
        <table className="w-full min-w-[720px] text-left text-sm">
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
                  <tr key={`${entry.kind}-${entry.id}`} className="border-b border-border last:border-0">
                    <td className="px-4 py-3 font-medium">{entry.name}</td>
                    <td className="px-4 py-3">{entry.email}</td>
                    <td className="px-4 py-3">{roleLabel[entry.role]}</td>
                    <td className="px-4 py-3">
                      {statusLabel[entry.status]}
                      {entry.delivery === 'failed' ? ' · Email not sent' : ''}
                    </td>
                    <td className="px-4 py-3 text-muted-foreground">
                      {new Date(entry.date).toLocaleDateString()}
                    </td>
                    <td className="px-4 py-3">
                      <div className="flex flex-wrap gap-2">
                        {entry.kind === 'account' ? (
                          <>
                            <TextButton onClick={() => setEditing(entry)}>Edit</TextButton>
                            <TextButton
                              onClick={() =>
                                setConfirm({
                                  title: entry.status === 'active' ? 'Deactivate employee' : 'Activate employee',
                                  body:
                                    entry.status === 'active'
                                      ? `${entry.name} will no longer be able to sign in.`
                                      : `${entry.name} will be able to sign in again.`,
                                  confirmLabel: entry.status === 'active' ? 'Deactivate' : 'Activate',
                                  action: async () => {
                                    await updateEmployeeStatus(entry.id, entry.status !== 'active')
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

      {inviteOpen ? (
        <InviteDialog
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
        <EditDialog
          entry={editing}
          pending={pending}
          onCancel={() => setEditing(null)}
          onSubmit={(input) => {
            const save = async () => {
              await updateEmployee(editing.id, input)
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

function TextButton({ children, onClick }: { children: string; onClick: () => void }) {
  return (
    <button type="button" className="text-sm font-medium underline-offset-4 hover:underline" onClick={onClick}>
      {children}
    </button>
  )
}

function InviteDialog({
  pending,
  onCancel,
  onSubmit,
}: {
  pending: boolean
  onCancel: () => void
  onSubmit: (input: { name: string; email: string; role: DirectoryRole }) => void
}) {
  const [name, setName] = useState('')
  const [email, setEmail] = useState('')
  const [role, setRole] = useState<DirectoryRole>('employee')

  const submit = (event: FormEvent) => {
    event.preventDefault()
    onSubmit({ name: name.trim(), email: email.trim(), role })
  }

  return (
    <div className="fixed inset-0 z-20 flex items-end justify-center bg-black/30 px-4 py-6 sm:items-center">
      <form
        role="dialog"
        aria-labelledby="invite-title"
        onSubmit={submit}
        className="w-full max-w-md rounded-xl border border-border bg-white p-6 shadow-sm"
      >
        <h2 id="invite-title" className="text-lg font-semibold">
          Invite Employee
        </h2>
        <label className="mt-4 block text-sm font-medium" htmlFor="invite-name">
          Full name
          <input id="invite-name" value={name} onChange={(event) => setName(event.target.value)} required className={fieldClass} />
        </label>
        <label className="mt-4 block text-sm font-medium" htmlFor="invite-email">
          Email address
          <input
            id="invite-email"
            type="email"
            value={email}
            onChange={(event) => setEmail(event.target.value)}
            required
            className={fieldClass}
          />
        </label>
        <label className="mt-4 block text-sm font-medium" htmlFor="invite-role">
          Role
          <select
            id="invite-role"
            value={role}
            onChange={(event) => setRole(event.target.value as DirectoryRole)}
            className={fieldClass}
          >
            <option value="employee">Employee</option>
            <option value="admin">Admin</option>
          </select>
        </label>
        <div className="mt-6 flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
          <Button type="button" variant="outline" onClick={onCancel} disabled={pending}>
            Cancel
          </Button>
          <Button type="submit" disabled={pending}>
            {pending ? 'Sending' : 'Send Invitation'}
          </Button>
        </div>
      </form>
    </div>
  )
}

function EditDialog({
  entry,
  pending,
  onCancel,
  onSubmit,
}: {
  entry: DirectoryEntry
  pending: boolean
  onCancel: () => void
  onSubmit: (input: { name: string; role: DirectoryRole }) => void
}) {
  const [name, setName] = useState(entry.name)
  const [role, setRole] = useState<DirectoryRole>(entry.role)

  return (
    <div className="fixed inset-0 z-20 flex items-end justify-center bg-black/30 px-4 py-6 sm:items-center">
      <form
        role="dialog"
        aria-labelledby="edit-title"
        onSubmit={(event) => {
          event.preventDefault()
          onSubmit({ name: name.trim(), role })
        }}
        className="w-full max-w-md rounded-xl border border-border bg-white p-6 shadow-sm"
      >
        <h2 id="edit-title" className="text-lg font-semibold">
          Edit employee
        </h2>
        <p className="mt-1 text-sm text-muted-foreground">{entry.email}</p>
        <label className="mt-4 block text-sm font-medium" htmlFor="edit-name">
          Full name
          <input id="edit-name" value={name} onChange={(event) => setName(event.target.value)} required className={fieldClass} />
        </label>
        <label className="mt-4 block text-sm font-medium" htmlFor="edit-role">
          Role
          <select
            id="edit-role"
            value={role}
            onChange={(event) => setRole(event.target.value as DirectoryRole)}
            className={fieldClass}
          >
            <option value="employee">Employee</option>
            <option value="admin">Admin</option>
          </select>
        </label>
        <div className="mt-6 flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
          <Button type="button" variant="outline" onClick={onCancel} disabled={pending}>
            Cancel
          </Button>
          <Button type="submit" disabled={pending}>
            {pending ? 'Saving' : 'Save'}
          </Button>
        </div>
      </form>
    </div>
  )
}
