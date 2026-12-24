import { NextRequest, NextResponse } from 'next/server';
import mongoose from 'mongoose';
import connectToDatabase from '@/src/lib/db';
import { getAuthenticatedUser } from '@/src/lib/auth';
import MaterialRequest from '@/src/lib/models/MaterialRequest';
import MaterialRequestClaim from '@/src/lib/models/MaterialRequestClaim';
import MaterialRequestLog from '@/src/lib/models/MaterialRequestLog';
import User, { UserRole } from '@/src/lib/models/User';

const VIEWER_ROLES: string[] = [
  UserRole.ADMIN,
  UserRole.SUPERVISOR,
  UserRole.AMIR,
  UserRole.KANIT_SORUMLU,
  UserRole.RAPORTOR,
  UserRole.MALI_ISLER,
];
// İşi yalnızca 2. aşamayı yürütenler alabilir
const CLAIMER_ROLES: string[] = [UserRole.ADMIN, UserRole.MALI_ISLER];

async function getActor(req: NextRequest, allowed: string[]) {
  const { user, error } = getAuthenticatedUser(req);
  if (error || !user) {
    return { error: error || NextResponse.json({ msg: 'Yetkisiz erişim' }, { status: 401 }) };
  }
  if (!user.id || !mongoose.Types.ObjectId.isValid(user.id)) {
    return { error: NextResponse.json({ msg: 'Yetkisiz erişim' }, { status: 401 }) };
  }

  await connectToDatabase();

  const dbUser = await User.findById(user.id)
    .select('name email role isActive')
    .lean<{ name: string; email: string; role: string; isActive?: boolean }>();
  if (!dbUser || dbUser.isActive === false) {
    return { error: NextResponse.json({ msg: 'Yetkisiz erişim' }, { status: 401 }) };
  }
  if (!allowed.includes(dbUser.role)) {
    return { error: NextResponse.json({ msg: 'Bu işlem için yetkiniz yok.' }, { status: 403 }) };
  }
  return { actor: { id: user.id, name: dbUser.name, email: dbUser.email, role: dbUser.role } };
}

export async function GET(req: NextRequest) {
  try {
    const { error } = await getActor(req, VIEWER_ROLES);
    if (error) return error;

    const claims = await MaterialRequestClaim.find()
      .select('batchId user userName status claimedAt releasedAt releasedByName -_id')
      .lean();

    return NextResponse.json({ claims });
  } catch (err: any) {
    console.error('MaterialRequestClaim GET Error:', err);
    return NextResponse.json({ msg: 'İş takibi bilgisi getirilemedi', error: err.message }, { status: 500 });
  }
}

export async function POST(req: NextRequest) {
  try {
    const { actor, error } = await getActor(req, CLAIMER_ROLES);
    if (error || !actor) return error;

    const { batchId, action } = await req.json();
    if (typeof batchId !== 'string' || !batchId || !['claim', 'release'].includes(action)) {
      return NextResponse.json({ msg: 'Geçersiz parametreler: batchId ve action (claim | release) gerekli.' }, { status: 400 });
    }

    if (action === 'claim') {
      // Tekli (batchId'siz) talepler arayüzde SINGLE-<id> koduyla gösterilir
      const singleId = batchId.startsWith('SINGLE-') ? batchId.slice(7) : null;
      if (singleId && !mongoose.Types.ObjectId.isValid(singleId)) {
        return NextResponse.json({ msg: 'Geçersiz iş kodu.' }, { status: 400 });
      }
      const inStage2 = await MaterialRequest.exists({
        ...(singleId ? { _id: singleId } : { batchId }),
        status: { $in: ['pending_mali_isler', 'partially_delivered'] },
        // 1. aşamayı onaylayan 2. aşamayı onaylayamaz; işi alıp kilitlemesin
        ...(actor.role === UserRole.ADMIN ? {} : { supervisorReviewer: { $ne: actor.id } }),
      });
      if (!inStage2) {
        return NextResponse.json({ msg: 'Bu işte sizin onaylayabileceğiniz, 2. aşamada bekleyen kalem yok.' }, { status: 400 });
      }

      try {
        // Boşta/bırakılmış ya da zaten bende ise alınır; başkasındaysa upsert unique index'e takılır
        await MaterialRequestClaim.findOneAndUpdate(
          { batchId, $or: [{ status: 'released' }, { user: actor.id }] },
          {
            $set: {
              user: actor.id,
              userName: actor.name,
              status: 'claimed',
              claimedAt: new Date(),
              releasedAt: null,
              releasedByName: '',
            },
          },
          { upsert: true }
        );
      } catch (e: any) {
        if (e?.code !== 11000) throw e;
        const holder = await MaterialRequestClaim.findOne({ batchId }).select('userName').lean<{ userName: string }>();
        return NextResponse.json({ msg: `Bu iş şu an ${holder?.userName || 'başka bir personel'} üzerinde.` }, { status: 409 });
      }
    } else {
      // İşi yalnızca üzerinde olan kişi (veya admin) bırakabilir
      const released = await MaterialRequestClaim.findOneAndUpdate(
        { batchId, status: 'claimed', ...(actor.role === UserRole.ADMIN ? {} : { user: actor.id }) },
        { $set: { status: 'released', releasedAt: new Date(), releasedByName: actor.name } }
      );
      if (!released) {
        return NextResponse.json({ msg: 'Bu iş üzerinizde görünmüyor.' }, { status: 409 });
      }
    }

    // Denetim logu (hata işlemi bozmaz)
    try {
      await MaterialRequestLog.create({
        batchId,
        user: actor.id,
        userName: actor.name,
        userEmail: actor.email,
        userRole: actor.role,
        action: action === 'claim' ? 'CLAIM' : 'RELEASE_CLAIM',
        actionDetails: action === 'claim' ? 'İşi üzerine aldı' : 'İşi bıraktı',
      });
    } catch (logErr) {
      console.warn('Claim action log record error:', logErr);
    }

    return NextResponse.json({ success: true });
  } catch (err: any) {
    console.error('MaterialRequestClaim POST Error:', err);
    return NextResponse.json({ msg: 'İşlem yapılamadı', error: err.message }, { status: 500 });
  }
}
