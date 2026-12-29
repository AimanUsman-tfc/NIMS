import React, { useState } from 'react';
import {
  Archive,
  Check,
  ChevronDown,
  ChevronUp,
  Eye,
  GraduationCap,
  Import,
  Pencil,
  Plus,
  RefreshCw,
  Trash2,
  X
} from 'lucide-react';
import type { ClassProgramItem } from '../types';

interface AdminClassesManagerProps {
  classPrograms: ClassProgramItem[];
  isSaving: boolean;
  isRenamingSync: boolean;
  onAddClass: (name: string) => Promise<boolean>;
  onToggleActive: (id: string) => Promise<void>;
  onDeleteClass: (id: string) => Promise<void>;
  onImportExisting: () => Promise<void>;
  onRenameClassAndSync: (item: ClassProgramItem, newName: string) => Promise<boolean>;
}

export const AdminClassesManager: React.FC<AdminClassesManagerProps> = ({
  classPrograms,
  isSaving,
  isRenamingSync,
  onAddClass,
  onToggleActive,
  onDeleteClass,
  onImportExisting,
  onRenameClassAndSync
}) => {
  const [isExpanded, setIsExpanded] = useState(true);
  const [newClassName, setNewClassName] = useState('');
  const [editingId, setEditingId] = useState<string | null>(null);
  const [editingName, setEditingName] = useState('');
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);

  const activeCount = classPrograms.filter((c) => c.active).length;
  const archivedCount = classPrograms.length - activeCount;

  const handleAddSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = newClassName.trim();
    if (!trimmed) return;
    const ok = await onAddClass(trimmed);
    if (ok) setNewClassName('');
  };

  const handleConfirmRename = async (item: ClassProgramItem) => {
    const trimmed = editingName.trim();
    if (!trimmed) return;
    const ok = await onRenameClassAndSync(item, trimmed);
    if (ok) {
      setEditingId(null);
      setEditingName('');
    }
  };

  return (
    <div className="bg-white rounded-xl border border-slate-200 shadow-xs overflow-hidden">
      <div className="px-5 py-3.5 bg-slate-50 border-b border-slate-200 flex flex-wrap items-center justify-between gap-3">
        <button
          type="button"
          onClick={() => setIsExpanded((v) => !v)}
          className="flex items-center gap-2.5 text-left cursor-pointer"
        >
          <div className="w-8 h-8 rounded-lg bg-indigo-100 text-indigo-700 flex items-center justify-center shrink-0">
            <GraduationCap className="w-4.5 h-4.5" />
          </div>
          <div>
            <h3 className="text-sm font-bold text-slate-900 flex flex-wrap items-center gap-2">
              <span>Official Classes / Programs</span>
              <span className="text-[11px] font-semibold text-emerald-700 bg-emerald-50 border border-emerald-200 px-1.5 py-0.5 rounded">
                {activeCount} Active
              </span>
              {archivedCount > 0 && (
                <span className="text-[11px] font-semibold text-slate-600 bg-slate-200/70 px-1.5 py-0.5 rounded">
                  {archivedCount} Archived
                </span>
              )}
            </h3>
            <p className="text-[11px] text-slate-500">
              Students choose from active classes only (stored in 1 single database document).
            </p>
          </div>
          {isExpanded ? (
            <ChevronUp className="w-4 h-4 text-slate-400 ml-1" />
          ) : (
            <ChevronDown className="w-4 h-4 text-slate-400 ml-1" />
          )}
        </button>

        <button
          type="button"
          disabled={isSaving || isRenamingSync}
          onClick={onImportExisting}
          title="Scan saved students, test rooms, and results to import existing class names"
          className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold bg-white border border-slate-300 hover:bg-slate-100 text-slate-700 rounded-lg transition-colors cursor-pointer disabled:opacity-60"
        >
          <Import className="w-3.5 h-3.5" />
          <span>Import Existing Classes</span>
        </button>
      </div>

      {isExpanded && (
        <div className="p-5 space-y-4">
          <form onSubmit={handleAddSubmit} className="flex flex-col sm:flex-row gap-2">
            <input
              type="text"
              placeholder="Add new class / program (e.g. INTER-I, BSCS-1, DIT)"
              value={newClassName}
              onChange={(e) => setNewClassName(e.target.value)}
              maxLength={80}
              className="flex-1 px-3.5 py-2 text-sm rounded-lg border border-slate-300 focus:ring-2 focus:ring-indigo-500 outline-none"
            />
            <button
              type="submit"
              disabled={isSaving || isRenamingSync || !newClassName.trim()}
              className="inline-flex items-center justify-center gap-1.5 px-4 py-2 bg-indigo-600 hover:bg-indigo-700 text-white text-sm font-semibold rounded-lg transition-colors cursor-pointer disabled:opacity-50 shrink-0"
            >
              <Plus className="w-4 h-4" />
              <span>Add Class</span>
            </button>
          </form>

          {classPrograms.length === 0 ? (
            <div className="rounded-lg border border-dashed border-slate-300 bg-slate-50 px-4 py-5 text-center text-xs text-slate-500">
              No official classes added yet. Add a class above or click{' '}
              <strong className="text-slate-700">Import Existing Classes</strong> to pull names from
              your saved students and test rooms.
            </div>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-2.5">
              {classPrograms.map((item) => {
                const isEditing = editingId === item.id;
                const isConfirmDelete = confirmDeleteId === item.id;

                return (
                  <div
                    key={item.id}
                    className={`rounded-lg border px-3 py-2.5 flex flex-col gap-2 transition-colors ${
                      item.active
                        ? 'bg-white border-slate-200'
                        : 'bg-slate-50 border-slate-200/80 opacity-80'
                    }`}
                  >
                    {isEditing ? (
                      <div className="space-y-2">
                        <input
                          type="text"
                          value={editingName}
                          onChange={(e) => setEditingName(e.target.value)}
                          maxLength={80}
                          autoFocus
                          className="w-full px-2.5 py-1.5 text-xs font-semibold rounded border border-indigo-400 outline-none focus:ring-2 focus:ring-indigo-500"
                        />
                        <div className="flex flex-wrap items-center gap-1.5">
                          <button
                            type="button"
                            disabled={isRenamingSync || !editingName.trim()}
                            onClick={() => handleConfirmRename(item)}
                            className="inline-flex items-center gap-1 px-2.5 py-1 text-[11px] font-semibold bg-indigo-600 hover:bg-indigo-700 text-white rounded cursor-pointer disabled:opacity-60"
                          >
                            {isRenamingSync ? (
                              <RefreshCw className="w-3 h-3 animate-spin" />
                            ) : (
                              <Check className="w-3 h-3" />
                            )}
                            <span>{isRenamingSync ? 'Syncing...' : 'Rename & Sync All'}</span>
                          </button>
                          <button
                            type="button"
                            onClick={() => {
                              setEditingId(null);
                              setEditingName('');
                            }}
                            className="inline-flex items-center gap-1 px-2 py-1 text-[11px] font-semibold bg-slate-100 hover:bg-slate-200 text-slate-700 rounded cursor-pointer"
                          >
                            <X className="w-3 h-3" />
                            <span>Cancel</span>
                          </button>
                        </div>
                      </div>
                    ) : (
                      <div className="flex items-center justify-between gap-2">
                        <div className="min-w-0">
                          <span
                            className={`text-xs font-bold block truncate ${
                              item.active ? 'text-slate-900' : 'text-slate-500 line-through'
                            }`}
                          >
                            {item.name}
                          </span>
                          <span
                            className={`text-[10px] font-semibold uppercase tracking-wide ${
                              item.active ? 'text-emerald-700' : 'text-slate-500'
                            }`}
                          >
                            {item.active ? 'Active' : 'Archived (Hidden)'}
                          </span>
                        </div>

                        <div className="flex items-center gap-1 shrink-0">
                          {isConfirmDelete ? (
                            <>
                              <button
                                type="button"
                                disabled={isSaving}
                                onClick={async () => {
                                  await onDeleteClass(item.id);
                                  setConfirmDeleteId(null);
                                }}
                                className="px-2 py-1 text-[10px] font-bold bg-rose-600 hover:bg-rose-700 text-white rounded cursor-pointer"
                              >
                                Delete
                              </button>
                              <button
                                type="button"
                                onClick={() => setConfirmDeleteId(null)}
                                className="px-1.5 py-1 text-[10px] font-semibold bg-slate-100 text-slate-700 rounded cursor-pointer"
                              >
                                No
                              </button>
                            </>
                          ) : (
                            <>
                              <button
                                type="button"
                                onClick={() => {
                                  setEditingId(item.id);
                                  setEditingName(item.name);
                                }}
                                title="Rename class & sync to students, results, and test rooms"
                                className="p-1.5 text-slate-500 hover:text-indigo-700 hover:bg-indigo-50 rounded cursor-pointer"
                              >
                                <Pencil className="w-3.5 h-3.5" />
                              </button>
                              <button
                                type="button"
                                disabled={isSaving}
                                onClick={() => onToggleActive(item.id)}
                                title={
                                  item.active
                                    ? 'Archive (hide from new students without affecting old results)'
                                    : 'Restore to active list'
                                }
                                className="p-1.5 text-slate-500 hover:text-amber-700 hover:bg-amber-50 rounded cursor-pointer disabled:opacity-60"
                              >
                                {item.active ? (
                                  <Archive className="w-3.5 h-3.5" />
                                ) : (
                                  <Eye className="w-3.5 h-3.5" />
                                )}
                              </button>
                              <button
                                type="button"
                                onClick={() => setConfirmDeleteId(item.id)}
                                title="Remove from class list"
                                className="p-1.5 text-slate-400 hover:text-rose-600 hover:bg-rose-50 rounded cursor-pointer"
                              >
                                <Trash2 className="w-3.5 h-3.5" />
                              </button>
                            </>
                          )}
                        </div>
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          )}
        </div>
      )}
    </div>
  );
};
