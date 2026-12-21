// The password policy of the api (spec RF-ACE-03), checked here to answer before sending.
export const PASSWORD_MIN_LENGTH = 10
export const PASSWORD_MAX_LENGTH = 128

// What an authenticator app shows (spec SEG-16).
export const APP_CODE_PATTERN = /^\d{6}$/
