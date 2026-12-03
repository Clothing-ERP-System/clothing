import { createMySQLModel } from '@/lib/mysql-model.js';

export default createMySQLModel('PasswordResetToken', ['tokenHash']);
