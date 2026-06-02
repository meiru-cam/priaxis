import type { DefaultTheme } from 'styled-components';

export function getCategoryColor(theme: DefaultTheme, category?: string): string {
  if (!category) return theme.colors.text.secondary;
  const colors = theme.colors.category as Record<string, string>;
  return colors[category] || theme.colors.text.secondary;
}
