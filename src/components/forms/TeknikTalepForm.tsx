'use client';

import { useState, FormEvent, ChangeEvent, useEffect } from "react";
import { useRouter } from 'next/navigation';
import {
  CheckCircleIcon,
  ClockIcon,
  ComputerDesktopIcon,
  ExclamationTriangleIcon,
  LockClosedIcon,
  WrenchScrewdriverIcon,
} from '@heroicons/react/24/outline';
import { ChoiceGroup, ChoiceTile, Field, FormActions, FormCard, inputClass, selectClass, textareaClass } from './FormUI';
import Alert from '@/src/components/ui/Alert';

export default function TeknikTalepForm({ onCancel }: { onCancel?: () => void } = {}) {

  const [loading, setLoading] = useState(false);
  const [message, setMessage] = useState<{ type: 'success' | 'error', text: string } | null>(null);

  // --- YENİ EKLENEN KISIM: İLÇELER STATE'İ ---
  const [locations, setLocations] = useState<string[]>([]);
  const [locationsLoading, setLocationsLoading] = useState(true);

  const [canSelectHighPriority, setCanSelectHighPriority] = useState(false);
  const router = useRouter();


  useEffect(() => {
    const checkUserRole = async () => {
      try {
        const res = await fetch('/api/me');
        const data = await res.json();


        if (data.role === 'itadmin' || data.role === 'admin' || data.role === 'amir' || data.role === 'ADMIN' || data.role === 'AMIR' || data.role === 'TECHAMIR' || data.role === 'techamir' || data.role === 'SUPERVISOR' || data.role === 'supervisor') {
          setCanSelectHighPriority(true);
        }
      } catch (error) {
        console.error('Yetki kontrolü yapılamadı', error);
      }
    };

    checkUserRole();
  }, []);

  const [category, setCategory] = useState<'technical' | 'it'>('technical');
  const isIt = category === 'it';

  const [formData, setFormData] = useState({
    title: '',
    description: '',
    location: '',
    customLocation: '',
    priority: 'MEDIUM',
  });

  const [file, setFile] = useState<File | null>(null);

  useEffect(() => {
    const fetchLocations = async () => {
      try {
        const res = await fetch('/api/locations');

        if (!res.ok) {
          throw new Error('Veri çekilemedi.');
        }

        const result = await res.json();

        if (Array.isArray(result.data)) {
          setLocations(result.data);
        } else {
          console.error('API formatı beklenildiği gibi değil:', result);
          setMessage({ type: 'error', text: 'İlçe listesi yüklenemedi.' });
        }

      } catch (error) {
        console.error('Fetch Hatası:', error);
      } finally {
        setLocationsLoading(false);
      }
    };

    fetchLocations();
  }, []);

  const handleInputChange = (e: ChangeEvent<HTMLInputElement | HTMLTextAreaElement | HTMLSelectElement>) => {
    const { name, value } = e.target;
    setFormData(prev => ({ ...prev, [name]: value }));
  };

  const handleFileChange = (e: ChangeEvent<HTMLInputElement>) => {
    if (e.target.files && e.target.files[0]) {
      const selectedFile = e.target.files[0];

      const allowedTypes = ['image/jpeg', 'image/png', 'image/jpg', 'image/webp'];
      if (!allowedTypes.includes(selectedFile.type)) {
        setMessage({ type: 'error', text: 'Sadece JPG, PNG veya WEBP formatında resim yükleyebilirsiniz.' });
        e.target.value = '';
        setFile(null);
        return;
      }

      const maxSize = 5 * 1024 * 1024;
      if (selectedFile.size > maxSize) {
        setMessage({ type: 'error', text: 'Dosya boyutu 5MB\'dan büyük olamaz.' });
        e.target.value = '';
        setFile(null);
        return;
      }

      setFile(selectedFile);
      setMessage(null);
    }
  };

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setLoading(true);
    setMessage(null);

    const finalLocation = formData.location === 'other' ? formData.customLocation.trim() : formData.location;
    if (!finalLocation) {
      setMessage({ type: 'error', text: 'Lütfen geçerli bir yerleşke seçin veya girin.' });
      setLoading(false);
      return;
    }

    try {
      const dataToSend = new FormData();

      dataToSend.append('title', formData.title);
      dataToSend.append('description', formData.description);
      dataToSend.append('location', finalLocation);
      dataToSend.append('priority', formData.priority);
      dataToSend.append('category', category);

      if (file) {
        dataToSend.append('screenshot', file);
      }

      const response = await fetch('/api/technicalrequests', {
        method: 'POST',
        body: dataToSend,
      });

      const result = await response.json();

      if (!response.ok) {
        throw new Error(result.message || 'Bir hata oluştu');
      }

      setMessage({ type: 'success', text: 'Talep başarıyla oluşturuldu!' });

      setFormData({
        title: '',
        description: '',
        location: '',
        customLocation: '',
        priority: 'MEDIUM',
      });
      setFile(null);
      const fileInput = document.getElementById('fileInput') as HTMLInputElement;
      if (fileInput) fileInput.value = '';

      setTimeout(() => {
        router.push('/dashboard/tekniktaleplerim');
      }, 2000);

    } catch (error: any) {
      setMessage({ type: 'error', text: error.message });
    } finally {
      setLoading(false);
    }
  };

  return (
    <div>
      <FormCard
        title={isIt ? 'Bilgi İşlem Destek Formu' : 'Teknik Destek Formu'}
        description="Arızayı ve konumunu belirtin; talebiniz ilgili ekibin ekranına düşer."
      >
        {message && (
          <div className="mb-5">
            <Alert variant={message.type === 'success' ? 'success' : 'error'} onClose={() => setMessage(null)}>
              {message.text}
            </Alert>
          </div>
        )}

        <form onSubmit={handleSubmit} className="space-y-5">
          {/* Talep Türü: talep hangi ekibe düşecek */}
          <ChoiceGroup label="Talep Türü" required className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <ChoiceTile
              selected={!isIt}
              onClick={() => setCategory('technical')}
              icon={<WrenchScrewdriverIcon />}
              title="Teknik Servis"
              description="Elektrik, tesisat, mobilya, cihaz/ekipman arızaları"
            />
            <ChoiceTile
              selected={isIt}
              onClick={() => setCategory('it')}
              icon={<ComputerDesktopIcon />}
              title="Bilgi İşlem"
              description="Bilgisayar, yazılım, ağ/internet, hesap ve e-posta sorunları"
            />
          </ChoiceGroup>

          <div className="grid grid-cols-1 gap-5 md:grid-cols-2">
            {/* Başlık */}
            <Field label="Konu Başlığı" htmlFor="title" required helper="Sorunu kısaca özetleyin.">
              <input
                id="title"
                type="text"
                name="title"
                required
                value={formData.title}
                onChange={handleInputChange}
                placeholder={isIt ? 'Örn: E-posta hesabıma giremiyorum' : 'Örn: Kalorifer bozuk, odamdaki prizler çalışmıyor'}
                className={inputClass}
              />
            </Field>

            {/* Yerleşke Seçimi */}
            <Field label="Yerleşke" htmlFor="location" required helper="Listeden seçin veya 'Diğer' ile konum yazın.">
              <select
                id="location"
                name="location"
                required
                value={formData.location}
                onChange={handleInputChange}
                disabled={locationsLoading}
                className={selectClass}
              >
                <option value="">{locationsLoading ? 'Yükleniyor...' : 'Seçiniz'}</option>
                {!locationsLoading && locations.map((loc, index) => (
                  <option key={index} value={loc}>
                    {loc}
                  </option>
                ))}
                <option value="other">+ DİĞER (Elle Gir)</option>
              </select>
              {formData.location === 'other' && (
                <input
                  type="text"
                  name="customLocation"
                  aria-label="Yerleşke / Konum"
                  value={formData.customLocation}
                  onChange={handleInputChange}
                  placeholder="Yerleşke / Konum giriniz..."
                  className={`${inputClass} mt-2`}
                  required
                />
              )}
            </Field>
          </div>

          {/* Aciliyet */}
          <ChoiceGroup
            label="Aciliyet Durumu"
            helper="Acil durumlar ilgili ekip ekranında en üstte ve kırmızı olarak listelenir."
            className="grid grid-cols-1 gap-3 sm:grid-cols-3"
          >
            <ChoiceTile
              selected={formData.priority === 'LOW'}
              onClick={() => setFormData(prev => ({ ...prev, priority: 'LOW' }))}
              icon={<CheckCircleIcon />}
              title="Düşük"
            />
            <ChoiceTile
              selected={formData.priority === 'MEDIUM'}
              onClick={() => setFormData(prev => ({ ...prev, priority: 'MEDIUM' }))}
              icon={<ClockIcon />}
              title="Normal"
            />
            <ChoiceTile
              tone="danger"
              disabled={!canSelectHighPriority}
              selected={formData.priority === 'HIGH'}
              onClick={() => canSelectHighPriority && setFormData(prev => ({ ...prev, priority: 'HIGH' }))}
              icon={canSelectHighPriority ? <ExclamationTriangleIcon /> : <LockClosedIcon />}
              title="ACİL DURUM"
              description={canSelectHighPriority ? undefined : 'Sadece amir seçebilir'}
            />
          </ChoiceGroup>

          {/* Açıklama */}
          <Field label="Arıza Detayı" htmlFor="description" required>
            <textarea
              id="description"
              name="description"
              required
              rows={4}
              value={formData.description}
              onChange={handleInputChange}
              placeholder="Sorunu detaylı bir şekilde anlatınız..."
              className={textareaClass}
            ></textarea>
          </Field>

          {/* Dosya Yükleme */}
          <Field label="Ekran Görüntüsü (Opsiyonel)" htmlFor="fileInput" helper="JPG, PNG veya WEBP · en fazla 5 MB">
            <input
              id="fileInput"
              type="file"
              accept="image/*"
              onChange={handleFileChange}
              className="file-input file-input-bordered w-full rounded-lg border-base-300 text-sm"
            />
          </Field>

          <FormActions
            onCancel={onCancel}
            submitLabel={isIt ? 'Bilgi İşlem Talebi Gönder' : 'Teknik Talebi Gönder'}
            loading={loading}
          />
        </form>
      </FormCard>
    </div>
  );
}
