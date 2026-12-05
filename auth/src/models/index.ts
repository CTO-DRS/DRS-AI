import User from './User';
import Role from './Role';
import Session from './Session';
import AuditLog from './AuditLog';
import ApiKey from './ApiKey';
import GithubAccount from './GithubAccount';
import FirebaseAccount from './FirebaseAccount';

// Define associations
User.hasMany(Session, { foreignKey: 'userId', as: 'sessions' });
Session.belongsTo(User, { foreignKey: 'userId', as: 'user' });

User.hasOne(GithubAccount, { foreignKey: 'userId', as: 'github' });
GithubAccount.belongsTo(User, { foreignKey: 'userId', as: 'user' });

User.hasOne(FirebaseAccount, { foreignKey: 'userId', as: 'firebase' });
FirebaseAccount.belongsTo(User, { foreignKey: 'userId', as: 'user' });

export { User, Role, Session, AuditLog, ApiKey, GithubAccount, FirebaseAccount };
export default { User, Role, Session, AuditLog, ApiKey, GithubAccount, FirebaseAccount };
