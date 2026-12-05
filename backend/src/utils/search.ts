// Turns user text into a safe, case-insensitive "contains" regex (no regex syntax from the user)
export const containsRegex = (text: string) => new RegExp(text.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'), 'i');
