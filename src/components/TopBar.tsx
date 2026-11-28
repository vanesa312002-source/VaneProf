import React from 'react';
import { MonitorUp } from 'lucide-react';

export type WorkspaceView = 'studio' | 'library';

interface TopBarProps {
  activeView: WorkspaceView;
  onSelectView: (view: WorkspaceView) => void;
  clipCount: number;
  onOpenShortcuts: () => void;
  onPickScreenSource: () => void;
  hasScreenStream: boolean;
}

export const TopBar: React.FC<TopBarProps> = ({
  activeView,
  onSelectView,
  clipCount,
  onOpenShortcuts,
  onPickScreenSource,
  hasScreenStream,
}) => {
  return (
    <header className="flex items-center justify-between gap-8 px-6 h-14 border-b border-white/[0.08] bg-[#12151C] shrink-0">
      <button
        type="button"
        onClick={() => onSelectView('studio')}
        className="font-display text-base font-bold tracking-tight text-white whitespace-nowrap shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-500 rounded"
      >
        Captura Studio
      </button>

      <nav className="flex items-center gap-6 text-sm font-medium">
        <button
          type="button"
          onClick={() => onSelectView('studio')}
          className={`py-1 transition-colors whitespace-nowrap shrink-0 border-b-2 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-500 ${
            activeView === 'studio'
              ? 'text-white border-blue-500'
              : 'text-slate-400 border-transparent hover:text-slate-200'
          }`}
        >
          Estudio
        </button>
        <button
          type="button"
          onClick={() => onSelectView('library')}
          className={`py-1 transition-colors whitespace-nowrap shrink-0 border-b-2 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-500 ${
            activeView === 'library'
              ? 'text-white border-blue-500'
              : 'text-slate-400 border-transparent hover:text-slate-200'
          }`}
        >
          {clipCount > 0 ? `Grabaciones (${clipCount})` : 'Grabaciones'}
        </button>
        <button
          type="button"
          onClick={onOpenShortcuts}
          className="py-1 text-slate-400 hover:text-slate-200 border-b-2 border-transparent transition-colors whitespace-nowrap shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-500"
        >
          Atajos
        </button>
      </nav>

      <div className="flex items-center shrink-0">
        <button
          type="button"
          onClick={onPickScreenSource}
          className="inline-flex items-center gap-2 px-4 py-2 text-xs font-semibold text-white bg-blue-600 hover:bg-blue-500 rounded-lg transition-colors whitespace-nowrap shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-400"
        >
          <MonitorUp className="w-4 h-4 shrink-0" />
          <span>{hasScreenStream ? 'Cambiar fuente' : 'Compartir pantalla'}</span>
        </button>
      </div>
    </header>
  );
};
