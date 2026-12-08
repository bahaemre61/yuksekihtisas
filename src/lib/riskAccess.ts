import User from '@/src/lib/models/User';
import { COMMISSION_ROLES, canReviewAll } from '@/src/lib/riskConfig';

/**
 * Risk sorumlusu: admin'in kullanıcıya atadığı bayrak (isRiskManager). Genellikle riskleri yöneten akademisyendir.
 * Tüm risk formlarını görür; komisyon değerlendirmesi ve izleme bölümlerini düzenleyebilir.
 */
export async function isRiskManager(userId: string): Promise<boolean> {
    const u = await User.findById(userId).select('isRiskManager isActive').lean<{ isRiskManager?: boolean; isActive?: boolean } | null>();
    return !!u && u.isActive !== false && u.isRiskManager === true;
}

export async function getRiskAccess(userId: string, role?: string) {
    const manager = await isRiskManager(userId);
    return {
        isRiskManager: manager,
        reviewAll: manager || canReviewAll(role),
        commission: manager || (!!role && COMMISSION_ROLES.includes(role)),
    };
}
