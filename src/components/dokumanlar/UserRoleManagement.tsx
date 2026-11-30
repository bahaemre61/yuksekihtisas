'use client';

import React, { useMemo, useState } from 'react';
import axios from 'axios';
import { ShieldCheckIcon, MagnifyingGlassIcon, UsersIcon } from '@heroicons/react/24/outline';
import { IUser } from './UserMultiSelect';

const ROLE_OPTIONS = [
  { value: 'kanit_sorumlu', title: 'Alan sorumlusu (Amir)', desc: 'Oturum oluşturur, üye atar, inceler.' },
  { value: 'raportor', title: 'Raportör', desc: 'Yüklenen belgeleri inceler ve karar verir.' },
  { value: 'user', title: 'Normal kullanıcı', desc: 'Sadece veri girişi yapar.' },
];

const ROLE_LABELS: Record<string, { label: string; cls: string }> = {
  admin: { label: 'Admin', cls: 'bg-error/10 text-error' },
  kanit_sorumlu: { label: 'Alan sorumlusu', cls: 'bg-primary/10 text-primary' },
  supervisor: { label: 'Süpervizör', cls: 'bg-primary/10 text-primary' },
  amir: { label: 'Amir', cls: 'bg-primary/10 text-primary' },
  raportor: { label: 'Raportör', cls: 'bg-warning/10 text-warning' },
  user: { label: 'Kullanıcı', cls: 'bg-base-200 text-base-content/70' },
};

const roleBadge = (role: string) =>
  ROLE_LABELS[role] || { label: role, cls: 'bg-base-200 text-base-content/70' };

const initials = (name?: string) =>
  (name || '?')
    .split(' ')
    .filter(Boolean)
    .slice(0, 2)
    .map((p) => p[0]?.toLocaleUpperCase('tr-TR'))
    .join('');

const inputCls =
  'w-full rounded-lg border border-base-300 bg-base-100 px-3.5 py-2.5 text-sm outline-none transition placeholder:text-base-content/40 focus:border-primary focus:ring-2 focus:ring-primary/20';

