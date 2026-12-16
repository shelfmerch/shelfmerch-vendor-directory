export type CategoryTone = {
  background: string
  text: string
}

const namedTones: Record<string, CategoryTone> = {
  apparel: { background: '#f8e4e8', text: '#6b2d3c' },
  electronics: { background: '#e4e8f8', text: '#2e3a6b' },
  bags: { background: '#f6ead8', text: '#5c4320' },
  drinkware: { background: '#dff0f4', text: '#1e4e58' },
  stationery: { background: '#f7f0c8', text: '#5a4a12' },
  accessories: { background: '#f0e4f6', text: '#5a2e68' },
  'food & beverage': { background: '#f8e6d4', text: '#6a3e1c' },
  'corporate gifts': { background: '#e3f0e4', text: '#245232' },
  'home & living': { background: '#f3e4dc', text: '#5c382c' },
  'travel & lifestyle': { background: '#e2eef8', text: '#1e3f66' },
  packaging: { background: '#ece8e2', text: '#3f3a34' },
  other: { background: '#e8e8ee', text: '#333344' },
  't-shirts': { background: '#dff3e8', text: '#1b5a3a' },
  mugs: { background: '#f8e3d6', text: '#6b3a22' },
  caps: { background: '#f6efc0', text: '#53460e' },
  aprons: { background: '#d9f2ee', text: '#14564e' },
  'employee kits': { background: '#e8e6f4', text: '#3a3560' },
  hoodies: { background: '#e3eaf2', text: '#2c3e52' },
  backpacks: { background: '#e8eed8', text: '#3d4a22' },
}

const fallbackTones: CategoryTone[] = [
  { background: '#f4e4ea', text: '#5c2a3a' },
  { background: '#e6f0e4', text: '#234a28' },
  { background: '#e4eef6', text: '#1e3e5c' },
  { background: '#f6e8dc', text: '#5c3a1e' },
  { background: '#eee6f6', text: '#3e2a5c' },
  { background: '#e4f2ee', text: '#1a4a42' },
  { background: '#f6f0dc', text: '#4a4014' },
  { background: '#f0e4e4', text: '#5a3030' },
  { background: '#e6eaf2', text: '#2a3448' },
  { background: '#eaf2e0', text: '#344818' },
]

const categoryKey = (name: string): string => name.trim().replace(/\s+/g, ' ').toLowerCase()

const hashCategoryId = (id: string): number => {
  let hash = 2166136261

  for (let index = 0; index < id.length; index += 1) {
    hash ^= id.charCodeAt(index)
    hash = Math.imul(hash, 16777619)
  }

  return hash >>> 0
}

export const categoryTone = (id: string, name: string): CategoryTone => {
  const named = namedTones[categoryKey(name)]

  if (named) {
    return named
  }

  return fallbackTones[hashCategoryId(id) % fallbackTones.length] ?? fallbackTones[0]
}
