import { DataTypes, Model, Optional } from 'sequelize';
import sequelize from '../database';

interface FirebaseAccountAttributes {
  id: string;
  userId: string;
  firebaseUid: string;
  email: string;
  displayName?: string;
  photoUrl?: string;
  provider: string;
  createdAt: Date;
  updatedAt: Date;
}

type Creation = Optional<FirebaseAccountAttributes, 'id' | 'createdAt' | 'updatedAt' | 'displayName' | 'photoUrl'>;

class FirebaseAccount extends Model<FirebaseAccountAttributes, Creation> implements FirebaseAccountAttributes {
  public id!: string;
  public userId!: string;
  public firebaseUid!: string;
  public email!: string;
  public displayName?: string;
  public photoUrl?: string;
  public provider!: string;
  public createdAt!: Date;
  public updatedAt!: Date;
}

FirebaseAccount.init(
  {
    id: { type: DataTypes.UUID, defaultValue: DataTypes.UUIDV4, primaryKey: true },
    userId: { type: DataTypes.UUID, allowNull: false, unique: true, field: 'user_id' },
    firebaseUid: { type: DataTypes.STRING(128), allowNull: false, unique: true, field: 'firebase_uid' },
    email: { type: DataTypes.STRING(255), allowNull: false },
    displayName: { type: DataTypes.STRING(255), allowNull: true, field: 'display_name' },
    photoUrl: { type: DataTypes.STRING(500), allowNull: true, field: 'photo_url' },
    provider: { type: DataTypes.STRING(64), allowNull: false, defaultValue: 'google.com' },
    createdAt: { type: DataTypes.DATE, allowNull: false, defaultValue: DataTypes.NOW, field: 'created_at' },
    updatedAt: { type: DataTypes.DATE, allowNull: false, defaultValue: DataTypes.NOW, field: 'updated_at' }
  },
  { sequelize, tableName: 'firebase_accounts', timestamps: true, underscored: true }
);

export default FirebaseAccount;
