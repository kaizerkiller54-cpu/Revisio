import multer from "multer";
import path from "path";
import fs from "fs";
import os from "os";
import { AppError } from "../utils/errors";

const uploadsDir = process.env.VERCEL
  ? path.join(os.tmpdir(), "uploads", "en")
  : path.join(process.cwd(), "uploads", "en");

try {
  if (!fs.existsSync(uploadsDir)) {
    fs.mkdirSync(uploadsDir, { recursive: true });
  }
} catch {
  // Ignore on read-only filesystem
}

const storage = multer.memoryStorage();

export const uploadPdf = multer({
  storage,
  limits: { fileSize: 15 * 1024 * 1024 },
  fileFilter: (_req, file, cb) => {
    if (file.mimetype !== "application/pdf") {
      cb(
        new AppError(
          400,
          "Only PDF files (application/pdf) are accepted in the Inge1 EN space.",
          undefined,
          "INVALID_FILE_TYPE"
        ) as unknown as Error
      );
      return;
    }
    cb(null, true);
  },
});

export const uploadsDirPath = uploadsDir;
