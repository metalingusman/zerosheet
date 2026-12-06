import { useEffect, useMemo, useState } from 'react';
import { Crosshair, Download, ExternalLink, Printer } from 'lucide-react';
import { DEFAULT_ALT_AMMO_FIELDS, DEFAULT_CONFIG, findAmmoPreset } from './data/presets';
import { solveBallistics } from './lib/ballistics';
import {
  applyBackupImport,
  decodeConfigFromQuery,
  encodeConfigToQuery,
  isAltShiftBindingValid,
  loadCustomLoads,
  loadLastConfig,
  loadProfiles,
  sanitizeConfig,
  saveCustomLoads,
  saveLastConfig,
  saveProfiles,
} from './lib/storage';
import { resolveTemplateUiTransition } from './lib/targetTemplates';
import { formatDistanceShort } from './lib/units';
import type { AmmoPreset, BackupPayload, SavedProfile, TargetConfig } from './types/target';
import { BackupDialog } from './components/BackupDialog';
import { CustomLoadDialog } from './components/CustomLoadDialog';
import { HoldoverTable } from './components/HoldoverTable';
import { ProfileBar } from './components/ProfileBar';
import { ReticleFitCheckBar } from './components/ReticleFitCheckBar';
import { TargetForm } from './components/TargetForm';
import { TargetPreview } from './components/TargetPreview';
import { TrajectoryChart } from './components/TrajectoryChart';
import type { ReticlePresetId } from './lib/reticleFitCheck';

function loadInitialState(): { config: TargetConfig; customLoads: AmmoPreset[] } {
  const customLoads = loadCustomLoads();
  const fromUrl = decodeConfigFromQuery(window.location.search, customLoads);
  if (fromUrl) return { config: fromUrl, customLoads };
  const saved = loadLastConfig();
  if (saved) return { config: saved, customLoads };
  return { config: DEFAULT_CONFIG, customLoads };
}

