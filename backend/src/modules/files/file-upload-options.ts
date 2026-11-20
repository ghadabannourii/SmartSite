/**
 * Shared upload limit helper.
 *
 * The Multer hard cap and `FilesService.validateFile()` must agree: a request
 * larger than the configured limit is rejected before it is buffered in
 * memory, and a request within the cap is still validated by the service.
 */
export const DEFAULT_MAX_UPLOAD_MB = 10;

export interface FileUploadLimits {
  limits: { fileSize: number };
}

export function fileUploadLimits(maxUploadMb: number | undefined): FileUploadLimits {
  const value = Number(maxUploadMb ?? DEFAULT_MAX_UPLOAD_MB);
  const safeMb = Number.isFinite(value) && value > 0
    ? Math.floor(value)
    : DEFAULT_MAX_UPLOAD_MB;

  return { limits: { fileSize: safeMb * 1024 * 1024 } };
}
