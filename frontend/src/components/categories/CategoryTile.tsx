import {
  ArrowUpRight,
  Backpack,
  Cap,
  ChefHat,
  Coffee,
  Gift,
  House,
  Laptop,
  Package,
  Pencil,
  Plane,
  Shirt,
  ShoppingBag,
  Tags,
  Users,
  UtensilsCrossed,
  Watch,
  type LucideIcon,
} from 'lucide-react'
import type { ReactNode } from 'react'
import { Link } from 'react-router'

const namedIcons: Record<string, LucideIcon> = {
  accessories: Watch,
  apparel: Shirt,
  aprons: ChefHat,
  backpacks: Backpack,
  bags: ShoppingBag,
  caps: Cap,
  'corporate gifts': Gift,
  drinkware: Coffee,
  electronics: Laptop,
  'employee kits': Users,
  'food & beverage': UtensilsCrossed,
  'home & living': House,
  hoodies: Shirt,
  mugs: Coffee,
  other: Tags,
  packaging: Package,
  stationery: Pencil,
  't-shirts': Shirt,
  'travel & lifestyle': Plane,
}

const categoryKey = (name: string) => name.trim().replace(/\s+/g, ' ').toLowerCase()

export function CategoryIcon({ name }: { name: string }) {
  const Icon = namedIcons[categoryKey(name)] ?? Tags
  return <Icon aria-hidden="true" />
}

export function CategoryTile({
  name,
  to,
  arrow = true,
  children,
}: {
  name: string
  to: string
  arrow?: boolean
  children?: ReactNode
}) {
  return (
    <Link className="category-tile" to={to}>
      <span className="category-tile-icon">
        <CategoryIcon name={name} />
      </span>
      {arrow ? <ArrowUpRight className="category-tile-arrow" aria-hidden="true" /> : null}
      <span className="category-tile-copy">
        <span className="category-tile-name">{name}</span>
        {children}
      </span>
    </Link>
  )
}
