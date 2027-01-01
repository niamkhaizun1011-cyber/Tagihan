import React from 'react';
import { ZoomIn, ZoomOut } from 'lucide-react';

interface TableZoomControlsProps {
  zoom: number;
  min?: number;
  max?: number;
  step?: number;
  label?: string;
  onChange: React.Dispatch<React.SetStateAction<number>>;
}

export const TableZoomControls: React.FC<TableZoomControlsProps> = ({
  zoom,
  min = 50,
  max = 150,
  step = 10,
  label = 'Ukuran tampilan',
  onChange,
}) => {
  const canZoomOut = zoom > min;
  const canZoomIn = zoom < max;

  const handleZoomOut = () => {
    onChange((prev) => Math.max(min, prev - step));
  };

  const handleZoomIn = () => {
    onChange((prev) => Math.min(max, prev + step));
  };

  const handleReset = () => {
    onChange(100);
  };

  return (
    <div
      className="no-print flex items-center justify-between gap-3 px-3 py-2 bg-[#f8faf8] border border-[var(--border)] border-b-0 text-[12px]"
      data-testid="table-zoom-bar"
    >
      <span className="text-[#526058] font-medium truncate">{label}</span>

      <div className="inline-flex items-center bg-white border border-[var(--border)] rounded-md overflow-hidden shrink-0">
        <button
          type="button"
          onClick={handleZoomOut}
          disabled={!canZoomOut}
          data-testid="zoom-out-btn"
          aria-label="Zoom out (perkecil tabel)"
          title="Perkecil tampilan"
          className="inline-flex items-center justify-center w-8 h-7 text-[#2c3831] hover:bg-[#eef6e7] disabled:opacity-35 disabled:cursor-not-allowed transition-colors cursor-pointer"
        >
          <ZoomOut className="w-3.5 h-3.5" />
        </button>

        <button
          type="button"
          onClick={handleReset}
          data-testid="zoom-value"
          aria-label={`Ukuran zoom saat ini ${zoom}%. Klik untuk kembali ke 100%`}
          title="Klik untuk reset ke 100%"
          className="min-w-[52px] h-7 px-2 border-x border-[var(--border)] font-mono tabular-nums text-[12px] font-medium text-[#17201b] hover:bg-[#f2f5f2] transition-colors cursor-pointer"
        >
          {zoom}%
        </button>

        <button
          type="button"
          onClick={handleZoomIn}
          disabled={!canZoomIn}
          data-testid="zoom-in-btn"
          aria-label="Zoom in (perbesar tabel)"
          title="Perbesar tampilan"
          className="inline-flex items-center justify-center w-8 h-7 text-[#2c3831] hover:bg-[#eef6e7] disabled:opacity-35 disabled:cursor-not-allowed transition-colors cursor-pointer"
        >
          <ZoomIn className="w-3.5 h-3.5" />
        </button>
      </div>
    </div>
  );
};
