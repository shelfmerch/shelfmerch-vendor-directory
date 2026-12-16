import { ChartNoAxesColumn, Store, Tags, Users } from 'lucide-react'

const navigation = [
  ['Dashboard', ChartNoAxesColumn],
  ['Suppliers', Store],
  ['Categories', Tags],
  ['Users', Users],
] as const

const suppliers = [
  ['Indigo Prints', 'Apparel', '#fce4ea'],
  ['Urban Totes', 'Bags', '#e7efce'],
  ['Clay Studio', 'Mugs', '#dbeafe'],
  ['Vista Gifts', 'Gifts', '#ede9fe'],
  ['Atlas Pack', 'Packaging', '#f5eadc'],
]

const totals = [
  ['Active suppliers', 85],
  ['Inactive suppliers', 0],
  ['Total suppliers', 85],
  ['Active categories', 20],
]

// The viewBox matches the desk photo so the screen scales with the laptop.
export function WorkspacePreview() {
  return (
    <svg className="workspace-preview" viewBox="0 0 1672 941" aria-hidden="true">
      <g transform="translate(614 490)" fontSize="8" fill="#111827" fontWeight="500">
        <rect width="445" height="247" fill="#fcfcfd" />
        <rect width="80" height="247" fill="#f2f2f3" />
        <image href="/shelfmerch.png" x="7" y="10" width="64" height="11" />
        <text x="8" y="39" fill="#60646b">Overview</text>
        <rect x="3" y="45" width="74" height="19" rx="3" fill="#dfdfe1" />
        <text x="8" y="121" fill="#60646b">Manage access</text>
        {navigation.map(([label, Icon], i) => (
          <g key={label} transform={`translate(8 ${50 + i * 21 + (i === 3 ? 19 : 0)})`}>
            <Icon size={10} />
            <text x="14" y="8">{label}</text>
          </g>
        ))}
        <text x="91" y="23" fontWeight="700" fontSize="15">Dashboard</text>
        <g fill="white" stroke="#e1e3e8">
          <rect x="90" y="34" width="222" height="146" rx="4" />
          <rect x="90" y="187" width="222" height="51" rx="4" />
          <rect x="319" y="34" width="118" height="93" rx="4" />
          <rect x="319" y="134" width="118" height="57" rx="4" />
          <path d="M90 54h222 M319 54h118 M319 154h118 M90 205h222" />
        </g>
        <g fontWeight="600" fontSize="9">
          <text x="98" y="47">Recent suppliers</text>
          <text x="326" y="47">Directory overview</text>
          <text x="326" y="147">Quick links</text>
          <text x="98" y="199">Supplier categories</text>
        </g>
        <g fill="#0466cc">
          <text x="304" y="47" textAnchor="end">View all suppliers ›</text>
          <text x="326" y="168">Supplier directory ›</text>
          <text x="326" y="182">Manage users ›</text>
          {['Apparel', 'Bags', 'Gifts', 'Mugs', 'Hoodies', 'Printing', 'Caps', 'T-Shirts'].map((label, i) => (
            <g key={label} transform={`translate(${98 + (i % 4) * 53} ${209 + Math.floor(i / 4) * 13})`}>
              <Tags size={8} color="#747984" />
              <text x="11" y="7">{label}</text>
            </g>
          ))}
        </g>
        {suppliers.map(([name, category, color], i) => (
          <g key={name} transform={`translate(98 ${54 + i * 25})`}>
            {i > 0 && <path d="M-8 0h222" stroke="#ececef" />}
            <text y="15" fontWeight="600" fontSize="9">{name}</text>
            <rect x="83" y="6" width="51" height="13" rx="3" fill={color} />
            <text x="108" y="15" textAnchor="middle">{category}</text>
            <text x="173" y="15" fill="#087346">● Active</text>
          </g>
        ))}
        {totals.map(([label, count], i) => (
          <g key={label} transform={`translate(326 ${69 + i * 16})`} fontWeight={i === 2 ? 700 : 500}>
            <text>{label}</text>
            <text x="103" textAnchor="end">{count}</text>
          </g>
        ))}
      </g>
    </svg>
  )
}
