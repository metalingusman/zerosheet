import { useState } from 'react';
import { Plus, RotateCcw, X } from 'lucide-react';
import { DEFAULT_HOLDOVER_DISTANCES_YDS } from '../data/presets';
import type { BallisticSolution, TargetConfig } from '../types/target';
import {
  formatDistance,
  formatDistanceShort,
  formatHoldInstruction,
  formatSignedOffset,
  formatVelocity,
  metersToYds,
} from '../lib/units';

interface HoldoverTableProps {
  config: TargetConfig;
  solution: BallisticSolution;
  onChangeDistances: (distancesYds: number[]) => void;
}

export function HoldoverTable({ config, solution, onChangeDistances }: HoldoverTableProps) {
  const [newDist, setNewDist] = useState('');
  const [error, setError] = useState<string | null>(null);

  const hasClicks = solution.clicksPerGridSquare !== null;

  const handleAddDistance = (e: React.FormEvent) => {
    e.preventDefault();
    const parsed = Number(newDist.trim());
    const maxAllowed = config.units === 'metric' ? 180 : 200;
    if (!Number.isFinite(parsed) || parsed < 1 || parsed > maxAllowed) {
      setError(`Enter a distance between 1 and ${maxAllowed} ${config.units === 'metric' ? 'm' : 'yd'}.`);
      return;
    }

    const distYds = config.units === 'metric' ? metersToYds(parsed) : parsed;
    const roundedYds = Math.round(distYds * 100) / 100;
    const exists = config.holdoverDistancesYds.some((d) => Math.abs(d - roundedYds) < 0.25);
    if (exists) {
      setError('That distance is already in the table.');
      return;
    }

    const updated = [...config.holdoverDistancesYds, roundedYds].sort((a, b) => a - b);
    onChangeDistances(updated);
    setNewDist('');
    setError(null);
  };

  const handleRemoveDistance = (distYds: number) => {
    if (config.holdoverDistancesYds.length <= 1) return;
    onChangeDistances(config.holdoverDistancesYds.filter((d) => Math.abs(d - distYds) > 0.05));
  };

  const handleResetDefaults = () => {
    if (config.units === 'metric') {
      onChangeDistances([3, 5, 7, 10, 15, 25, 50].map((m) => Math.round(metersToYds(m) * 100) / 100));
    } else {
      onChangeDistances([...DEFAULT_HOLDOVER_DISTANCES_YDS]);
    }
    setError(null);
  };

  return (
    <section
      aria-labelledby="holdover-table-heading"
      className="rounded-xl border border-slate-200 bg-white p-4 shadow-xs"
    >
      <div className="mb-3 flex flex-wrap items-start justify-between gap-3">
        <div>
          <h2 id="holdover-table-heading" className="text-sm font-semibold text-slate-900">
            Holdover &amp; Elevation Table
          </h2>
          <p className="text-xs text-slate-500">
            Add or remove distances to customize both this table and the holdover footer printed on the PDF.
          </p>
        </div>
        <button
          type="button"
          onClick={handleResetDefaults}
          className="inline-flex items-center gap-1.5 rounded-md border border-slate-200 bg-white px-2.5 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50"
        >
          <RotateCcw className="h-3.5 w-3.5" aria-hidden="true" />
          Reset defaults
        </button>
      </div>

      {/* Custom distance add form + active chips */}
      <div className="mb-3 flex flex-wrap items-center gap-2">
        <form onSubmit={handleAddDistance} className="flex items-center gap-1.5">
          <label htmlFor="add-distance-input" className="visually-hidden">
            Add holdover distance ({config.units === 'metric' ? 'meters' : 'yards'})
          </label>
          <input
            id="add-distance-input"
            name="addDistance"
            type="text"
            inputMode="decimal"
            value={newDist}
            onChange={(e) => {
              setNewDist(e.target.value);
              if (error) setError(null);
            }}
            placeholder={config.units === 'metric' ? 'Add m (e.g. 35)' : 'Add yd (e.g. 35)'}
            aria-invalid={error ? 'true' : undefined}
            aria-describedby={error ? 'add-distance-error' : undefined}
            className="w-36 rounded-md border border-slate-300 bg-white px-2.5 py-1.5 text-sm text-slate-900 placeholder:text-slate-400"
          />
          <button
            type="submit"
            className="inline-flex items-center gap-1 rounded-md bg-slate-800 px-2.5 py-1.5 text-xs font-semibold text-white hover:bg-slate-700"
          >
            <Plus className="h-3.5 w-3.5" aria-hidden="true" />
            Add
          </button>
        </form>

        <div className="flex flex-wrap items-center gap-1.5">
          {config.holdoverDistancesYds
            .slice()
            .sort((a, b) => a - b)
            .map((d) => (
              <span
                key={d}
                className="inline-flex items-center gap-1 rounded-full border border-slate-200 bg-slate-100 py-0.5 pl-2.5 pr-1 text-xs font-medium text-slate-700"
              >
                {formatDistanceShort(d, config.units)}
                <button
                  type="button"
                  onClick={() => handleRemoveDistance(d)}
                  disabled={config.holdoverDistancesYds.length <= 1}
                  aria-label={`Remove ${formatDistance(d, config.units)}`}
                  className="rounded-full p-0.5 text-slate-500 hover:bg-slate-200 hover:text-slate-900 disabled:opacity-30"
                >
                  <X className="h-3 w-3" aria-hidden="true" />
                </button>
              </span>
            ))}
        </div>
      </div>

      {error && (
        <p id="add-distance-error" role="alert" className="mb-2 text-xs font-medium text-red-600">
          {error}
        </p>
      )}

      {/* Accessible responsive table */}
      <div
        tabIndex={0}
        role="region"
        aria-labelledby="holdover-table-heading"
        className="holdover-table-wrapper rounded-lg border border-slate-200"
      >
        <table className="holdover-table text-left text-xs sm:text-sm">
          <thead>
            <tr className="bg-slate-900 text-xs uppercase tracking-wide text-slate-100">
              <th scope="col" className="px-3 py-2.5 font-semibold">
                Distance
              </th>
              <th scope="col" className="px-3 py-2.5 font-semibold">
                POI Offset
              </th>
              <th scope="col" className="px-3 py-2.5 font-semibold">
                Sight Hold
              </th>
              {hasClicks && (
                <th scope="col" className="px-3 py-2.5 font-semibold">
                  Dial Clicks
                </th>
              )}
              <th scope="col" className="px-3 py-2.5 font-semibold">
                Velocity
              </th>
              <th scope="col" className="px-3 py-2.5 font-semibold">
                Energy
              </th>
            </tr>
          </thead>
          <tbody>
            {solution.holdovers.map((row) => {
              const hold = formatHoldInstruction(row.poiOffsetIn, config.units);
              const rowBg = row.isZeroDistance
                ? 'bg-emerald-50/80'
                : row.isTargetDistance
                  ? 'bg-amber-50/70'
                  : 'bg-white odd:bg-slate-50/40';

              return (
                <tr key={row.distanceYds} className={rowBg}>
                  <th
                    scope="row"
                    className={`px-3 py-2 font-mono font-semibold text-slate-900 ${
                      row.isZeroDistance
                        ? 'bg-emerald-50'
                        : row.isTargetDistance
                          ? 'bg-amber-50'
                          : 'bg-white'
                    }`}
                  >
                    <div className="flex items-center gap-1.5">
                      <span>{formatDistance(row.distanceYds, config.units)}</span>
                      {row.isZeroDistance && (
                        <span className="rounded bg-emerald-700 px-1.5 py-0.5 text-[10px] font-bold uppercase tracking-wide text-white">
                          Zero
                        </span>
                      )}
                      {row.isTargetDistance && !row.isZeroDistance && (
                        <span className="rounded bg-amber-600 px-1.5 py-0.5 text-[10px] font-bold uppercase tracking-wide text-white">
                          Target
                        </span>
                      )}
                    </div>
                  </th>
                  <td data-label="POI Offset" className="px-3 py-2 font-mono text-slate-800">
                    {formatSignedOffset(row.poiOffsetIn, config.units)}
                  </td>
                  <td data-label="Sight Hold" className="px-3 py-2">
                    <span
                      className={`inline-flex items-center rounded-md px-2 py-0.5 text-xs font-semibold ${
                        hold.direction === 'dead-on'
                          ? 'bg-emerald-100 text-emerald-900'
                          : hold.direction === 'hold-high'
                            ? 'bg-amber-100 text-amber-950'
                            : 'bg-cyan-100 text-cyan-950'
                      }`}
                    >
                      {hold.shortText}
                    </span>
                  </td>
                  {hasClicks && (
                    <td data-label="Dial Clicks" className="px-3 py-2 font-mono text-slate-700">
                      {row.clicksToZero === null
                        ? '—'
                        : Math.abs(row.clicksToZero) < 0.05
                          ? '0'
                          : `${Math.abs(row.clicksToZero).toFixed(1)} ${row.clicksToZero > 0 ? 'UP' : 'DN'}`}
                    </td>
                  )}
                  <td data-label="Velocity" className="px-3 py-2 font-mono text-slate-600">
                    {formatVelocity(row.velocityFps, config.units)}
                  </td>
                  <td data-label="Energy" className="px-3 py-2 font-mono text-slate-600">
                    {Math.round(row.energyFtLbs)} ft-lb
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
    </section>
  );
}
