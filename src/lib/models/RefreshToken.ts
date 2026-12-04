import mongoose, { Document, Schema, models, model } from 'mongoose';

// Mobil istemcinin oturumunu yenilemek için kullanılan opak token (yalnızca SHA-256 özeti saklanır).
// Her yenilemede token döner (rotation); aynı "familyId" altındaki zincir tek cihaz oturumunu temsil eder.
export interface IRefreshToken extends Document {
  user: mongoose.Types.ObjectId;
  familyId: string;
  tokenHash: string;
  expiresAt: Date;
  usedAt: Date | null;
  revokedAt: Date | null;
  authMethod: 'password' | 'ldap';
  userAgent?: string;
  createdAt: Date;
}

const RefreshTokenSchema = new Schema<IRefreshToken>(
  {
    user: { type: Schema.Types.ObjectId, ref: 'User', required: true, index: true },
    familyId: { type: String, required: true, index: true },
    tokenHash: { type: String, required: true, unique: true },
    expiresAt: { type: Date, required: true },
    usedAt: { type: Date, default: null },
    revokedAt: { type: Date, default: null },
    authMethod: { type: String, enum: ['password', 'ldap'], default: 'password' },
    userAgent: { type: String },
  },
  { timestamps: true }
);

// Süresi dolan kayıtları MongoDB otomatik siler
RefreshTokenSchema.index({ expiresAt: 1 }, { expireAfterSeconds: 0 });

const RefreshToken = models.RefreshToken || model<IRefreshToken>('RefreshToken', RefreshTokenSchema);

export default RefreshToken;
