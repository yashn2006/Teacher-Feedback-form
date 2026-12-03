export const ROLL_NUMBER_MIN_LENGTH = 3;
export const ROLL_NUMBER_MAX_LENGTH = 20;
export const ROLL_NUMBER_PATTERN = /^[A-Za-z0-9._\-/]+$/;
export const ROLL_NUMBER_ERROR_MESSAGE =
  'Roll number may only contain letters, digits, dot, dash, underscore, or slash.';

export function normalizeRollNumber(value: string) {
  return value.trim().toUpperCase();
}

export function isValidRollNumber(value: string) {
  const normalized = normalizeRollNumber(value);
  return (
    normalized.length >= ROLL_NUMBER_MIN_LENGTH &&
    normalized.length <= ROLL_NUMBER_MAX_LENGTH &&
    ROLL_NUMBER_PATTERN.test(normalized)
  );
}
