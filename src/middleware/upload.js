const multer = require('multer');

const EXT = { 'image/jpeg': 'jpg', 'image/png': 'png', 'image/webp': 'webp' };

const single = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: 5 * 1024 * 1024, files: 1 },
  fileFilter: (req, file, cb) => cb(null, file.mimetype in EXT),
}).single('id_photo');

// Never throws. A bad upload sets req.uploadError so the route can show it beside the field.
const idUpload = (req, res, next) =>
  single(req, res, (err) => {
    req.uploadError = err;
    next();
  });

module.exports = { idUpload, EXT };
