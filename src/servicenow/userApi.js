import { condition, isSysId } from './queryBuilder.js';

export function createUserApi(client) {
  return {
    /** Returns the user's email and active status, or null if there is no such user. */
    async findById(id) {
      if (!isSysId(id)) return null;
      const { result } = await client.request('GET', '/api/now/table/sys_user', {
        query: { sysparm_query: condition('sys_id', '=', id), sysparm_fields: 'sys_id,email,active', sysparm_limit: 1 },
      });
      const user = result[0];
      return user?.sys_id === id ? { id, email: user.email, isActive: user.active === 'true' } : null;
    },
  };
}
