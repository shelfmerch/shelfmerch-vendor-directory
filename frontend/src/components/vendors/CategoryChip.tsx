import { categoryTone } from '@/lib/category-colors'

type Props = {
  categoryId: string
  name: string
  className?: string
}

export function CategoryChip({ categoryId, name, className }: Props) {
  const tone = categoryTone(categoryId, name)

  return (
    <span
      className={className ? `category-chip ${className}` : 'category-chip'}
      style={{ backgroundColor: tone.background, color: tone.text }}
    >
      {name}
    </span>
  )
}
