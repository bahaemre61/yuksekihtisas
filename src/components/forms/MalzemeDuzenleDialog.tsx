'use client';

/** Talep sahibinin, 1. aşama onayından önce kendi kalemini düzenlediği pencere. */

import React, { useState } from 'react';
import axios from 'axios';
import { Dialog } from '@headlessui/react';
import { XMarkIcon } from '@heroicons/react/24/outline';
import { MATERIAL_TYPES, MATERIAL_UNITS } from '@/src/lib/materialOptions';
import { inputClass, selectClass, textareaClass } from './FormUI';
import type { IMaterialRequestData } from './MalzemeTalepPool';

const OTHER = 'Diğer';
const labelClass = 'mb-1.5 block text-[13px] font-semibold text-base-content';

/** Listede olmayan değer "Diğer + serbest metin" olarak açılır */
function initialChoice(value: string, options: readonly string[]) {
  return options.includes(value) && value !== OTHER
    ? { choice: value, custom: '' }
    : { choice: OTHER, custom: value === OTHER ? '' : value };
}

function ChoiceField({
  id,
  label,
  options,
  value,
  onChange,
}: {
  id: string;
  label: string;
  options: readonly string[];
  value: { choice: string; custom: string };
  onChange: (v: { choice: string; custom: string }) => void;
}) {
  return (
    <div>
      <label htmlFor={id} className={labelClass}>{label}</label>
      <select id={id} className={selectClass} value={value.choice} onChange={(e) => onChange({ ...value, choice: e.target.value })}>
        {options.map((o) => (
          <option key={o} value={o}>{o === OTHER ? 'Diğer (Özel Belirt)' : o}</option>
        ))}
      </select>
      {value.choice === OTHER && (
        <input
          type="text"
          aria-label={`${label} (özel)`}
          className={`${inputClass} mt-2`}
          value={value.custom}
          onChange={(e) => onChange({ ...value, custom: e.target.value })}
        />
      )}
    </div>
  );
}

export default function MalzemeDuzenleDialog({
  item,
  onClose,
  onSaved,
}: {
  item: IMaterialRequestData;
  onClose: () => void;
  onSaved: () => void;
}) {
  const [materialName, setMaterialName] = useState(item.materialName);
  const [type, setType] = useState(() => initialChoice(item.materialType, MATERIAL_TYPES));
  const [unit, setUnit] = useState(() => initialChoice(item.unit, MATERIAL_UNITS));
  const [quantity, setQuantity] = useState(String(item.quantity));
  const [description, setDescription] = useState(item.description || '');
  const [specification, setSpecification] = useState(item.specification || '');
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');

  const finalType = type.choice === OTHER ? type.custom.trim() : type.choice;
  const finalUnit = unit.choice === OTHER ? unit.custom.trim() : unit.choice;
  const valid = materialName.trim() && finalType && finalUnit && Number(quantity) > 0;

  const save = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!valid) return;
    setSaving(true);
    setError('');
    try {
      await axios.put(`/api/material-requests/${item._id}`, {
        materialName: materialName.trim(),
        materialType: finalType,
        unit: finalUnit,
        quantity: Number(quantity),
        description,
        specification,
      });
      onSaved();
    } catch (err: any) {
      setError(err.response?.data?.msg || 'Talep güncellenemedi.');
      setSaving(false);
    }
  };

  return (
    <Dialog open onClose={onClose} className="relative z-50">
      <div className="fixed inset-0 bg-base-content/40 backdrop-blur-sm" aria-hidden />
      <div className="fixed inset-0 z-10 overflow-y-auto">
        <div className="flex min-h-full items-center justify-center p-3 sm:p-6">
          <Dialog.Panel className="w-full max-w-lg rounded-2xl border border-base-300 bg-base-100 p-5 shadow-2xl sm:p-6">
            <div className="mb-4 flex items-start justify-between gap-3">
              <div>
                <Dialog.Title className="text-[17px] font-bold text-base-content">Talebi Düzenle</Dialog.Title>
                <p className="mt-0.5 text-xs text-base-content/60">1. aşama onayı verilene kadar değiştirebilirsiniz.</p>
              </div>
              <button type="button" onClick={onClose} aria-label="Kapat" className="inline-flex size-8 items-center justify-center rounded-lg text-base-content/60 hover:bg-base-200">
                <XMarkIcon className="size-4" aria-hidden />
              </button>
            </div>

            <form onSubmit={save} className="space-y-3.5">
              <div>
                <label htmlFor="edit-name" className={labelClass}>Malzeme Adı</label>
                <input id="edit-name" type="text" className={inputClass} value={materialName} onChange={(e) => setMaterialName(e.target.value)} />
              </div>
              <ChoiceField id="edit-type" label="Malzemenin Cinsi" options={MATERIAL_TYPES} value={type} onChange={setType} />
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label htmlFor="edit-qty" className={labelClass}>Miktar</label>
                  <input id="edit-qty" type="number" min={1} step="any" className={inputClass} value={quantity} onChange={(e) => setQuantity(e.target.value)} />
                </div>
                <ChoiceField id="edit-unit" label="Birim" options={MATERIAL_UNITS} value={unit} onChange={setUnit} />
              </div>
              <div>
                <label htmlFor="edit-desc" className={labelClass}>Gerekçe / Açıklama</label>
                <textarea id="edit-desc" rows={2} className={textareaClass} value={description} onChange={(e) => setDescription(e.target.value)} />
              </div>
              <div>
                <label htmlFor="edit-spec" className={labelClass}>Teknik Şartname / Detaylar</label>
                <textarea id="edit-spec" rows={2} className={textareaClass} value={specification} onChange={(e) => setSpecification(e.target.value)} />
              </div>

              {error && (
                <p role="alert" className="rounded-lg border border-status-danger-border bg-status-danger-bg px-3 py-2 text-xs font-semibold text-status-danger-fg">
                  {error}
                </p>
              )}

              <div className="flex justify-end gap-2 border-t border-base-300 pt-4">
                <button type="button" onClick={onClose} className="inline-flex h-10 items-center rounded-lg border border-base-300 bg-base-100 px-4 text-sm font-semibold text-base-content hover:bg-base-200">
                  Vazgeç
                </button>
                <button type="submit" disabled={!valid || saving} className="inline-flex h-10 items-center rounded-lg bg-primary px-5 text-sm font-semibold text-primary-content shadow-sm hover:bg-primary/90 disabled:opacity-50">
                  {saving ? 'Kaydediliyor...' : 'Kaydet'}
                </button>
              </div>
            </form>
          </Dialog.Panel>
        </div>
      </div>
    </Dialog>
  );
}
