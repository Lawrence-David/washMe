// Turns user text into a safe, case-insensitive "contains" regex (no regex syntax from the user)
export const containsRegex = (text: string) => new RegExp(text.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'), 'i');

// Phone numbers are typed with or without spaces and dashes ("0917 123 4567", "09171234567").
// These compare phones by their digits only. Only digits ever reach the regex.
export const phoneDigits = (text: string) => text.replace(/\D/g, '');
const digitsWithGaps = (digits: string) => digits.split('').join('\\D*');

// Looks like a phone search: digits plus spaces, dashes, brackets or +
export const looksLikePhone = (text: string) => /^[\d\s()+-]+$/.test(text) && phoneDigits(text).length >= 3;

// A stored phone that contains these digits, ignoring spaces and dashes
export const phoneContainsRegex = (text: string) => new RegExp(digitsWithGaps(phoneDigits(text)));

// A stored phone with exactly these digits
export const samePhoneRegex = (phone: string) => new RegExp(`^\\D*${digitsWithGaps(phoneDigits(phone))}\\D*$`);