export default function UserRoleManagement({
  allUsers,
  onRefresh,
}: {
  allUsers: IUser[];
  onRefresh: () => void;
}) {
  const [selectedUserForRole, setSelectedUserForRole] = useState<string>('');
  const [newRoleForUser, setNewRoleForUser] = useState<string>('kanit_sorumlu');
  const [saving, setSaving] = useState(false);
  const [query, setQuery] = useState('');

  const handleAssignUserRole = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedUserForRole) {
      alert('Lütfen bir kullanıcı seçin.');
      return;
    }
    setSaving(true);
    try {
      const res = await axios.post('/api/evidence/users', {
        targetUserId: selectedUserForRole,
        newRole: newRoleForUser,
      });
      alert(res.data.msg);
      setSelectedUserForRole('');
      onRefresh();
    } catch (err: unknown) {
      const msg = axios.isAxiosError(err) ? err.response?.data?.msg : undefined;
      alert(msg || 'Rol atama hatası');
    } finally {
      setSaving(false);
    }
  };

  const filteredUsers = useMemo(() => {
    const q = query.trim().toLocaleLowerCase('tr-TR');
    if (!q) return allUsers;
    return allUsers.filter(
      (u) =>
        u.name?.toLocaleLowerCase('tr-TR').includes(q) ||
        u.email?.toLocaleLowerCase('tr-TR').includes(q)
    );
  }, [allUsers, query]);

  return (
    <div className="grid grid-cols-1 gap-6 lg:grid-cols-[22rem_minmax(0,1fr)]">
      {/* ───── SOL: ROL ATAMA FORMU ───── */}
      <form
        onSubmit={handleAssignUserRole}
        className="space-y-6 rounded-2xl border border-base-200 bg-base-100 p-6 shadow-sm lg:sticky lg:top-6 lg:self-start"
      >
        <header>
          <h3 className="text-base font-semibold text-base-content">Rol ata</h3>
          <p className="mt-0.5 text-sm text-base-content/60">Kullanıcıya Alan Sorumlusu veya Raportör yetkisi tanımlayın.</p>
        </header>

        <div>
          <label className="mb-1.5 block text-sm font-medium text-base-content/80">
            Kullanıcı <span className="text-error">*</span>
          </label>
          <select
            className={inputCls}
            value={selectedUserForRole}
            onChange={(e) => setSelectedUserForRole(e.target.value)}
            required
          >
            <option value="">Kullanıcı seçiniz</option>
            {allUsers.map((u) => (
              <option key={u._id} value={u._id}>
                {u.name} ({u.email})
              </option>
            ))}
          </select>
        </div>

        <fieldset>
          <legend className="mb-2 text-sm font-medium text-base-content/80">
            Atanacak rol <span className="text-error">*</span>
          </legend>
          <div className="space-y-2" role="radiogroup">
            {ROLE_OPTIONS.map((r) => {
              const selected = newRoleForUser === r.value;
              return (
                <button
                  key={r.value}
                  type="button"
                  role="radio"
                  aria-checked={selected}
                  onClick={() => setNewRoleForUser(r.value)}
                  className={`flex w-full items-start gap-3 rounded-xl border p-3 text-left transition ${
                    selected
                      ? 'border-primary bg-primary/5 ring-1 ring-primary/30'
                      : 'border-base-200 hover:border-base-300 hover:bg-base-200/40'
                  }`}
                >
                  <span
                    className={`mt-0.5 flex h-4 w-4 shrink-0 items-center justify-center rounded-full border ${
                      selected ? 'border-primary' : 'border-base-300'
                    }`}
                  >
                    {selected && <span className="h-2 w-2 rounded-full bg-primary" />}
                  </span>
                  <span className="min-w-0">
                    <span className="block text-sm font-medium text-base-content">{r.title}</span>
                    <span className="block text-xs text-base-content/60">{r.desc}</span>
                  </span>
                </button>
              );
            })}
          </div>
        </fieldset>

        <button
          type="submit"
          disabled={saving || !selectedUserForRole}
          className="inline-flex w-full items-center justify-center gap-2 rounded-lg bg-primary px-5 py-2.5 text-sm font-semibold text-primary-content shadow-md shadow-primary/25 transition hover:brightness-95 disabled:cursor-not-allowed disabled:opacity-50 disabled:shadow-none"
        >
          {saving ? (
            <span className="loading loading-spinner loading-xs" />
          ) : (
            <>
              <ShieldCheckIcon className="h-4 w-4" />
              Yetkiyi tanımla
            </>
          )}
        </button>
      </form>

      {/* ───── SAĞ: KULLANICI LİSTESİ ───── */}
      <section className="rounded-2xl border border-base-200 bg-base-100 shadow-sm">
        <div className="flex flex-col gap-3 border-b border-base-200 px-6 py-5 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <h3 className="text-base font-semibold text-base-content">Kullanıcılar</h3>
            <p className="mt-0.5 text-sm text-base-content/60">{allUsers.length} kullanıcı</p>
          </div>
          <div className="relative sm:w-64">
            <MagnifyingGlassIcon className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-base-content/40" />
            <input
              type="search"
              className={`${inputCls} pl-9`}
              placeholder="Ad veya e-posta ara"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
            />
          </div>
        </div>

        {filteredUsers.length === 0 ? (
          <div className="flex flex-col items-center gap-3 px-6 py-14 text-center">
            <span className="flex h-12 w-12 items-center justify-center rounded-xl bg-primary/10 text-primary">
              <UsersIcon className="h-6 w-6" />
            </span>
            <p className="text-sm text-base-content/60">Eşleşen kullanıcı bulunamadı.</p>
          </div>
        ) : (
          <ul className="divide-y divide-base-200">
            {filteredUsers.map((u) => {
              const rb = roleBadge(u.role);
              const selected = selectedUserForRole === u._id;
              return (
                <li key={u._id}>
                  <button
                    type="button"
                    onClick={() => setSelectedUserForRole(u._id)}
                    className={`flex w-full items-center gap-3 px-6 py-3.5 text-left transition ${
                      selected ? 'bg-primary/5' : 'hover:bg-base-200/40'
                    }`}
                    title="Rol atamak için seç"
                  >
                    <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-primary/10 text-xs font-semibold text-primary">
                      {initials(u.name)}
                    </span>
                    <span className="min-w-0 flex-1">
                      <span className="block truncate text-sm font-medium text-base-content">{u.name}</span>
                      <span className="block truncate text-xs text-base-content/50">{u.email}</span>
                    </span>
                    <span className={`shrink-0 whitespace-nowrap rounded-full px-2.5 py-1 text-xs font-medium ${rb.cls}`}>
                      {rb.label}
                    </span>
                  </button>
                </li>
              );
            })}
          </ul>
        )}
      </section>
    </div>
  );
}
