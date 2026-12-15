import { notify } from '@/lib/feedback'
import { DirectorySelect } from '@/components/ui/DirectorySelect'
import { Dialog } from 'radix-ui'
import { Plus, Search, X } from 'lucide-react'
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

const fieldClass = 'directory-control mt-1.5 w-full px-3'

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

  return (
    <section>
      <header className="page-heading">
        <h1>Employees</h1>
        <Button type="button" className="h-9 rounded-md px-3" onClick={() => setInviteOpen(true)}>
          <Plus /> Invite Employee
        </Button>
      </header>
      <div className="panel">
        <header>
          <h2>Directory access</h2>
        </header>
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
    <Dialog.Root
      open
      onOpenChange={(open) => {
        if (!open && !pending) onCancel()
      }}
    >
      <Dialog.Portal>
        <Dialog.Overlay className="fixed inset-0 z-20 bg-black/25" />
        <Dialog.Content
          aria-describedby={undefined}
          className="fixed left-1/2 top-1/2 z-30 max-h-[90dvh] w-[min(420px,92vw)] -translate-x-1/2 -translate-y-1/2 overflow-y-auto rounded-xl border bg-white text-sm tracking-[-0.015em] shadow-xl"
        >
          <form onSubmit={submit}>
            <header className="flex items-center justify-between border-b px-5 py-3">
              <Dialog.Title className="text-base font-semibold">Invite Employee</Dialog.Title>
              <Dialog.Close
                type="button"
                aria-label="Close"
                disabled={pending}
                className="grid size-8 place-items-center rounded-md text-neutral-500 hover:bg-neutral-100"
              >
                <X size={17} />
              </Dialog.Close>
            </header>
            <div className="px-5 pb-5">
              <label className="mt-4 block text-sm font-medium" htmlFor="invite-name">
                Full name
                <input
                  id="invite-name"
                  value={name}
                  onChange={(event) => setName(event.target.value)}
                  required
                  className={fieldClass}
                />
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
              </label>
              <DirectorySelect
                label="Role"
                id="invite-role"
                className="mt-1.5 w-full"
                value={role}
                options={{ employee: roleLabel.employee, admin: roleLabel.admin }}
                onChange={setRole}
              />
            </div>
            <div className="flex justify-end gap-2 border-t px-5 py-4 [&_button]:h-9 [&_button]:rounded-md [&_button]:px-3">
              <Button type="button" variant="outline" onClick={onCancel} disabled={pending}>
                Cancel
              </Button>
              <Button type="submit" busy={pending}>
                {pending ? 'Sending' : 'Send Invitation'}
              </Button>
            </div>
          </form>
        </Dialog.Content>
      </Dialog.Portal>
    </Dialog.Root>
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
    <Dialog.Root
      open
      onOpenChange={(open) => {
        if (!open && !pending) onCancel()
      }}
    >
      <Dialog.Portal>
        <Dialog.Overlay className="fixed inset-0 z-20 bg-black/25" />
        <Dialog.Content
          aria-describedby={undefined}
          className="fixed left-1/2 top-1/2 z-30 max-h-[90dvh] w-[min(420px,92vw)] -translate-x-1/2 -translate-y-1/2 overflow-y-auto rounded-xl border bg-white text-sm tracking-[-0.015em] shadow-xl"
        >
          <form
            onSubmit={(event) => {
              event.preventDefault()
              onSubmit({ name: name.trim(), role })
            }}
          >
            <header className="flex items-center justify-between border-b px-5 py-3">
              <Dialog.Title className="text-base font-semibold">Edit employee</Dialog.Title>
              <Dialog.Close
                type="button"
                aria-label="Close"
                disabled={pending}
                className="grid size-8 place-items-center rounded-md text-neutral-500 hover:bg-neutral-100"
              >
                <X size={17} />
              </Dialog.Close>
            </header>
            <div className="px-5 pb-5">
              <p className="mt-1 text-sm text-muted-foreground">{entry.email}</p>
              <label className="mt-4 block text-sm font-medium" htmlFor="edit-name">
                Full name
                <input
                  id="edit-name"
                  value={name}
                  onChange={(event) => setName(event.target.value)}
                  required
                  className={fieldClass}
                />
              </label>
              <label className="mt-4 block text-sm font-medium" htmlFor="edit-role">
                Role
              </label>
              <DirectorySelect
                label="Role"
                id="edit-role"
                className="mt-1.5 w-full"
                value={role}
                options={{ employee: roleLabel.employee, admin: roleLabel.admin }}
                onChange={setRole}
              />
            </div>
            <div className="flex justify-end gap-2 border-t px-5 py-4 [&_button]:h-9 [&_button]:rounded-md [&_button]:px-3">
              <Button type="button" variant="outline" onClick={onCancel} disabled={pending}>
                Cancel
              </Button>
              <Button type="submit" busy={pending}>
                {pending ? 'Saving' : 'Save'}
              </Button>
            </div>
          </form>
        </Dialog.Content>
      </Dialog.Portal>
    </Dialog.Root>
  )
}
