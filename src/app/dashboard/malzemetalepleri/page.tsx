'use client';

import React, { useState, useEffect } from 'react';
import axios from 'axios';
import MalzemeTalepPool from '@/src/components/forms/MalzemeTalepPool';
import MalzemeTaleplerimView from '@/src/components/forms/MalzemeTaleplerimView';

// Onay yetkisi olan roller havuz (kontrol) görünümünü kullanır; diğerleri kendi taleplerini görür
const REVIEWER_ROLES = ['admin', 'supervisor', 'amir', 'kanit_sorumlu', 'raportor', 'mali_isler'];
import MalzemeTalepForm, { IUser } from '@/src/components/forms/MalzemeTalepForm';

export default function MalzemeTalepleriPage() {
  const [currentUser, setCurrentUser] = useState<IUser | null>(null);
  const [loading, setLoading] = useState(true);
  const [isNewFormModalOpen, setIsNewFormModalOpen] = useState(false);
  const [refreshKey, setRefreshKey] = useState(0);

  useEffect(() => {
    fetchUser();
  }, []);

  const fetchUser = async () => {
    try {
      const res = await axios.get('/api/me');
      setCurrentUser(res.data);
    } catch (err) {
      console.error('User fetch error:', err);
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="w-full max-w-[1750px] mx-auto space-y-6">
      {loading ? (
        <div className="flex flex-col items-center justify-center p-16 space-y-4">
          <span className="loading loading-spinner loading-lg text-primary"></span>
          <p className="text-xs font-semibold text-base-content/60 animate-pulse">Malzeme talepleri yükleniyor...</p>
        </div>
      ) : (
        REVIEWER_ROLES.includes(currentUser?.role ?? '') ? (
          <MalzemeTalepPool
            key={refreshKey}
            currentUser={currentUser}
            onOpenNewFormModal={currentUser?.canCreateMaterialRequest ? () => setIsNewFormModalOpen(true) : undefined}
          />
        ) : (
          <MalzemeTaleplerimView
            key={refreshKey}
            currentUser={currentUser}
            onOpenNewFormModal={currentUser?.canCreateMaterialRequest ? () => setIsNewFormModalOpen(true) : undefined}
          />
        )
      )}

      <MalzemeTalepForm
        isOpen={isNewFormModalOpen}
        onClose={() => setIsNewFormModalOpen(false)}
        currentUser={currentUser}
        onSuccess={() => setRefreshKey((prev) => prev + 1)}
      />
    </div>
  );
}
