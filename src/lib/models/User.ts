import mongoose, {Document, Schema, models, model}  from 'mongoose';
import bcrypt from 'bcryptjs';


export const UserRole= {
    USER: 'user',
    DRIVER : 'driver',
    TECHNICAL : 'tech',
    ADMIN : 'admin',   
    AMIR : 'amir',
    SUPERVISOR : 'supervisor',
    TECHAMIR: 'techamir',
    AKADEMIK: 'akademik',
    KANIT_SORUMLU: 'kanit_sorumlu',
    RAPORTOR: 'raportor',
    MALI_ISLER: 'mali_isler',
    OGRENCI_ISLERI: 'ogrenci_isleri',
    IT: 'it',            // Bilgi işlem personeli (kendisine atanan işleri yapar)
    ITADMIN: 'itadmin',  // Bilgi işlem yöneticisi (talepleri IT personeline atar)
} as const;

export type UserRole = typeof UserRole[keyof typeof UserRole];

export interface IUser extends Document {
    name:string;
    email:string;
    password:string;
    role: UserRole;
    driverStatus?: 'available' | 'busy';
    resetPasswordToken?: string;
    resetPasswordExpires?: Date;
    pushSubscription?: any;
    // Mobil (Expo) push token'ları ve bildirim tercihleri
    expoPushTokens?: { token: string; platform: 'ios' | 'android'; updatedAt: Date }[];
    notificationPreferences?: { requests: boolean; approvals: boolean; meetings: boolean };
    isActive?: boolean;
    manager?: mongoose.Types.ObjectId | null;
    // Malzeme talebi oluşturabilen kullanıcı listesi (admin her zaman oluşturabilir)
    canCreateMaterialRequest?: boolean;
    // Risk sorumlusu (akademisyen): tüm risk formlarını görür, komisyon/izleme bölümlerini yönetir
    isRiskManager?: boolean;
}

const UserSchema = new Schema<IUser>({
    name: { type: String, required: true },
    email: { type: String, required: true, unique: true },
    password: { type: String, required: true },
    role: {
        type: String,
        enum: Object.values(UserRole),
        default: UserRole.USER,
    },
    driverStatus: {
        type: String,
        enum: ['available', 'busy'],
        default : 'available',
    },
    isActive: {
        type: Boolean,
        default: true,
    },
    manager: { type: Schema.Types.ObjectId, ref: 'User', default: null },
    canCreateMaterialRequest: { type: Boolean, default: false },
    isRiskManager: { type: Boolean, default: false },
    pushSubscription: { type: Object },
    expoPushTokens: {
        type: [{ _id: false, token: { type: String, required: true }, platform: { type: String, enum: ['ios', 'android'], required: true }, updatedAt: { type: Date, default: Date.now } }],
        default: [],
    },
    notificationPreferences: {
        requests: { type: Boolean, default: true },
        approvals: { type: Boolean, default: true },
        meetings: { type: Boolean, default: true },
    },
    resetPasswordToken: { type: String },
    resetPasswordExpires: { type: Date },
});
   UserSchema.pre<IUser>('save', async function (next) {
    if (!this.isModified('password')) {
        return next();
    }
    const salt = await bcrypt.genSalt(10);
    this.password = await bcrypt.hash(this.password, salt);
    next();
});

const User = models.User || model<IUser>('User', UserSchema);

export default User;