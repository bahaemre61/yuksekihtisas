import MaterialRequestClaim from '@/src/lib/models/MaterialRequestClaim';

export const CLAIM_REQUIRED_MSG =
  '2. Aşama onayı için önce işi üzerinize almalısınız. Onayı yalnızca görevli personel veya admin verebilir.';

// İş şu an bu kullanıcının üzerinde mi
export async function holdsClaim(batchId: string, userId: string) {
  return Boolean(await MaterialRequestClaim.exists({ batchId, user: userId, status: 'claimed' }));
}
