import crypto from 'crypto';

export const genCode = (prefix, len = 8) =>
  `${prefix}-${crypto.randomBytes(Math.ceil(len / 2)).toString('hex').toUpperCase().slice(0, len)}`;

export const genToken = (len = 32) => crypto.randomBytes(len).toString('hex');
