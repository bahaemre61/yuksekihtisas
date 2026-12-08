import mongoose, { Document, Schema, models, model } from 'mongoose';
import { IUser } from "./User";

// Toplantı Durumları
export const MeetingStatus = {
    OPEN: 'open',          
    CLOSED: 'closed',      
    COMPLETED: 'completed', 
    CANCELLED: 'cancelled'
} as const;

export type MeetingStatus = typeof MeetingStatus[keyof typeof MeetingStatus];

interface IAttendee {
    user?: IUser['_id'];
    guestName?: string;
    isGuest: boolean;
    checkInTime: Date;
}

// Tutanağa eklenen kanıt dosyası (Word / PDF / ZIP / RAR). Dosya uploads/meetings/<storedName> altında tutulur.
export interface IMeetingAttachment {
    _id?: mongoose.Types.ObjectId;
    originalName: string;
    storedName: string;
    size: number;
    mimeType: string;
    uploadedAt: Date;
}

export const MEETING_FORMATS = ['inperson', 'online', 'hybrid'] as const;
export type MeetingFormat = typeof MEETING_FORMATS[number];

export interface IMeetingDecision {
    _id?: mongoose.Types.ObjectId;
    text: string;
    assignee?: mongoose.Types.ObjectId;
    dueDate?: Date;
    taskId?: mongoose.Types.ObjectId;
}

export interface IMeeting extends Document {
    attachments: IMeetingAttachment[];
    title: string;
    description?: string;
    date: Date;
    location: string;
    organizer: IUser['_id'];
    qrSecret: string;        
    status: MeetingStatus;
    attendees: IAttendee[];  
    minutes?: string;        
    isApproved: boolean;   
    reminderSentAt?: Date;
    format?: MeetingFormat; // eski kayıtlarda yok (mobil description'dan okur)
    agenda?: string;
    joinCode?: string;
    closedAt?: Date;
    decisions: IMeetingDecision[];
}

const MeetingSchema: Schema<IMeeting> = new Schema({
    title: { 
        type: String, 
        required: true 
    },
    description: { 
        type: String 
    },
    date: { 
        type: Date, 
        default: Date.now 
    },
    location: { 
        type: String, 
        required: true 
    },
    organizer: { 
        type: Schema.Types.ObjectId, 
        ref: 'User', 
        required: true 
    },
    qrSecret: { 
        type: String, 
        required: true, 
        unique: true
    },
    status: {
        type: String,
        enum: Object.values(MeetingStatus),
        default: MeetingStatus.OPEN
    },
    attendees: [{
        user: { 
            type: Schema.Types.ObjectId, 
            ref: 'User' 
        },
        guestName: {
            type: String
        },
        isGuest: {
            type: Boolean,
            default: false
        },
        checkInTime: { 
            type: Date, 
            default: Date.now 
        }
    }],
    minutes: {
        type: String
    },
    attachments: [{
        originalName: { type: String, required: true },
        storedName: { type: String, required: true },
        size: { type: Number, default: 0 },
        mimeType: { type: String, default: '' },
        uploadedAt: { type: Date, default: Date.now }
    }],
    isApproved: { 
        type: Boolean, 
        default: false 
    },
    reminderSentAt: { type: Date },
    format: {
        type: String,
        enum: MEETING_FORMATS
    },
    agenda: { type: String, maxlength: 5000 },
    joinCode: { type: String, index: true },
    closedAt: { type: Date },
    decisions: [{
        text: { type: String, required: true, maxlength: 1000 },
        assignee: { type: Schema.Types.ObjectId, ref: 'User' },
        dueDate: { type: Date },
        taskId: { type: Schema.Types.ObjectId, ref: 'Task' }
    }]
}, {
    timestamps: true 
});

const Meeting = models.Meeting || model<IMeeting>('Meeting', MeetingSchema);

export default Meeting;