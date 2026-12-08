export type Target = Element | Element[] | "viewport" | "page" | { x: number; y: number; width: number; height: number };
export type ImageFormat = "png" | "jpg" | "jpeg" | "webp";

export interface CaptureOptions {
  /** "exact" is the only engine in 1.0. */
  engine?: "exact";
  /** Keep original image bytes, shrink them, or leave images out. Default "original". */
  images?: "original" | "optimize" | "none";
  imageQuality?: number;
  imageMaxEdge?: number;
  /** Embed web fonts. Default "embed". */
  fonts?: "embed" | "none";
  /** "values" replaces typed form values with dots. Passwords are always hidden. */
  mask?: "values" | "none";
  /** CSS selector of elements replaced by blank boxes. Default "[data-private],[data-sensitive]". */
  redact?: string;
  /** CSS selector of elements left out of the capture. */
  exclude?: string;
  /** Leave out fixed and sticky elements. */
  hideFixed?: boolean;
  /** Include ::before and ::after. Default true. */
  pseudo?: boolean;
  /** "auto", "transparent" or any CSS colour. */
  background?: string;
  maxElements?: number;
  /** Milliseconds before the capture is cancelled. Default 120000. */
  timeout?: number;
  signal?: AbortSignal;
  /** Called for files the page cannot fetch itself. Return { dataURL }, a Blob, or null. */
  fetchResource?: (url: string, kind?: string) => Promise<{ dataURL: string } | Blob | null | undefined>;
  onProgress?: (p: { stage: string }) => void;
}

export interface CaptureResult {
  svg: string;
  width: number;
  height: number;
  warnings: Record<string, number>;
  stats: { engine: string; elements: number; ms: number; bytes: number; fonts: number; fontBytes: number; images: number; imageBytes: number };
}

export interface ComposeOptions {
  frame?: "none" | "browser" | "window";
  title?: string;
  padding?: number;
  radius?: number;
  shadow?: boolean;
  background?: "transparent" | "white" | "solid" | "linear" | "radial";
  colorA?: string;
  colorB?: string;
  angle?: number;
  canvas?: "auto" | "fixed";
  canvasWidth?: number;
  canvasHeight?: number;
}

export interface RasterOptions {
  format?: ImageFormat;
  /** Pixel multiplier. Default 2. */
  scale?: number;
  /** Exact output width in pixels. Overrides scale. */
  width?: number;
  height?: number;
  /** 0.05 to 1, for jpg and webp. Default 0.92. */
  quality?: number;
  /** Largest file size in bytes. Quality is lowered first, then pixels. */
  maxBytes?: number;
  /** DPI written into png and jpg metadata. */
  dpi?: number;
  background?: string;
  maxDimension?: number;
  maxPixels?: number;
  signal?: AbortSignal;
}

export interface RasterResult {
  blob: Blob;
  width: number;
  height: number;
  scale: number;
  quality: number | null;
  bytes: number;
  notes: string[];
}

export const version: string;
export function capture(target: Target, options?: CaptureOptions): Promise<CaptureResult>;
export function compose(result: { svg: string; width: number; height: number }, options?: ComposeOptions): { svg: string; width: number; height: number };
export function rasterize(svg: string, options?: RasterOptions): Promise<RasterResult>;
export function captureImage(target: Target, options?: CaptureOptions & { format?: ImageFormat | "svg"; compose?: ComposeOptions; raster?: RasterOptions }): Promise<(RasterResult | { blob: Blob; width: number; height: number; bytes: number }) & { capture: CaptureResult }>;
export function normalizeSvg(svgText: string): { svg: string; width: number; height: number };
export function minifySvg(svg: string): string;
export function zip(files: { name: string; blob?: Blob; bytes?: Uint8Array }[]): Promise<Blob>;
export function download(blob: Blob, filename: string): void;
export function filename(template: string, context: { site?: string; title?: string; width?: number; height?: number; scale?: number; ext?: string }): string;
declare const PhotoZoneSvgCapture: {
  version: string;
  capture: typeof capture; compose: typeof compose; rasterize: typeof rasterize; captureImage: typeof captureImage;
  normalizeSvg: typeof normalizeSvg; minifySvg: typeof minifySvg; zip: typeof zip; download: typeof download; filename: typeof filename;
};
export default PhotoZoneSvgCapture;
