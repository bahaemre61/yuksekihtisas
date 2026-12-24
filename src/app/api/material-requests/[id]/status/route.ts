import { NextRequest, NextResponse } from 'next/server';
import mongoose from 'mongoose';
import connectToDatabase from '@/src/lib/db';
import { getAuthenticatedUser } from '@/src/lib/auth';
import MaterialRequest from '@/src/lib/models/MaterialRequest';
import User, { UserRole } from '@/src/lib/models/User';
import MaterialRequestLog from '@/src/lib/models/MaterialRequestLog';
import { holdsClaim, CLAIM_REQUIRED_MSG } from '@/src/lib/materialClaim';
import { notifyUsersMobile, notifyRolesMobile } from '@/src/lib/expoPush';

export async function PUT(
  req: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const { user, error } = getAuthenticatedUser(req);
    if (error || !user) {
      return error || NextResponse.json({ msg: 'Yetkisiz erişim' }, { status: 401 });
    }

    const { id } = await params;
    const body = await req.json();
    const { action, note, givenQuantity } = body; // action: 'approve' | 'reject'

    if (!['approve', 'reject'].includes(action)) {
      return NextResponse.json({ msg: 'Geçersiz işlem: approve veya reject olmalıdır.' }, { status: 400 });
    }

    await connectToDatabase();

    if (!mongoose.Types.ObjectId.isValid(id)) {
      return NextResponse.json({ msg: 'Geçersiz talep ID.' }, { status: 400 });
    }

    const requestItem = await MaterialRequest.findById(id);
    if (!requestItem) {
      return NextResponse.json({ msg: 'Malzeme talebi bulunamadı.' }, { status: 404 });
    }

    const isValidUserId = user.id && mongoose.Types.ObjectId.isValid(user.id);
    let dbUser = null;
    if (isValidUserId) {
      try {
        dbUser = await User.findById(user.id);
      } catch (e) {
        console.warn('User findById lookup skipped or failed:', e);
      }
    }

    const role = dbUser?.role || user.role;

    const isAdmin = role === UserRole.ADMIN;
    const isSupervisor = role === UserRole.SUPERVISOR || role === UserRole.AMIR || role === UserRole.KANIT_SORUMLU || role === UserRole.RAPORTOR;
    const isMaliIsler = role === UserRole.MALI_ISLER;

    const stageLabel = requestItem.status === 'pending_supervisor' ? '1. Aşama' : '2. Aşama';

    // 1. AŞAMA: SUPERVISOR ONAYI
    if (requestItem.status === 'pending_supervisor') {
      if (!isSupervisor && !isAdmin) {
        return NextResponse.json({ msg: 'Bu talebi onaylamak için Supervisor yetkiniz bulunmamaktadır.' }, { status: 403 });
      }

      if (action === 'approve') {
        requestItem.status = 'pending_mali_isler'; // Mali İşler onayına aktar
      } else {
        requestItem.status = 'rejected';
      }

      if (isValidUserId) {
        requestItem.supervisorReviewer = user.id as any;
      }
      requestItem.supervisorNote = note ? note.trim() : '';
      requestItem.supervisorReviewedAt = new Date();
    }
    // 2. AŞAMA: MALİ İŞLER ONAYI
    else if (
      requestItem.status === 'pending_mali_isler' ||
      requestItem.status === 'partially_delivered' ||
      (requestItem.status === 'approved' && (requestItem.remainingQuantity || 0) > 0)
    ) {
      if (!isMaliIsler && !isAdmin) {
        return NextResponse.json({ msg: 'Bu talebin 2. Aşamasını sadece Satın Alma Birimi yetkisine sahip kullanıcılar onaylayabilir.' }, { status: 403 });
      }

      if (requestItem.supervisorReviewer && String(requestItem.supervisorReviewer) === String(user.id) && !isAdmin) {
        return NextResponse.json({ msg: '1. Aşamayı (Genel Sekreterlik) onaylayan kullanıcı 2. aşamayı da onaylayamaz. 2. Aşamayı Satın Alma Birimi yetkilisi onaylamalıdır.' }, { status: 403 });
      }

      // İşi alan görevli (veya admin) dışında kimse 2. aşamayı işleyemez
      const claimKey = requestItem.batchId || `SINGLE-${requestItem._id}`;
      if (!isAdmin && !(await holdsClaim(claimKey, user.id))) {
        return NextResponse.json({ msg: CLAIM_REQUIRED_MSG }, { status: 403 });
      }

      // Satın Alma Depodan Verilen & Kalan Hesaplaması
      let given = requestItem.givenQuantity || 0;
      if (givenQuantity !== undefined && givenQuantity !== null && givenQuantity !== '') {
        const parsed = Number(givenQuantity);
        given = isNaN(parsed) ? 0 : Math.max(0, Math.min(parsed, requestItem.quantity));
      }
      const remaining = Math.max(0, requestItem.quantity - given);

      requestItem.givenQuantity = given;
      requestItem.remainingQuantity = remaining;

      if (action === 'approve') {
        // Kalan 0 olana kadar 'approved' gözükmesin, kısmi teslimatta kalsın
        if (remaining === 0) {
          requestItem.status = 'approved'; // Tam onaylandı / Tamamlandı
        } else {
          requestItem.status = 'partially_delivered'; // Kısmen Verildi (Satın alma bekleniyor)
        }
      } else {
        requestItem.status = 'rejected';
      }

      if (isValidUserId) {
        requestItem.maliIslerReviewer = user.id as any;
      }
      requestItem.maliIslerNote = note ? note.trim() : '';
      requestItem.maliIslerReviewedAt = new Date();
    } else {
      return NextResponse.json({ msg: 'Bu talep zaten sonuçlandırılmıştır.' }, { status: 400 });
    }

    await requestItem.save();

    // Denetim logu (hata işlemi bozmaz)
    try {
      await MaterialRequestLog.create({
        batchId: requestItem.batchId || '',
        requestId: requestItem._id,
        user: isValidUserId ? user.id : undefined,
        userName: dbUser?.name || user.name || 'Kullanıcı',
        userEmail: dbUser?.email || (user as any).email || 'kullanici@yuksekihtisas.edu.tr',
        userRole: role || 'user',
        action: action === 'approve' ? 'REVIEW_APPROVE' : 'REVIEW_REJECT',
        actionDetails: `${stageLabel} ${action === 'approve' ? 'onaylandı' : 'reddedildi'} (yeni durum: ${requestItem.status})${note ? ` — Not: ${String(note).trim()}` : ''}`,
      });
    } catch (logErr) {
      console.warn('Status action log record error:', logErr);
    }

    // Mobil bildirim (hata işlemi bozmaz)
    const batch = requestItem.batchId || String(requestItem._id);
    const statusText: Record<string, string> = {
      pending_mali_isler: 'Genel Sekreterlik tarafından onaylandı, Satın Alma Birimi onayına gönderildi',
      approved: 'onaylandı',
      partially_delivered: 'kısmen karşılandı',
      rejected: 'reddedildi',
    };
    if (requestItem.requester) {
      void notifyUsersMobile([String(requestItem.requester)], 'requests', {
        title: 'Malzeme talebiniz güncellendi',
        body: `${batch} iş kodlu talebiniz ${statusText[requestItem.status] || 'güncellendi'}.`,
        data: { screen: 'portalRequest', kind: 'material', id: batch },
      });
    }
    if (requestItem.status === 'pending_mali_isler') {
      void notifyRolesMobile([UserRole.MALI_ISLER], 'approvals', {
        title: 'Onay bekleyen malzeme talebi',
        body: `${batch} iş kodlu talep Satın Alma Birimi onayınızı bekliyor.`,
        data: { screen: 'portalApproval', id: batch },
      }, String(user.id));
    }

    const updated = await MaterialRequest.findById(id)
      .populate('requester', 'name email role')
      .populate('supervisorReviewer', 'name email role')
      .populate('maliIslerReviewer', 'name email role');

    return NextResponse.json(updated);
  } catch (err: any) {
    console.error('MaterialRequest Status Update Error:', err);
    return NextResponse.json({ msg: 'Talep durumu güncellenemedi', error: err.message }, { status: 500 });
  }
}
