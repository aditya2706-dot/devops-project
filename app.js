const express = require('express');
const multer = require('multer');
const path = require('path');
const fs = require('fs');
const mongoose = require('mongoose');
const cookieParser = require('cookie-parser');
const jwt = require('jsonwebtoken');
require('dotenv').config(); // Load environment variables

const app = express();
const PORT = process.env.PORT || 3000;

// Connect to MongoDB
const mongoURI = process.env.MONGO_URI || 'mongodb://localhost:27017/assignment_db';
mongoose.connect(mongoURI)
    .then(() => console.log('Successfully connected to MongoDB'))
    .catch(err => console.error('MongoDB connection error:', err));

// Import the Mongoose models
const Submission = require('./models/Submission');
const User = require('./models/User');

const { S3Client, GetObjectCommand } = require('@aws-sdk/client-s3');
const { getSignedUrl } = require('@aws-sdk/s3-request-presigner');
const multerS3 = require('multer-s3');
const bcrypt = require('bcryptjs');

// Configure AWS S3 Client
const s3 = new S3Client({
    region: process.env.AWS_REGION || 'us-east-1',
    credentials: {
        accessKeyId: process.env.AWS_ACCESS_KEY_ID || '',
        secretAccessKey: process.env.AWS_SECRET_ACCESS_KEY || ''
    }
});

// Set up storage for uploaded files using multer-s3 to stream directly to AWS S3
const storage = multerS3({
    s3: s3,
    bucket: process.env.AWS_BUCKET_NAME || 'assignment-portal-bucket',
    // acl: 'public-read', // Uncomment if bucket allows public ACLs
    metadata: function (req, file, cb) {
        cb(null, { fieldName: file.fieldname });
    },
    key: function (req, file, cb) {
        const uniqueSuffix = Date.now() + '-' + Math.round(Math.random() * 1E9);
        cb(null, uniqueSuffix + '-' + file.originalname);
    }
});

// File filter (PDF, DOC, DOCX)
const fileFilter = (req, file, cb) => {
    const allowedTypes = [
        'application/pdf',
        'application/msword',
        'application/vnd.openxmlformats-officedocument.wordprocessingml.document'
    ];
    if (allowedTypes.includes(file.mimetype)) {
        cb(null, true);
    } else {
        cb(new Error('Invalid file type. Only PDF, DOC, and DOCX are allowed.'), false);
    }
};

const upload = multer({
    storage: storage,
    fileFilter: fileFilter,
    limits: { fileSize: 10 * 1024 * 1024 } // 10MB limit
});

// Serve static files (CSS, JS)
app.use(express.static(path.join(__dirname, 'public')));
// Serve uploaded files statically so they can be linked to
app.use('/uploads', express.static(path.join(__dirname, 'uploads')));
// Parse JSON bodies (as sent by API clients)
app.use(express.json());
// Parse cookies for authentication
app.use(cookieParser());

// === Authentication Middleware ===
const JWT_SECRET = process.env.JWT_SECRET || 'fallback_secret';
const authenticateToken = (req, res, next) => {
    const token = req.cookies.adminToken;
    if (!token) {
        // If requesting API, send 401. If HTML, redirect to login
        if (req.path.startsWith('/api/')) return res.status(401).json({ error: 'Unauthorized' });
        return res.redirect('/login');
    }

    try {
        const verified = jwt.verify(token, JWT_SECRET);
        req.admin = verified;
        next();
    } catch (err) {
        if (req.path.startsWith('/api/')) return res.status(401).json({ error: 'Invalid token' });
        res.clearCookie('adminToken');
        return res.redirect('/login');
    }
};


// === HTML Routes ===
app.get('/', (req, res) => res.sendFile(path.join(__dirname, 'views', 'index.html')));

app.get('/login', (req, res) => res.sendFile(path.join(__dirname, 'views', 'login.html')));

app.get('/signup', (req, res) => res.sendFile(path.join(__dirname, 'views', 'signup.html')));

// Protected Route
app.get('/submissions', authenticateToken, (req, res) => {
    res.sendFile(path.join(__dirname, 'views', 'submissions.html'));
});

// === API Routes ===

