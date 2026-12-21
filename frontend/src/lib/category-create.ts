const categoryNamePattern = /[\p{L}\p{N}]/u

export const displayCategoryName = (name: string): string => name.trim().replace(/\s+/g, ' ')

export const sameCategoryName = (left: string, right: string): boolean =>
  displayCategoryName(left).toLowerCase() === displayCategoryName(right).toLowerCase()

export const categoryCreateName = (
  query: string,
  options: Array<{ label: string }>,
): string | null => {
  const name = displayCategoryName(query)

  if (!name || name.length > 80 || !categoryNamePattern.test(name)) {
    return null
  }

  if (options.some((option) => sameCategoryName(option.label, name))) {
    return null
  }

  return name
}
