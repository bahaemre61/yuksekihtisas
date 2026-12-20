'use client';

import React, { useState, useEffect, ChangeEvent } from 'react';
import axios from 'axios';
import { useRouter } from 'next/navigation';
import {
  ArrowLongRightIcon,
  ArrowsRightLeftIcon,
  CheckCircleIcon,
  ExclamationTriangleIcon,
  SparklesIcon,
} from '@heroicons/react/24/outline';
import { ChoiceGroup, ChoiceTile, Field, FormActions, FormCard, inputClass, selectClass, textareaClass } from './FormUI';
import Alert from '@/src/components/ui/Alert';

export default function CreateRequestPage({ onCancel }: { onCancel?: () => void } = {}) {
  const router = useRouter();

  // --- MERKEZİ STATE YAPISI (Orijinal) ---
  const [formData, setFormData] = useState({
    fromLocation: '',
    toLocation: '',
    customFrom: '',
    customTo: '',
    purpose: '',
    willCarryItems: false,
    startTime: '',
    endTime: '',
    priority: 'normal' as 'normal' | 'high',
  });

  const [tripType, setTripType] = useState<'roundTrip' | 'oneWay'>('roundTrip');

  const [locations, setLocations] = useState<string[]>([]);
  const [loading, setLoading] = useState(false);
  const [locationsLoading, setLocationsLoading] = useState(true);
  const [canSetPriority, setCanSetPriority] = useState(false);
  const [aiText, setAiText] = useState('');
  const [aiLoading, setAiLoading] = useState(false);
  const [error, setError] = useState('');
  const [successMessage, setSuccessMessage] = useState('');

  useEffect(() => {
    const initPage = async () => {
      try {
        const userRes = await axios.get('/api/me');
        if (['amir', 'admin', 'ADMIN', 'AMIR', 'TECHAMIR', 'techamir', 'SUPERVISOR', 'supervisor'].includes(userRes.data.role)) setCanSetPriority(true);

        const locRes = await axios.get('/api/locations');
        if (locRes.data && Array.isArray(locRes.data.data)) setLocations(locRes.data.data);
      } catch (err) { console.error('Başlatma hatası:', err); }
      finally { setLocationsLoading(false); }
    };
    initPage();
  }, []);

  // --- YENİ EKLENEN: ZAMAN ESNEKLİĞİ FONKSİYONU ---
  const setFlexibleTime = (period: 'morning' | 'afternoon' | 'fullDay') => {
    const today = new Date().toLocaleDateString('en-CA', { timeZone: 'Europe/Istanbul' });
    let start = '';
    let end = '';

    if (period === 'morning') {
      start = `${today}T08:30`;
      end = `${today}T11:59`;
    } else if (period === 'afternoon') {
      start = `${today}T13:00`;
      end = `${today}T17:30`;
    } else if (period === 'fullDay') {
      start = `${today}T08:30`;
      end = `${today}T17:30`;
    }
    setFormData(prev => ({ ...prev, startTime: start, endTime: end }));
  };

  const handleInputChange = (e: ChangeEvent<HTMLInputElement | HTMLTextAreaElement | HTMLSelectElement>) => {
    const { name, value, type } = e.target;
    const val = type === 'checkbox' ? (e.target as HTMLInputElement).checked : value;
    setFormData(prev => ({ ...prev, [name]: val }));
  };

  // --- AI FILL (Orijinal Mantık) ---
  const handleAiFill = async () => {
    if (!aiText.trim()) return;
    setAiLoading(true);
    setError('');
    try {
      const res = await axios.post('/api/ai/parse-request', { text: aiText });
      const data = res.data;
      setFormData(prev => {
        const newState = { ...prev };
        if (data.fromLocation) {
          const isKnown = locations.includes(data.fromLocation);
          newState.fromLocation = isKnown ? data.fromLocation : 'other';
          if (!isKnown) newState.customFrom = data.fromLocation;
        }
        if (data.toLocation) {
          const isKnown = locations.includes(data.toLocation);
          newState.toLocation = isKnown ? data.toLocation : 'other';
          if (!isKnown) newState.customTo = data.toLocation;
        }
        if (data.purpose) newState.purpose = data.purpose;
        if (data.startTime) newState.startTime = data.startTime.slice(0, 16);
        if (data.endTime) newState.endTime = data.endTime.slice(0, 16);
        return newState;
      });
    } catch (err) { alert("Yapay zeka metni çözümleyemedi."); }
    finally { setAiLoading(false); }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();

    const start = new Date(formData.startTime);
    const now = new Date();
    const isAcil = formData.priority === 'high';

    if (!isAcil) {
      const isSameDay = start.toDateString() === now.toDateString();

      if (isSameDay) {
        const nowMins = now.getHours() * 60 + now.getMinutes();
        const startMins = start.getHours() * 60 + start.getMinutes();

        // Mesai dönemleri (dakika cinsinden)
        const MORNING_START = 8 * 60 + 30;  // 08:30
        const MORNING_END   = 12 * 60;       // 12:00
        const AFTER_START   = 13 * 60;       // 13:00
        const AFTER_END     = 17 * 60 + 30;  // 17:30

        const nowInMorning    = nowMins >= MORNING_START && nowMins < MORNING_END;
        const nowInAfternoon  = nowMins >= AFTER_START   && nowMins < AFTER_END;
        const startInMorning  = startMins >= MORNING_START && startMins < MORNING_END;
        const startInAfternoon = startMins >= AFTER_START && startMins < AFTER_END;

        if (nowInMorning && startInMorning) {
          setError(`Sabah mesaisi (08:30–12:00) başladıktan sonra öğleden önce için talep oluşturamazsınız. Şu anki saat: ${now.toLocaleTimeString('tr-TR', { hour: '2-digit', minute: '2-digit' })}. Acil durum varsa "ACİL DURUM" seçeneğini kullanın.`);
          return;
        }

        if (nowInAfternoon && startInAfternoon) {
          setError(`Öğleden sonra mesaisi (13:00–17:30) başladıktan sonra öğleden sonra için talep oluşturamazsınız. Şu anki saat: ${now.toLocaleTimeString('tr-TR', { hour: '2-digit', minute: '2-digit' })}. Acil durum varsa "ACİL DURUM" seçeneğini kullanın.`);
          return;
        }

        // Geçmiş saate talep
        if (start <= now) {
          setError(`Geçmiş bir saat (${start.toLocaleTimeString('tr-TR', { hour: '2-digit', minute: '2-digit' })}) için talep oluşturamazsınız.`);
          return;
        }
      } else if (start < now) {
        setError('Geçmiş bir tarih için talep oluşturamazsınız.');
        return;
      }
    }

    const hours = start.getHours();
    if (hours === 12) {
      setError("Öğle arası (12:00 - 13:00) için talep oluşturulamaz.");
      return;
    }
    setLoading(true);

    let finalEndTime = formData.endTime;
    const payloadStart = new Date(formData.startTime);

    if (tripType === 'oneWay') {
      // 1 saat ekle
      finalEndTime = new Date(payloadStart.getTime() + 60 * 1000).toISOString();
    }

    const prefix = tripType === 'oneWay' ? '[Tek Yön] ' : '';

    const payload = {
      ...formData,
      purpose: prefix + formData.purpose,
      endTime: finalEndTime,
      fromLocation: formData.fromLocation === 'other' ? formData.customFrom : formData.fromLocation,
      toLocation: formData.toLocation === 'other' ? formData.customTo : formData.toLocation,
    };
    try {
      if (new Date(payload.endTime) <= new Date(payload.startTime)) throw new Error('Dönüş saati gidişten sonra olmalıdır.');
      await axios.post('/api/requests', payload);
      setSuccessMessage('Araç talebiniz başarıyla oluşturuldu!');
      setTimeout(() => router.push('/dashboard/taleplerim'), 2000);
    } catch (err: any) { setError(err.response?.data?.msg || err.message); }
    finally { setLoading(false); }
  };

  const isActive = (s: string, e: string) => formData.startTime.includes(s) && formData.endTime.includes(e);

  return (
    <div className="space-y-5">
      {/* YAPAY ZEKA İLE HIZLI DOLDURMA */}
      <section className="rounded-2xl border border-primary/20 bg-primary/5 p-4 sm:p-5">
        <div className="mb-2.5 flex items-center gap-2">
          <span className="grid size-7 place-items-center rounded-lg bg-primary/10 text-primary" aria-hidden>
            <SparklesIcon className="size-4" />
          </span>
          <h3 className="text-[14px] font-bold text-base-content">Yapay Zeka ile Hızlı Doldur</h3>
        </div>
        <div className="flex flex-col gap-2.5 sm:flex-row">
          <input
            readOnly
            type="text"
            aria-label="Talebinizi tek cümleyle yazın"
            value={aiText}
            onChange={(e) => setAiText(e.target.value)}
            className={`${inputClass} flex-1`}
            onKeyDown={(e) => e.key === 'Enter' && handleAiFill()}
          />
          <button
            type="button"
            onClick={handleAiFill}
            disabled={aiLoading || !aiText.trim()}
            className="inline-flex h-11 min-w-[140px] items-center justify-center rounded-lg bg-primary px-5 text-[13px] font-semibold text-primary-content transition-colors hover:bg-primary/90 disabled:cursor-not-allowed disabled:opacity-50"
          >
            {aiLoading ? <span className="animate-pulse">Düşünüyor...</span> : 'Sihirli Doldur'}
          </button>
        </div>
      </section>

      <FormCard title="Araç Talebi Formu" description="Sürücülü araç tahsisi için gidiş, varış ve zaman bilgilerini girin.">
        {error && (
          <div className="mb-5">
            <Alert variant="error" onClose={() => setError('')}>{error}</Alert>
          </div>
        )}
        {successMessage && (
          <div className="mb-5">
            <Alert variant="success" onClose={() => setSuccessMessage('')}>{successMessage}</Alert>
          </div>
        )}

        <form onSubmit={handleSubmit} className="space-y-5">
          {/* ACİLİYET DURUMU */}
          {canSetPriority && (
            <ChoiceGroup label="Aciliyet Durumu" className="grid grid-cols-2 gap-3">
              <ChoiceTile
                selected={formData.priority === 'normal'}
                onClick={() => setFormData((p) => ({ ...p, priority: 'normal' }))}
                icon={<CheckCircleIcon />}
                title="Normal Talep"
              />
              <ChoiceTile
                tone="danger"
                selected={formData.priority === 'high'}
                onClick={() => setFormData((p) => ({ ...p, priority: 'high' }))}
                icon={<ExclamationTriangleIcon />}
                title="ACİL DURUM"
              />
            </ChoiceGroup>
          )}

          {/* LOKASYONLAR */}
          <div className="grid grid-cols-1 gap-5 md:grid-cols-2">
            <Field label="Gidiş Lokasyonu" htmlFor="fromLocation" required helper="Listeden seçin veya 'Diğer' ile özel adres yazın.">
              <select id="fromLocation" name="fromLocation" value={formData.fromLocation} onChange={handleInputChange} required className={selectClass}>
                <option value="">{locationsLoading ? 'Yükleniyor...' : 'Seçiniz'}</option>
                {locations.map((loc, index) => <option key={index} value={loc}>{loc}</option>)}
                <option value="other">+ DİĞER (Elle Gir)</option>
              </select>
              {formData.fromLocation === 'other' && (
                <input name="customFrom" aria-label="Kalkış noktası" value={formData.customFrom} onChange={handleInputChange} placeholder="Kalkış noktası..." className={`${inputClass} mt-2`} required />
              )}
            </Field>
            <Field label="Varış Lokasyonu" htmlFor="toLocation" required helper="Saha görev noktasını belirtin.">
              <select id="toLocation" name="toLocation" value={formData.toLocation} onChange={handleInputChange} required className={selectClass}>
                <option value="">{locationsLoading ? 'Yükleniyor...' : 'Seçiniz'}</option>
                {locations.map((loc, index) => <option key={index} value={loc}>{loc}</option>)}
                <option value="other">+ DİĞER (Elle Gir)</option>
              </select>
              {formData.toLocation === 'other' && (
                <input name="customTo" aria-label="Varış noktası" value={formData.customTo} onChange={handleInputChange} placeholder="Varış noktası..." className={`${inputClass} mt-2`} required />
              )}
            </Field>
          </div>

          {/* SEYAHAT TİPİ + HIZLI ZAMAN */}
          <div className="grid grid-cols-1 gap-5 lg:grid-cols-[2fr_3fr]">
            <ChoiceGroup label="Seyahat Tipi" className="grid grid-cols-2 gap-2.5">
              <ChoiceTile selected={tripType === 'oneWay'} onClick={() => setTripType('oneWay')} icon={<ArrowLongRightIcon />} title="Tek Yön" />
              <ChoiceTile selected={tripType === 'roundTrip'} onClick={() => setTripType('roundTrip')} icon={<ArrowsRightLeftIcon />} title="Gidiş Dönüş" />
            </ChoiceGroup>
            <ChoiceGroup label="Hızlı Zaman Seçimi" helper="Bugünün mesai dilimlerini tek tıkla doldurur." className="grid grid-cols-3 gap-2.5">
              <ChoiceTile selected={isActive('08:30', '11:59')} onClick={() => setFlexibleTime('morning')} title="Öğleden Önce" description="08:30 – 12:00" />
              <ChoiceTile selected={isActive('13:00', '17:30')} onClick={() => setFlexibleTime('afternoon')} title="Öğleden Sonra" description="13:00 – 17:30" />
              <ChoiceTile selected={isActive('08:30', '17:30')} onClick={() => setFlexibleTime('fullDay')} title="Tüm Gün" description="08:30 – 17:30" />
            </ChoiceGroup>
          </div>

          {/* ZAMAN */}
          <div className={`grid grid-cols-1 gap-5 ${tripType === 'roundTrip' ? 'md:grid-cols-2' : ''}`}>
            <Field label="Gidiş Tarih & Saati" htmlFor="startTime" required helper="En az 2 saat önceden talep açılması önerilir." helperTone="info">
              <input id="startTime" type="datetime-local" name="startTime" value={formData.startTime} onChange={handleInputChange} required className={inputClass} />
            </Field>
            {tripType === 'roundTrip' && (
              <Field label="Dönüş Tarih & Saati" htmlFor="endTime" required helper="Dönüş saati gidişten sonra olmalıdır.">
                <input id="endTime" type="datetime-local" name="endTime" value={formData.endTime} onChange={handleInputChange} required className={inputClass} />
              </Field>
            )}
          </div>

          {/* AÇIKLAMA */}
          <Field label="Görev Açıklaması" htmlFor="purpose" required>
            <textarea id="purpose" name="purpose" rows={3} value={formData.purpose} onChange={handleInputChange} required className={textareaClass} placeholder="Talep amacını belirtiniz..." />
          </Field>

          <label htmlFor="carry" className="flex w-fit cursor-pointer items-center gap-2.5 text-[13px] font-medium text-base-content">
            <input id="carry" type="checkbox" name="willCarryItems" checked={formData.willCarryItems} onChange={handleInputChange} className="checkbox checkbox-primary checkbox-sm rounded-[5px]" />
            Eşya veya bagaj taşınacak
          </label>

          <FormActions onCancel={onCancel} submitLabel="Araç Talebini Gönder" loading={loading} loadingLabel="Talebiniz Gönderiliyor..." />
        </form>
      </FormCard>
    </div>
  );
}
