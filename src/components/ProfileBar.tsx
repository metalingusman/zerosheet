import { useState } from 'react';
import { ArrowDownUp, BookmarkPlus, Check, Link2, Trash2 } from 'lucide-react';
import type { SavedProfile, TargetConfig } from '../types/target';

interface ProfileBarProps {
  profiles: SavedProfile[];
  currentConfig: TargetConfig;
  onSaveProfile: (name: string) => void;
  onLoadProfile: (profile: SavedProfile) => void;
  onDeleteProfile: (id: string) => void;
  onCopyShareLink: () => void;
  onOpenBackup: () => void;
  copiedShare: boolean;
}

export function ProfileBar({
  profiles,
  currentConfig,
  onSaveProfile,
  onLoadProfile,
  onDeleteProfile,
  onCopyShareLink,
  onOpenBackup,
  copiedShare,
}: ProfileBarProps) {
  const [saving, setSaving] = useState(false);
  const [nameInput, setNameInput] = useState('');
  const [selectedId, setSelectedId] = useState('');

  const handleSaveSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = nameInput.trim() || currentConfig.title.trim() || `${currentConfig.caliberLabel} ${currentConfig.bulletWeightGr}gr`;
    onSaveProfile(trimmed);
    setNameInput('');
    setSaving(false);
  };

  return (
    <div className="flex flex-wrap items-center gap-2">
      {/* Saved Profiles selector */}
      {profiles.length > 0 && (
        <div className="flex items-center gap-1">
          <label htmlFor="saved-profile-select" className="visually-hidden">
            Load saved pistol profile
          </label>
          <select
            id="saved-profile-select"
            value={selectedId}
            onChange={(e) => {
              const id = e.target.value;
              setSelectedId(id);
              const found = profiles.find((p) => p.id === id);
              if (found) onLoadProfile(found);
            }}
            className="max-w-[190px] rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs font-medium text-slate-800"
          >
            <option value="">Load saved pistol…</option>
            {profiles.map((p) => (
              <option key={p.id} value={p.id}>
                {p.name}
              </option>
            ))}
          </select>
          {selectedId && (
            <button
              type="button"
              onClick={() => {
                onDeleteProfile(selectedId);
                setSelectedId('');
              }}
              aria-label="Delete selected profile"
              title="Delete selected profile"
              className="rounded-lg border border-slate-200 bg-white p-1.5 text-slate-500 hover:border-red-200 hover:bg-red-50 hover:text-red-600"
            >
              <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
            </button>
          )}
        </div>
      )}

      {/* Save Profile inline popover/form */}
      {saving ? (
        <form onSubmit={handleSaveSubmit} className="flex items-center gap-1.5">
          <label htmlFor="new-profile-name" className="visually-hidden">
            Profile name
          </label>
          <input
            id="new-profile-name"
            type="text"
            autoFocus
            maxLength={40}
            value={nameInput}
            onChange={(e) => setNameInput(e.target.value)}
            placeholder="e.g. G19 + RMR 124gr"
            className="w-40 rounded-lg border border-cyan-500 bg-white px-2.5 py-1.5 text-xs text-slate-900"
          />
          <button
            type="submit"
            className="rounded-lg bg-cyan-700 px-2.5 py-1.5 text-xs font-semibold text-white hover:bg-cyan-800"
          >
            Save
          </button>
          <button
            type="button"
            onClick={() => setSaving(false)}
            className="rounded-lg border border-slate-200 bg-white px-2 py-1.5 text-xs text-slate-600 hover:bg-slate-50"
          >
            Cancel
          </button>
        </form>
      ) : (
        <button
          type="button"
          onClick={() => {
            setNameInput(currentConfig.title.trim());
            setSaving(true);
          }}
          className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-50"
        >
          <BookmarkPlus className="h-3.5 w-3.5" aria-hidden="true" />
          Save Setup
        </button>
      )}

      {/* Share Link */}
      <button
        type="button"
        onClick={onCopyShareLink}
        className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-50"
      >
        {copiedShare ? (
          <>
            <Check className="h-3.5 w-3.5 text-emerald-600" aria-hidden="true" />
            Link Copied
          </>
        ) : (
          <>
            <Link2 className="h-3.5 w-3.5" aria-hidden="true" />
            Share Link
          </>
        )}
      </button>

      {/* Export / Import Backup */}
      <button
        type="button"
        onClick={onOpenBackup}
        className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-50"
      >
        <ArrowDownUp className="h-3.5 w-3.5" aria-hidden="true" />
        Backup / Restore
      </button>
    </div>
  );
}
