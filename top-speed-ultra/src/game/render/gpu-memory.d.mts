export function gpuMemInit(): void;
export interface GpuEstimate {
  resetPeak(): void;
  snap(): { total: number; peak: number; lost: number };
}
