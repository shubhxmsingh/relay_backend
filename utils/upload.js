const multer = require("multer");
const path = require("path");
const fs = require("fs");
const crypto = require("crypto");

const uploadsRoot = path.join(__dirname, "..", "uploads");

// Configure disk storage for uploads
// Caution: In production, prefer storing outside web root and serve via
// authorized endpoints, or use object storage (S3/GCS) with signed URLs.
const storage = multer.diskStorage({
  destination: function (req, file, cb) {
    try {
      if (!fs.existsSync(uploadsRoot)) {
        fs.mkdirSync(uploadsRoot, { recursive: true });
      }
    } catch (e) {
      return cb(e);
    }
    cb(null, uploadsRoot);
  },
  filename: function (req, file, cb) {
    const timestamp = Date.now();
    const random = crypto.randomBytes(6).toString("hex");
    const ext = path.extname(file.originalname) || "";
    const baseName =
      path
        .basename(file.originalname, ext)
        .replace(/[^a-z0-9_-]/gi, "-")
        .slice(0, 60) || "attachment";
    cb(null, `${timestamp}-${random}-${baseName}${ext}`);
  },
});

// Restrict file size and allowed types
// Increase size to accommodate typical documents and archives
const MAX_FILE_SIZE_BYTES = 15 * 1024 * 1024; // 15 MB
const allowedMime = new Set([
  // Document formats
  "application/pdf",
  "application/msword",
  "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
  "application/vnd.ms-powerpoint",
  "application/vnd.openxmlformats-officedocument.presentationml.presentation",
  "application/vnd.ms-excel",
  "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
  "text/csv",
  "text/plain",
  // Images for screenshots or references
  "image/png",
  "image/jpeg",
  "image/jpg",
  "image/gif",
  "image/webp",
  // Video formats
  "video/mp4",
  "video/mpeg",
  "video/webm",
  "video/quicktime",
  // Archives for bundled collateral
  "application/zip",
  "application/x-zip-compressed",
  "application/x-7z-compressed",
  "application/x-rar-compressed",
]);

function fileFilter(req, file, cb) {
  if (!allowedMime.has(file.mimetype)) {
    return cb(new Error("Invalid file type"));
  }
  cb(null, true);
}

const upload = multer({
  storage,
  limits: { fileSize: MAX_FILE_SIZE_BYTES },
  fileFilter,
});

const memoryStorage = multer.memoryStorage();

const uploadToMemory = multer({
  storage: memoryStorage,
  limits: { fileSize: MAX_FILE_SIZE_BYTES },
  fileFilter,
});

module.exports = upload;
module.exports.uploadToMemory = uploadToMemory;
