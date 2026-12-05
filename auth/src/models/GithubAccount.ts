import { DataTypes, Model, Optional } from 'sequelize';
import sequelize from '../database';

interface GithubAccountAttributes {
  id: string;
  userId: string;
  githubId: string;
  login: string;
  avatarUrl?: string;
  scopes: string;
  encryptedToken: string;
  createdAt: Date;
  updatedAt: Date;
}

type Creation = Optional<GithubAccountAttributes, 'id' | 'createdAt' | 'updatedAt' | 'avatarUrl'>;

class GithubAccount extends Model<GithubAccountAttributes, Creation> implements GithubAccountAttributes {
  public id!: string;
  public userId!: string;
  public githubId!: string;
  public login!: string;
  public avatarUrl?: string;
  public scopes!: string;
  public encryptedToken!: string;
  public createdAt!: Date;
  public updatedAt!: Date;

  // The encrypted token must never leave the service.
  public toJSON(): object {
    const v = { ...this.get() } as Record<string, unknown>;
    delete v.encryptedToken;
    return v;
  }
}

GithubAccount.init(
  {
    id: { type: DataTypes.UUID, defaultValue: DataTypes.UUIDV4, primaryKey: true },
    userId: { type: DataTypes.UUID, allowNull: false, unique: true, field: 'user_id' },
    githubId: { type: DataTypes.STRING(32), allowNull: false, unique: true, field: 'github_id' },
    login: { type: DataTypes.STRING(100), allowNull: false },
    avatarUrl: { type: DataTypes.STRING(500), allowNull: true, field: 'avatar_url' },
    scopes: { type: DataTypes.STRING(255), allowNull: false, defaultValue: '' },
    encryptedToken: { type: DataTypes.TEXT, allowNull: false, field: 'encrypted_token' },
    createdAt: { type: DataTypes.DATE, allowNull: false, defaultValue: DataTypes.NOW, field: 'created_at' },
    updatedAt: { type: DataTypes.DATE, allowNull: false, defaultValue: DataTypes.NOW, field: 'updated_at' }
  },
  { sequelize, tableName: 'github_accounts', timestamps: true, underscored: true }
);

export default GithubAccount;
