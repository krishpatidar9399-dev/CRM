import { Info } from 'lucide-react';

export function DemoBanner() {
  return (
    <div className="mb-6 flex items-center gap-2.5 rounded-lg border border-amber-200 bg-amber-50 px-4 py-2.5 text-xs text-amber-800">
      <Info className="h-4 w-4 shrink-0 text-amber-600" />
      <span>
        <strong>UI Preview Mode (Demo Data):</strong> Database is not connected yet. Forms and
        lists below preview the layout and are not saved permanently.
      </span>
    </div>
  );
}
