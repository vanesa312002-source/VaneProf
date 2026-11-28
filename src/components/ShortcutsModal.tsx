import React from 'react';
import { X } from 'lucide-react';

interface ShortcutsModalProps {
  open: boolean;
  onClose: () => void;
}

const SHORTCUTS = [
  { key: 'R', action: 'Iniciar o detener la grabación' },
  { key: 'P', action: 'Pausar o reanudar la grabación en curso' },
  { key: 'M', action: 'Silenciar o activar el micrófono' },
  { key: 'C', action: 'Mostrar u ocultar la cámara en escena' },
];

export const ShortcutsModal: React.FC<ShortcutsModalProps> = ({ open, onClose }) => {
  if (!open) return null;

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/70 backdrop-blur-xs"
      onClick={onClose}
    >
      <div
        className="w-full max-w-md bg-[#12151C] border border-white/[0.1] rounded-xl p-6 space-y-5 shadow-2xl"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-between">
          <h2 className="font-display text-base font-semibold text-white">
            Atajos de teclado y consejos
          </h2>
          <button
            type="button"
            onClick={onClose}
            aria-label="Cerrar"
            className="p-1 text-slate-400 hover:text-white rounded-md transition-colors"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="divide-y divide-white/[0.06]">
          {SHORTCUTS.map((item) => (
            <div key={item.key} className="flex items-center justify-between py-2.5 text-xs">
              <span className="text-slate-300">{item.action}</span>
              <kbd className="px-2 py-1 font-mono text-[11px] font-semibold text-slate-200 bg-[#0B0D11] border border-white/[0.12] rounded">
                {item.key}
              </kbd>
            </div>
          ))}
        </div>

        <div className="pt-2 border-t border-white/[0.08] space-y-2 text-xs text-slate-400 leading-relaxed">
          <p>
            <strong className="text-slate-200">Audio del equipo:</strong> Al seleccionar una pantalla o pestaña en el navegador, marca la casilla «Compartir audio del sistema» para mezclar el sonido del equipo junto con tu micrófono.
          </p>
          <p>
            <strong className="text-slate-200">Cámara en vivo:</strong> Puedes arrastrar la cámara, cambiar su tamaño desde las esquinas, ajustar su opacidad o cambiar de máscara incluso mientras grabas.
          </p>
        </div>
      </div>
    </div>
  );
};
