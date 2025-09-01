const multer = require('multer');
const path = require('path');
const fs = require('fs');

// Configure disk storage for uploads
// Caution: In production, prefer storing outside web root and serve via
// authorized endpoints, or use object storage (S3/GCS) with signed URLs.
const storage = multer.diskStorage({
    destination: function (req, file, cb) {
        const dest = 'uploads/';
        try {
            if (!fs.existsSync(dest)) {
                fs.mkdirSync(dest, { recursive: true });
            }
        } catch (e) {
            return cb(e);
        }
        cb(null, dest);
    },
    filename: function (req, file, cb) {
        // Prefix with timestamp to avoid collisions
        cb(null, Date.now() + '-' + file.originalname);
    }
});

// Restrict file size and allowed types
// Increase size to accommodate typical Excel uploads
const MAX_FILE_SIZE_BYTES = 10 * 1024 * 1024; // 10 MB
const allowedMime = new Set([
    // Images/PDFs (kept if we reuse this uploader elsewhere)
    'application/pdf',
    'image/png',
    'image/jpeg',
    'image/jpg',
    // Excel/CSV for bulk task uploads
    'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet', // .xlsx
    'application/vnd.ms-excel', // .xls
    'text/csv' // .csv
]);

function fileFilter(req, file, cb) {
    if (!allowedMime.has(file.mimetype)) {
        return cb(new Error('Invalid file type'));
    }
    cb(null, true);
}

const upload = multer({
    storage: storage,
    limits: { fileSize: MAX_FILE_SIZE_BYTES },
    fileFilter
});

module.exports = upload;
