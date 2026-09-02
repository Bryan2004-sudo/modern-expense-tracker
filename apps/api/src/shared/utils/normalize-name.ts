export function normalizeName(value: string): string {
  return value.trim().replace(/\s+/g, ' ').toLocaleLowerCase('en-US');
}

export function cleanDisplayName(value: string): string {
  return value.trim().replace(/\s+/g, ' ');
}