// User Registration (Signup)
app.post('/api/signup', async (req, res) => {
    try {
        const { username, password } = req.body;

        if (!username || !password || password.length < 6) {
            return res.status(400).json({ error: 'Username required and password must be at least 6 characters.' });
        }

        // Check if user already exists
        const existingUser = await User.findOne({ username });
        if (existingUser) {
            return res.status(400).json({ error: 'Username already exists.' });
        }

        // Hash the password securely
        const salt = await bcrypt.genSalt(10);
        const hashedPassword = await bcrypt.hash(password, salt);

        // Save new user to MongoDB
        const newUser = new User({
            username,
            password: hashedPassword
        });
        await newUser.save();

        // Automatically log them in by issuing a JWT cookie
        const token = jwt.sign({ username: newUser.username, id: newUser._id }, JWT_SECRET, { expiresIn: '8h' });
        res.cookie('adminToken', token, {
            httpOnly: true,
            secure: process.env.NODE_ENV === 'production',
            maxAge: 8 * 60 * 60 * 1000
        });

        res.json({ success: true, message: 'Account created successfully!' });
    } catch (error) {
        console.error('Signup error:', error);
        res.status(500).json({ error: 'Internal server error during signup.' });
    }
});

// User Login Route
app.post('/api/login', async (req, res) => {
    try {
        const { username, password } = req.body;

        // Fetch User from Database instead of .env
        const user = await User.findOne({ username });
        if (!user) {
            return res.status(401).json({ error: 'Invalid credentials' });
        }

        // Compare hashed password
        const isMatch = await bcrypt.compare(password, user.password);
        if (!isMatch) {
            return res.status(401).json({ error: 'Invalid credentials' });
        }

        // Passwords match, generate token
        const token = jwt.sign({ username: user.username, id: user._id }, JWT_SECRET, { expiresIn: '8h' });

        // Set token in HttpOnly cookie
        res.cookie('adminToken', token, {
            httpOnly: true,
            secure: process.env.NODE_ENV === 'production',
            maxAge: 8 * 60 * 60 * 1000 // 8 hours
        });

        return res.json({ success: true });
    } catch (error) {
        console.error("Login error: ", error);
        return res.status(500).json({ error: 'Server error during login' });
    }
});

// Admin Logout Route
app.post('/api/logout', (req, res) => {
    res.clearCookie('adminToken');
    res.json({ success: true });
});

// Protected Data Fetch API
app.get('/api/submissions', authenticateToken, async (req, res) => {
    try {
        // Fetch all submissions from MongoDB, sorted by newest first
        const submissions = await Submission.find().sort({ submissionDate: -1 });
        res.json(submissions);
    } catch (error) {
        console.error('Error fetching data:', error);
        res.status(500).json({ error: 'Failed to fetch submissions' });
    }
});

// Handle file upload
app.post('/upload', upload.single('assignment'), async (req, res) => {
    try {
        if (!req.file) {
            return res.status(400).json({ error: 'No file uploaded or invalid file type.' });
        }

        const studentName = req.body.studentName || 'Anonymous';
        const category = req.body.category || 'General';

        // Use req.file.location provided by multer-s3 for the file URL
        const fileUrl = req.file.location ? req.file.location : `/uploads/${req.file.filename}`;

        // Save the raw S3 Key if available for easier presigning later, fallback to parsing URL
        const s3Key = req.file.key ? req.file.key : fileUrl.split('/').pop();

        // Create new Submission document
        const newSubmission = new Submission({
            studentName: studentName,
            category: category,
            fileName: req.file.originalname,
            fileUrl: s3Key  // Overwriting fileUrl to just hold the key for security, rendering engine will presign it
            // submissionDate is automatically set to Date.now()
        });

        // Save to Database
        await newSubmission.save();

        res.status(200).json({
            message: 'Assignment submitted successfully!',
            submission: newSubmission
        });

    } catch (error) {
        console.error('Upload Error:', error);
        res.status(500).json({ error: error.message || 'Error uploading file. Please try again.' });
    }
});

// Secure S3 Download Route
app.get('/api/download/:id', authenticateToken, async (req, res) => {
    try {
        const submission = await Submission.findById(req.params.id);
        if (!submission) {
            return res.status(404).send('Submission not found');
        }

        // If it's a local fallback file (not S3), just redirect to static path (used during earlier tests)
        if (submission.fileUrl.startsWith('/uploads/')) {
            return res.redirect(submission.fileUrl);
        }

        // Otherwise generate S3 Pre-signed URL (Valid for 5 minutes)
        const command = new GetObjectCommand({
            Bucket: process.env.AWS_BUCKET_NAME || 'assignment-portal-bucket',
            Key: submission.fileUrl
        });

        const signedUrl = await getSignedUrl(s3, command, { expiresIn: 300 });

        // Redirect the user to the temporary secure URL
        res.redirect(signedUrl);

    } catch (error) {
        console.error('Presign Error:', error);
        res.status(500).send('Error generating secure download link');
    }
});

// Start server
app.listen(PORT, () => {
    console.log(`Server is running on http://localhost:${PORT}`);
});
