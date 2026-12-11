const COMMON_PASSWORDS = new Set([
  'password',
  'password1',
  'password123',
  '12345678',
  '123456789',
  '1234567890',
  'qwerty123',
  'admin123',
  'welcome123',
  'letmein123',
  'medms123',
]);

const validatePassword = (value, { email = '' } = {}) => {
  const password = String(value || '');
  if (password.length < 10) return { valid: false, message: 'Password must be at least 10 characters' };
  if (password.length > 128) return { valid: false, message: 'Password must be 128 characters or fewer' };
  if (!/[a-z]/.test(password)) return { valid: false, message: 'Password must include a lowercase letter' };
  if (!/[A-Z]/.test(password)) return { valid: false, message: 'Password must include an uppercase letter' };
  if (!/[0-9]/.test(password)) return { valid: false, message: 'Password must include a number' };
  if (!/[^A-Za-z0-9]/.test(password)) return { valid: false, message: 'Password must include a symbol' };
  if (/\s/.test(password)) return { valid: false, message: 'Password cannot contain spaces' };

  const lower = password.toLowerCase();
  if (COMMON_PASSWORDS.has(lower)) return { valid: false, message: 'Choose a less predictable password' };
  if (/(password|qwerty|letmein|welcome|admin|medms)/i.test(lower)) {
    return { valid: false, message: 'Choose a password that does not contain a common word' };
  }

  const localPart = String(email || '').split('@')[0].toLowerCase();
  if (localPart.length >= 4 && lower.includes(localPart)) {
    return { valid: false, message: 'Password cannot contain your email name' };
  }

  return { valid: true, message: '' };
};

module.exports = { validatePassword };
