import multer from "multer";
import { ALLOWED_IMAGE_TYPES } from "../../application/file-storage";
import { ValidationError } from "../../domain/errors";

const MAX_IMAGE_SIZE_BYTES = 5 * 1024 * 1024;

/** Keeps uploaded images in memory so they can be sent to file storage. */
export const imageUpload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: MAX_IMAGE_SIZE_BYTES },
  fileFilter: (_req, file, callback) => {
    if ((ALLOWED_IMAGE_TYPES as readonly string[]).includes(file.mimetype)) {
      callback(null, true);
    } else {
      callback(new ValidationError(`Unsupported image type: ${file.mimetype}`));
    }
  },
});
