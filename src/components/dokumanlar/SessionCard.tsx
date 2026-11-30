'use client';

import React from 'react';
import { ArrowRightIcon, UserPlusIcon, UserGroupIcon, PencilSquareIcon, TrashIcon } from '@heroicons/react/24/outline';
import { IUser } from './UserMultiSelect';

export interface IEvidenceSession {
  _id: string;
  title: string;
  description?: string;
  createdBy: IUser;
  reporters: IUser[];
  dataEntryUsers: IUser[];
  status: 'active' | 'completed' | 'archived';
  createdAt: string;
}

const initials = (name?: string) =>
  (name || '?')
    .split(' ')
    .filter(Boolean)
    .slice(0, 2)
    .map((p) => p[0]?.toLocaleUpperCase('tr-TR'))
    .join('');

export default function SessionCard({
  session,
  isSelected,
  currentUser,
  isSorumluOrAdmin,
  onSelectSession,
  onOpenAssignModal,
  isAdmin = false,
  onDelete
}: {
  session: IEvidenceSession;
  isSelected: boolean;
  currentUser: IUser | null;
  isSorumluOrAdmin: boolean;
  onSelectSession: (session: IEvidenceSession) => void;
  onOpenAssignModal: (session: IEvidenceSession) => void;
  isAdmin?: boolean;
  onDelete?: (session: IEvidenceSession) => void;
}) {
  const canAssign = isSorumluOrAdmin || session.createdBy?._id === currentUser?._id;

  return (
    <div
      className={`flex flex-col justify-between rounded-2xl border bg-base-100 p-5 shadow-sm transition hover:shadow-md ${
        isSelected ? 'border-primary/60 ring-1 ring-primary/20' : 'border-base-200 hover:border-base-300'
      }`}
    >
      <div>
        <div className="mb-2 flex items-start justify-between gap-3">
          <h3 className="line-clamp-1 text-base font-semibold text-base-content">{session.title}</h3>
          <span className="inline-flex shrink-0 items-center gap-1.5 rounded-full bg-success/10 px-2.5 py-0.5 text-xs font-medium text-success">
            <span className="h-1.5 w-1.5 rounded-full bg-success" />
            Aktif
          </span>
        </div>

        <p className="mb-4 line-clamp-2 min-h-[2.5rem] text-sm text-base-content/60">
          {session.description || 'Bu oturum için açıklama girilmedi.'}
        </p>

        <div className="flex items-center justify-between gap-3 border-t border-base-200 pt-4">
          <div className="flex min-w-0 items-center gap-2.5">
            <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-primary/10 text-xs font-semibold text-primary">
              {initials(session.createdBy?.name)}
            </span>
            <div className="min-w-0">
              <div className="truncate text-sm font-medium text-base-content">{session.createdBy?.name || 'Sorumlu'}</div>
              <div className="text-xs text-base-content/50">Oturum sahibi</div>
            </div>
          </div>

          <div className="flex shrink-0 items-center gap-3 text-xs text-base-content/60">
            <span className="inline-flex items-center gap-1" title="Raportör sayısı">
              <UserGroupIcon className="h-4 w-4" />
              {session.reporters?.length || 0}
            </span>
            <span className="inline-flex items-center gap-1" title="Veri girişi yapan kişi sayısı">
              <PencilSquareIcon className="h-4 w-4" />
              {session.dataEntryUsers?.length || 0}
            </span>
          </div>
        </div>
      </div>

      <div className="mt-5 flex gap-2">
        <button
          onClick={() => onSelectSession(session)}
          className="inline-flex flex-1 items-center justify-center gap-2 rounded-xl bg-primary px-4 py-2 text-sm font-semibold text-primary-content shadow-md shadow-primary/20 transition hover:brightness-95"
        >
          Dokümanı Yükle
          <ArrowRightIcon className="h-4 w-4" />
        </button>

        {canAssign && (
          <button
            onClick={() => onOpenAssignModal(session)}
            className="inline-flex items-center justify-center gap-1.5 rounded-xl border border-base-300 px-3.5 py-2 text-sm font-medium text-base-content transition hover:bg-base-200"
            title="Raportör ve kullanıcı ata"
          >
            <UserPlusIcon className="h-4 w-4" />
            Üyeler
          </button>
        )}

        {isAdmin && onDelete && (
          <button
            onClick={() => onDelete(session)}
            className="inline-flex items-center justify-center rounded-xl border border-error/30 px-3 py-2 text-error transition hover:bg-error hover:text-error-content"
            title="Oturumu sil"
            aria-label="Oturumu sil"
          >
            <TrashIcon className="h-4 w-4" />
          </button>
        )}
      </div>
    </div>
  );
}
