import multer from 'multer';
import path from 'path';

const ALLOWED_EXTENSIONS = new Set(['.xlsx', '.csv']);
const MAX_FILE_SIZE_BYTES = 10 * 1024 * 1024; // 10 MB

export const leadFileUpload = multer({
  storage: multer.memoryStorage(),
  limits: {
    fileSize: MAX_FILE_SIZE_BYTES,
  },
  fileFilter: (_req, file, cb) => {
    const ext = path.extname(file.originalname).toLowerCase();
    if (!ALLOWED_EXTENSIONS.has(ext)) {
      cb(new Error('Only .xlsx and .csv files are allowed.'));
      return;
    }
    cb(null, true);
  },
});
