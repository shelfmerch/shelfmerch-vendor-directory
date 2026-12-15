export type DirectoryStatus = 'active' | 'inactive' | 'invited' | 'expired' | 'revoked'
export type DirectoryRole = 'admin' | 'employee'

export type DirectoryEntry = {
  id: string
  kind: 'account' | 'invitation'
  name: string
  email: string
  role: DirectoryRole
  status: DirectoryStatus
  date: string
  delivery: 'sent' | 'failed' | null
}

export type DirectoryPage = {
  success: true
  data: {
    items: DirectoryEntry[]
    page: number
    pageSize: number
    total: number
  }
}
