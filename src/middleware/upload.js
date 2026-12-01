import multer from 'multer';

// 1. Use memory storage instead of disk storage
// Render's free tier wipes the disk, so we hold the file in RAM temporarily
const storage = multer.memoryStorage();

// 2. Add a file filter to ensure only images and PDFs are uploaded
const fileFilter = (req, file, cb) => {
  if (
    file.mimetype === 'image/jpeg' ||
    file.mimetype === 'image/png' ||
    file.mimetype === 'application/pdf'
  ) {
    cb(null, true);
  } else {
    cb(new Error('Invalid file type. Only JPEG, PNG, and PDF are allowed.'), false);
  }
};

// 3. Initialize and export multer
export const upload = multer({
  storage: storage,
  limits: {
    fileSize: 5 * 1024 * 1024, // Limit file size to 5MB
  },
  fileFilter: fileFilter,
});
