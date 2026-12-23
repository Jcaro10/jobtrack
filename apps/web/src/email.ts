/** The API (IsEmail) needs a top-level domain of at least two letters. */
export const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@.]{2,}$/;
export const EMAIL_ERROR = 'Enter an email like name@example.com';