export default function App() {
  const [initial] = useState(loadInitialState);
  const [config, setConfig] = useState<TargetConfig>(initial.config);
  const [customLoads, setCustomLoads] = useState<AmmoPreset[]>(initial.customLoads);
  const [profiles, setProfiles] = useState<SavedProfile[]>(() => loadProfiles());
  const [statusMessage, setStatusMessage] = useState<string>('');
  const [toastMessage, setToastMessage] = useState<string>('');
  const [isGenerating, setIsGenerating] = useState(false);
  const [copiedShare, setCopiedShare] = useState(false);
  const [templateNotice, setTemplateNotice] = useState<string | null>(null);
  const [shiftInvalidationNotice, setShiftInvalidationNotice] = useState<string | null>(null);
  const [reticlePreset, setReticlePreset] = useState<ReticlePresetId>('off');

  const handleApplyWorkbenchPatch = (patch: Partial<TargetConfig>, announcement: string) => {
    updateConfig(patch);
    announce(announcement, true);
  };

  // Dialog states
  const [loadDialogOpen, setLoadDialogOpen] = useState(false);
  const [editingLoad, setEditingLoad] = useState<AmmoPreset | null>(null);
  const [customLoadTargetSlot, setCustomLoadTargetSlot] = useState<'zeroed' | 'alternate'>('zeroed');
  const [backupDialogOpen, setBackupDialogOpen] = useState(false);

  const solution = useMemo(() => solveBallistics(config), [config]);

  useEffect(() => {
    saveLastConfig(config);
  }, [config]);

  const updateConfig = (patch: Partial<TargetConfig>) => {
    const { nextConfig: transitioned, notice } = resolveTemplateUiTransition(
      config,
      patch,
      templateNotice,
    );

    let nextConfig = transitioned;
    const hasStoredShift =
      nextConfig.altMeasuredElevIn != null || nextConfig.altMeasuredWindIn != null;

    if (patch.altMeasuredElevIn === null && patch.altMeasuredWindIn === null) {
      // Explicit Clear button click or reset
      setShiftInvalidationNotice(null);
    } else if (patch.altShiftBinding) {
      // Newly committed measured shift clears any prior notice
      setShiftInvalidationNotice(null);
    } else if (
      nextConfig.zeroMode === 'alt-ammo' &&
      hasStoredShift &&
      !isAltShiftBindingValid(nextConfig)
    ) {
      nextConfig = {
        ...nextConfig,
        altMeasuredElevIn: null,
        altMeasuredWindIn: null,
        altShiftBinding: undefined,
      };
      setShiftInvalidationNotice(
        'Cleared measured shift because load, zero distance, or sight height changed. Re-confirm on paper or use the Pure G1 estimate.',
      );
    }

    setConfig(nextConfig);
    setTemplateNotice(notice);
  };

  const announce = (msg: string, showToast = false) => {
    setStatusMessage(msg);
    if (showToast) {
      setToastMessage(msg);
    }
  };

  useEffect(() => {
    if (!toastMessage) return;
    const t = setTimeout(() => setToastMessage(''), 3500);
    return () => clearTimeout(t);
  }, [toastMessage]);

  const buildPdfFilename = () => {
    const slug = (config.title.trim() || config.caliberLabel)
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/^-|-$/g, '');
    const zeroTag = formatDistanceShort(config.zeroDistanceYds, config.units);
    const modeTag =
      config.zeroMode === 'alt-ammo'
        ? `alt-${zeroTag}-zero-at-${formatDistanceShort(config.altTargetDistanceYds ?? config.zeroDistanceYds, config.units)}`
        : config.zeroMode === 'offset'
          ? `${zeroTag}-zero-at-${formatDistanceShort(config.targetDistanceYds, config.units)}`
          : `${zeroTag}-zero`;
    return `zerosheet-${slug}-${modeTag}.pdf`;
  };

  const handleDownloadPdf = async () => {
    setIsGenerating(true);
    try {
      const { generateTargetPdf } = await import('./lib/pdfGenerator');
      const bytes = await generateTargetPdf(config, solution);
      const blob = new Blob([bytes.buffer as ArrayBuffer], { type: 'application/pdf' });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = buildPdfFilename();
      document.body.appendChild(a);
      a.click();
      a.remove();
      setTimeout(() => URL.revokeObjectURL(url), 10000);
      announce(`Downloaded ${buildPdfFilename()}`);
    } catch (err) {
      console.error('PDF generation failed:', err);
      announce('Failed to generate PDF. Please try again.', true);
    } finally {
      setIsGenerating(false);
    }
  };

  const handleOpenPdfTab = async () => {
    setIsGenerating(true);
    try {
      const { generateTargetPdf } = await import('./lib/pdfGenerator');
      const bytes = await generateTargetPdf(config, solution);
      const blob = new Blob([bytes.buffer as ArrayBuffer], { type: 'application/pdf' });
      const url = URL.createObjectURL(blob);
      window.open(url, '_blank', 'noopener,noreferrer');
      setTimeout(() => URL.revokeObjectURL(url), 60000);
      announce('Opened vector PDF in a new tab for printing.');
    } catch (err) {
      console.error('PDF open failed:', err);
      announce('Failed to open PDF.', true);
    } finally {
      setIsGenerating(false);
    }
  };

  const handleSaveCustomLoad = (savedLoad: AmmoPreset) => {
    const isEdit = customLoads.some((l) => l.id === savedLoad.id);
    const updated = isEdit
      ? customLoads.map((l) => (l.id === savedLoad.id ? savedLoad : l))
      : [savedLoad, ...customLoads];
    setCustomLoads(updated);
    saveCustomLoads(updated);

    const applyZeroed = isEdit
      ? config.ammoPresetId === savedLoad.id
      : customLoadTargetSlot === 'zeroed';
    const applyAlt = isEdit
      ? config.altAmmoPresetId === savedLoad.id
      : customLoadTargetSlot === 'alternate';

    const patch: Partial<TargetConfig> = {};
    if (applyZeroed || (!applyAlt && !isEdit)) {
      patch.ammoPresetId = savedLoad.id;
      patch.caliberLabel = savedLoad.caliber;
      patch.bulletWeightGr = savedLoad.grain;
      patch.muzzleVelocityFps = savedLoad.muzzleVelocityFps;
      patch.bcG1 = savedLoad.bcG1;
      patch.loadDescriptor = savedLoad.compactDescriptor ?? '';
    }
    if (applyAlt) {
      patch.altAmmoPresetId = savedLoad.id;
      patch.altCaliberLabel = savedLoad.caliber;
      patch.altBulletWeightGr = savedLoad.grain;
      patch.altMuzzleVelocityFps = savedLoad.muzzleVelocityFps;
      patch.altBcG1 = savedLoad.bcG1;
      patch.altLoadDescriptor = savedLoad.compactDescriptor ?? '';
    }
    if (Object.keys(patch).length > 0) {
      updateConfig(patch);
    }

    announce(
      isEdit ? `Updated custom load "${savedLoad.label}"` : `Added custom load "${savedLoad.label}"`,
      true
    );
  };

  const handleDeleteCustomLoad = (id: string) => {
    const target = customLoads.find((l) => l.id === id);
    const updated = customLoads.filter((l) => l.id !== id);
    setCustomLoads(updated);
    saveCustomLoads(updated);

    const patch: Partial<TargetConfig> = {};
    if (config.ammoPresetId === id) {
      const fallback = findAmmoPreset(DEFAULT_CONFIG.ammoPresetId);
      if (fallback) {
        patch.ammoPresetId = fallback.id;
        patch.caliberLabel = fallback.caliber;
        patch.bulletWeightGr = fallback.grain;
        patch.muzzleVelocityFps = fallback.muzzleVelocityFps;
        patch.bcG1 = fallback.bcG1;
        patch.loadDescriptor = fallback.compactDescriptor ?? '';
      }
    }
    if (config.altAmmoPresetId === id) {
      const altFallbackId =
        DEFAULT_ALT_AMMO_FIELDS.altAmmoPresetId ?? DEFAULT_CONFIG.ammoPresetId;
      const altFallback = findAmmoPreset(altFallbackId);
      if (altFallback) {
        patch.altAmmoPresetId = altFallback.id;
        patch.altCaliberLabel = altFallback.caliber;
        patch.altBulletWeightGr = altFallback.grain;
        patch.altMuzzleVelocityFps = altFallback.muzzleVelocityFps;
        patch.altBcG1 = altFallback.bcG1;
        patch.altLoadDescriptor = altFallback.compactDescriptor ?? '';
      }
    }
    if (Object.keys(patch).length > 0) {
      updateConfig(patch);
    }

    if (target) {
      announce(`Deleted custom load "${target.label}"`, true);
    }
  };

  const handleImportBackup = (payload: BackupPayload, mode: 'merge' | 'replace') => {
    const result = applyBackupImport({ customLoads, profiles }, payload, mode);
    setCustomLoads(result.customLoads);
    saveCustomLoads(result.customLoads);
    setProfiles(result.profiles);
    saveProfiles(result.profiles);

    const summary =
      mode === 'replace'
        ? `Restored ${result.addedLoads} custom load(s) and ${result.addedProfiles} profile(s).`
        : `Merged ${result.addedLoads} new load(s) and ${result.addedProfiles} new profile(s)${
            result.skippedLoads + result.skippedProfiles > 0
              ? ` (${result.skippedLoads + result.skippedProfiles} duplicate skipped)`
              : ''
          }.`;
    announce(summary, true);
  };

  const handleSaveProfile = (name: string) => {
    const existing = profiles.find((p) => p.name.toLowerCase() === name.toLowerCase());
    const nextProfile: SavedProfile = {
      id: existing ? existing.id : crypto.randomUUID(),
      name,
      updatedAt: Date.now(),
      config: { ...config, title: config.title || name },
    };
    const updated = existing
      ? profiles.map((p) => (p.id === existing.id ? nextProfile : p))
      : [nextProfile, ...profiles];
    setProfiles(updated);
    saveProfiles(updated);
    announce(`Saved profile "${name}"`, true);
  };

  const handleLoadProfile = (profile: SavedProfile) => {
    setConfig(sanitizeConfig(profile.config));
    setTemplateNotice(null);
    setShiftInvalidationNotice(null);
    announce(`Loaded profile "${profile.name}"`, true);
  };

  const handleDeleteProfile = (id: string) => {
    const target = profiles.find((p) => p.id === id);
    const updated = profiles.filter((p) => p.id !== id);
    setProfiles(updated);
    saveProfiles(updated);
    if (target) announce(`Deleted profile "${target.name}"`, true);
  };

  const handleCopyShareLink = async () => {
    const query = encodeConfigToQuery(config);
    const shareUrl = `${window.location.origin}${window.location.pathname}?${query}`;
    try {
      await navigator.clipboard.writeText(shareUrl);
      window.history.replaceState(null, '', `?${query}`);
      setCopiedShare(true);
      announce('Shareable configuration URL copied to clipboard.');
      setTimeout(() => setCopiedShare(false), 2500);
    } catch {
      window.history.replaceState(null, '', `?${query}`);
      announce('Updated URL bar with shareable link.');
    }
  };

  const existingCustomCalibers = useMemo(
    () => Array.from(new Set(customLoads.map((l) => l.caliber))),
    [customLoads]
  );

  return (
    <div className="min-h-screen bg-slate-100 text-slate-900">
      {/* Live region for screen readers */}
      <div role="status" aria-live="polite" className="visually-hidden">
        {statusMessage}
      </div>

      {/* Subtle transient visual notification */}
      {toastMessage && (
        <div
          aria-hidden="true"
          className="fixed bottom-4 right-4 z-30 max-w-sm rounded-lg bg-slate-900 px-3.5 py-2.5 text-xs font-medium text-white shadow-lg ring-1 ring-slate-700"
        >
          {toastMessage}
        </div>
      )}

      {/* Top Application Header */}
      <header className="sticky top-0 z-20 border-b border-slate-200 bg-white/95 backdrop-blur-xs">
        <div className="mx-auto flex max-w-[1440px] flex-wrap items-center justify-between gap-3 px-4 py-3 sm:px-6">
          <div className="flex items-center gap-2.5">
            <div className="flex h-9 w-9 items-center justify-center rounded-lg bg-slate-900 text-cyan-400">
              <Crosshair className="h-5 w-5" aria-hidden="true" />
            </div>
            <div>
              <h1 className="text-base font-bold tracking-tight text-slate-950">ZeroSheet</h1>
              <p className="text-xs text-slate-500">
                1:1 Vector Pistol Zeroing Targets &amp; G1 Holdovers
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2.5">
            <ProfileBar
              profiles={profiles}
              currentConfig={config}
              onSaveProfile={handleSaveProfile}
              onLoadProfile={handleLoadProfile}
              onDeleteProfile={handleDeleteProfile}
              onCopyShareLink={handleCopyShareLink}
              onOpenBackup={() => setBackupDialogOpen(true)}
              copiedShare={copiedShare}
            />

            <button
              type="button"
              onClick={handleDownloadPdf}
              disabled={isGenerating}
              className="inline-flex items-center gap-2 rounded-lg bg-slate-900 px-3.5 py-2 text-xs font-semibold text-white shadow-xs hover:bg-slate-800 disabled:opacity-60"
            >
              <Download className="h-4 w-4" aria-hidden="true" />
              {isGenerating ? 'Building PDF…' : 'Download PDF'}
            </button>
          </div>
        </div>
      </header>

      {/* Main Responsive Workspace */}
      <main className="mx-auto grid max-w-[1440px] grid-cols-1 gap-6 px-4 py-5 sm:px-6 lg:grid-cols-[380px_minmax(0,1fr)] xl:grid-cols-[400px_minmax(0,1fr)]">
        {/* Left Sidebar: Configuration Form */}
        <aside className="lg:sticky lg:top-20 lg:self-start">
          <TargetForm
            config={config}
            solution={solution}
            customLoads={customLoads}
            templateNotice={templateNotice}
            onDismissTemplateNotice={() => setTemplateNotice(null)}
            shiftInvalidationNotice={shiftInvalidationNotice}
            onDismissShiftInvalidationNotice={() => setShiftInvalidationNotice(null)}
            onChange={updateConfig}
            onAddCustomLoad={(slot = 'zeroed') => {
              setCustomLoadTargetSlot(slot);
              setEditingLoad(null);
              setLoadDialogOpen(true);
            }}
            onEditCustomLoad={(load, slot = 'zeroed') => {
              setCustomLoadTargetSlot(slot);
              setEditingLoad(load);
              setLoadDialogOpen(true);
            }}
            onDeleteCustomLoad={handleDeleteCustomLoad}
          />
        </aside>

        {/* Right Workspace: Live Target Sheet + Trajectory + Holdover Table */}
        <div className="flex min-w-0 flex-col gap-5">
          {/* Live Target Preview Card */}
          <section
            aria-labelledby="preview-heading"
            className="rounded-xl border border-slate-200 bg-white p-4 shadow-xs"
          >
            <div className="mb-3 flex flex-wrap items-center justify-between gap-3">
              <div>
                <h2 id="preview-heading" className="text-sm font-semibold text-slate-900">
                  Live 1:1 Target Preview
                </h2>
                <p className="text-xs text-slate-500">
                  Print PDF at <strong>100% / Actual Size</strong> (disable &ldquo;Fit to Page&rdquo;)
                  and check the top-right scale box.
                </p>
              </div>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={handleOpenPdfTab}
                  disabled={isGenerating}
                  className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-50 disabled:opacity-60"
                >
                  <Printer className="h-3.5 w-3.5" aria-hidden="true" />
                  Print / Open PDF
                  <ExternalLink className="h-3 w-3 opacity-60" aria-hidden="true" />
                </button>
                <button
                  type="button"
                  onClick={handleDownloadPdf}
                  disabled={isGenerating}
                  className="inline-flex items-center gap-1.5 rounded-lg bg-cyan-700 px-3 py-1.5 text-xs font-semibold text-white hover:bg-cyan-800 disabled:opacity-60"
                >
                  <Download className="h-3.5 w-3.5" aria-hidden="true" />
                  Download PDF
                </button>
              </div>
            </div>

            <ReticleFitCheckBar
              config={config}
              solution={solution}
              reticlePreset={reticlePreset}
              onChangeReticlePreset={setReticlePreset}
              onApplyFix={handleApplyWorkbenchPatch}
            />

            <TargetPreview config={config} solution={solution} reticlePreset={reticlePreset} />
          </section>

          {/* Interactive Trajectory Chart */}
          <TrajectoryChart
            config={config}
            solution={solution}
            onApplyZero={handleApplyWorkbenchPatch}
          />

          {/* Customizable Holdover Table */}
          <HoldoverTable
            config={config}
            solution={solution}
            onChangeDistances={(holdoverDistancesYds) => updateConfig({ holdoverDistancesYds })}
          />
        </div>
      </main>

      {/* Modals */}
      <CustomLoadDialog
        open={loadDialogOpen}
        editingLoad={editingLoad}
        existingCustomCalibers={existingCustomCalibers}
        units={config.units}
        onClose={() => {
          setLoadDialogOpen(false);
          setEditingLoad(null);
        }}
        onSave={handleSaveCustomLoad}
      />

      <BackupDialog
        open={backupDialogOpen}
        customLoads={customLoads}
        profiles={profiles}
        onClose={() => setBackupDialogOpen(false)}
        onImport={handleImportBackup}
      />
    </div>
  );
}
