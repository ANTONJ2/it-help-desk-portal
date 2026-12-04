import { verifyPassword } from '../utils/passwords.js';

export function createAuthService(employees) {
  return {
    /** Returns the employee ID, or null for any kind of failure. */
    async signIn(email, password) {
      const employee = await employees.findForSignIn(email);
      const passwordMatches = await verifyPassword(password, employee?.passwordHash);
      return passwordMatches && employee.isActive ? employee.id : null;
    },
  };
}
