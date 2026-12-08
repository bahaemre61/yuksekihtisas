import VehicleRequest, { RequestStatus } from '@/src/lib/models/VehicleRequest';
import { notifyUsersMobile } from '@/src/lib/expoPush';

interface VehicleDoc {
  _id: { toString(): string };
  fromLocation?: string;
  toLocation?: string;
  startTime?: Date;
  requestingUser?: { toString(): string } | null;
}

const fmtTime = (d?: Date) =>
  d ? new Date(d).toLocaleString('tr-TR', { day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit', timeZone: 'Europe/Istanbul' }) : '';

/**
 * Araç talepleri bir şoföre atandığında: şoföre "görev atandı" ve her talep sahibine "şoför atandı" mobil bildirimi.
 * Hata fırlatmaz; asıl işlemi bozmaz. Mobil token'ı olmayan kullanıcı sessizce atlanır.
 */
export async function notifyVehicleAssigned(requestIds: unknown[], driverId: unknown): Promise<void> {
  try {
    const docs = (await VehicleRequest.find({
      _id: { $in: requestIds },
      assignedDriver: driverId,
      status: RequestStatus.ASSIGNED,
    })
      .select('fromLocation toLocation startTime requestingUser')
      .lean()) as unknown as VehicleDoc[];
    if (docs.length === 0) return;

    if (docs.length === 1) {
      const r = docs[0];
      await notifyUsersMobile([String(driverId)], 'requests', {
        title: 'Yeni görev atandı',
        body: `${r.fromLocation} → ${r.toLocation}, ${fmtTime(r.startTime)}`.slice(0, 180),
        data: { screen: 'portalTask', kind: 'driver', id: r._id.toString() },
      });
    } else {
      // Birden fazla görev: id verilmez, mobil Görev panosunu açar
      await notifyUsersMobile([String(driverId)], 'requests', {
        title: 'Yeni görevler atandı',
        body: `${docs.length} yeni görev listenize eklendi.`,
        data: { screen: 'portalTask', kind: 'driver' },
      });
    }

    await Promise.all(
      docs
        .filter((r) => r.requestingUser)
        .map((r) =>
          notifyUsersMobile([String(r.requestingUser)], 'requests', {
            title: 'Araç talebinize şoför atandı',
            body: `${r.fromLocation} → ${r.toLocation}`.slice(0, 180),
            data: { screen: 'portalRequest', kind: 'vehicle', id: r._id.toString() },
          })
        )
    );
  } catch (err) {
    console.error('Araç atama mobil bildirimi hatası:', err instanceof Error ? err.message : 'bilinmeyen');
  }
}

/** Araç talebi tamamlandığında talep sahibine mobil bildirim. */
export async function notifyVehicleCompleted(request: VehicleDoc | null | undefined): Promise<void> {
  try {
    if (!request?.requestingUser) return;
    await notifyUsersMobile([String(request.requestingUser)], 'requests', {
      title: 'Araç talebiniz tamamlandı',
      body: `${request.fromLocation} → ${request.toLocation}`.slice(0, 180),
      data: { screen: 'portalRequest', kind: 'vehicle', id: request._id.toString() },
    });
  } catch (err) {
    console.error('Araç tamamlanma mobil bildirimi hatası:', err instanceof Error ? err.message : 'bilinmeyen');
  }
}
