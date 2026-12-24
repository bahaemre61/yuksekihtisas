import mongoose, { Document, Schema, models, model } from 'mongoose';

// Bir işin (batch) 2. aşamada hangi satın alma personelinin üzerinde olduğunu tutar.
export interface IMaterialRequestClaim extends Document {
  batchId: string;
  user: mongoose.Types.ObjectId;
  userName: string;
  status: 'claimed' | 'released';
  claimedAt: Date;
  releasedAt?: Date | null;
  releasedByName?: string;
}

const MaterialRequestClaimSchema = new Schema<IMaterialRequestClaim>(
  {
    // unique: aynı işi iki kişinin aynı anda alması veritabanı seviyesinde engellenir
    batchId: { type: String, required: true, unique: true },
    user: { type: Schema.Types.ObjectId, ref: 'User', required: true },
    userName: { type: String, required: true },
    status: { type: String, enum: ['claimed', 'released'], required: true },
    claimedAt: { type: Date, required: true },
    releasedAt: { type: Date, default: null },
    releasedByName: { type: String, default: '' },
  },
  { timestamps: true }
);

const MaterialRequestClaim =
  (models.MaterialRequestClaim as mongoose.Model<IMaterialRequestClaim>) ||
  model<IMaterialRequestClaim>('MaterialRequestClaim', MaterialRequestClaimSchema);

export default MaterialRequestClaim;
