import { body } from 'express-validator';

export const signInRules = [
  body('email').isString().bail().trim().isLength({ max: 254 }).isEmail(),
  body('password').isString().bail().isLength({ min: 1, max: 200 }),
];
