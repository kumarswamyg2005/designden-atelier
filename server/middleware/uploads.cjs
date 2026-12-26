"use strict";
const fs = require("fs");
const fsPromises = require("fs").promises;
const path = require("path");
// Responsible for: Designer Dashboard, Design Upload, Send to Customer/Manager
const multer = require("multer"); // Handle design file uploads

const ROOT = path.join(__dirname, "../..");

// MANOJ - Designer Dashboard File Upload Middleware
// Role: Designer Dashboard, Design Upload, Send to Customer/Manager

// Create upload directories using fs/promises for design files
// Essential for Designer Dashboard file management
const uploadDirs = [
  "public/uploads/designs", // Designer created designs
  "public/uploads/portfolios", // Designer portfolio images
  "public/uploads/products", // Product images
];

// Use fsPromises for async directory creation (Manoj - fs/promises)
uploadDirs.forEach((dir) => {
  const fullPath = path.join(ROOT, dir);
  if (!fs.existsSync(fullPath)) {
    fs.mkdirSync(fullPath, { recursive: true });
  }
});

// Multer Storage Configuration for Designer uploads
const storage = multer.diskStorage({
  destination: function (req, file, cb) {
    // Route designs to appropriate folders
    let folder = "public/uploads/designs"; // Default for designer uploads
    if (req.baseUrl.includes("portfolio") || req.path.includes("portfolio")) {
      folder = "public/uploads/portfolios"; // Designer portfolio
    } else if (req.baseUrl.includes("product") || req.path.includes("product")) {
      folder = "public/uploads/products";
    }
    cb(null, path.join(ROOT, folder));
  },
  filename: function (req, file, cb) {
    // Generate unique filename for designer uploads: timestamp-originalname
    const uniqueSuffix = Date.now() + "-" + Math.round(Math.random() * 1e9);
    const ext = path.extname(file.originalname);
    cb(null, uniqueSuffix + ext);
  },
});

// File Filter: Only allow design file types (images and PDFs)
// Validates files uploaded by designers
const fileFilter = (req, file, cb) => {
  const allowedTypes = [
    "image/jpeg",
    "image/jpg",
    "image/png",
    "image/gif",
    "application/pdf", // Design specifications
  ];
  if (allowedTypes.includes(file.mimetype)) {
    cb(null, true);
  } else {
    cb(new Error("Invalid file type. Only JPG, PNG, GIF and PDF allowed."), false);
  }
};

// Multer Upload Instance for Designer Dashboard
const upload = multer({
  storage: storage,
  fileFilter: fileFilter,
  limits: {
    fileSize: 5 * 1024 * 1024, // 5MB max for design files
    files: 5, // Max 5 design files at once
  },
});

console.log("✅ Multer file upload middleware configured (Manoj - Designer Uploads)");

// Helper function to delete uploaded files (Manoj)
const deleteFile = async (filePath) => {
  try {
    await fsPromises.unlink(filePath);
    console.log(`File deleted: ${filePath}`);
    return true;
  } catch (error) {
    console.error(`Error deleting file: ${filePath}`, error);
    return false;
  }
};

module.exports = { upload, deleteFile };
