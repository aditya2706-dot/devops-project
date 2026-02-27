/**
 * main.js
 * Frontend logic for Cloud Assignment Portal
 */

document.addEventListener('DOMContentLoaded', () => {

    // --- Upload Page Logic ---
    const uploadForm = document.getElementById('uploadForm');

    if (uploadForm) {
        setupUploadLogic();
    }

    // --- Login Page Logic ---
    const loginForm = document.getElementById('loginForm');
    if (loginForm) {
        setupLoginLogic();
    }

    // --- Signup Page Logic ---
    const signupForm = document.getElementById('signupForm');
    if (signupForm) {
        setupSignupLogic();
    }

    // --- Submissions Page Logic ---
    const submissionsTableBody = document.getElementById('submissionsTableBody');
    if (submissionsTableBody) {
        setupSubmissionsLogic();
    }
});

function setupLoginLogic() {
    const loginForm = document.getElementById('loginForm');
    const loginError = document.getElementById('loginError');
    const loginBtn = document.getElementById('loginBtn');
    const btnText = loginBtn.querySelector('.btn-text');
    const loginSpinner = document.getElementById('loginSpinner');

    loginForm.addEventListener('submit', async (e) => {
        e.preventDefault();

        loginError.style.display = 'none';
        loginBtn.disabled = true;
        btnText.textContent = 'Authenticating...';
        loginSpinner.style.display = 'inline-block';

        const username = document.getElementById('username').value.trim();
        const password = document.getElementById('password').value;

        try {
            const response = await fetch('/api/login', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ username, password })
            });

            const data = await response.json();

            if (response.ok && data.success) {
                // Redirect to submissions on success
                window.location.href = '/submissions';
            } else {
                showLoginError(data.error || 'Login failed. Please check credentials.');
            }
        } catch (error) {
            showLoginError('Network collision or server error occurred.');
        }
    });

    function showLoginError(msg) {
        loginError.textContent = msg;
        loginError.style.display = 'block';
        loginBtn.disabled = false;
        btnText.textContent = 'Log In';
        loginSpinner.style.display = 'none';
    }
}

function setupSignupLogic() {
    const signupForm = document.getElementById('signupForm');
    const signupError = document.getElementById('signupError');
    const signupBtn = document.getElementById('signupBtn');
    const btnText = signupBtn.querySelector('.btn-text');
    const signupSpinner = document.getElementById('signupSpinner');

    signupForm.addEventListener('submit', async (e) => {
        e.preventDefault();

        signupError.style.display = 'none';
        signupBtn.disabled = true;
        btnText.textContent = 'Creating Account...';
        signupSpinner.style.display = 'inline-block';

        const username = document.getElementById('regUsername').value.trim();
        const password = document.getElementById('regPassword').value;

        try {
            const response = await fetch('/api/signup', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ username, password })
            });

            const data = await response.json();

            if (response.ok && data.success) {
                // Redirect directly to submissions on successful signup (it automatically logged them in)
                window.location.href = '/submissions';
            } else {
                showSignupError(data.error || 'Signup failed. Please try again.');
            }
        } catch (error) {
            showSignupError('Network collision or server error occurred.');
        }
    });

    function showSignupError(msg) {
        signupError.textContent = msg;
        signupError.style.display = 'block';
        signupBtn.disabled = false;
        btnText.textContent = 'Sign Up';
        signupSpinner.style.display = 'none';
    }
}

function setupUploadLogic() {
    const dropZone = document.getElementById('dropZone');
    const fileInput = document.getElementById('fileInput');
    const fileDetails = document.getElementById('fileDetails');
    const fileNameDisplay = document.getElementById('fileNameDisplay');
    const removeFileBtn = document.getElementById('removeFileBtn');
    const errorMessage = document.getElementById('errorMessage');

    const submitBtn = document.getElementById('submitBtn');
    const btnText = submitBtn.querySelector('.btn-text');
    const btnSpinner = document.getElementById('btnSpinner');

    const progressContainer = document.getElementById('progressContainer');
    const progressBar = document.getElementById('progressBar');

    const successModal = document.getElementById('successModal');
    const closeModalBtn = document.getElementById('closeModalBtn');

    let currentFile = null;

    // Allowed Extensions
    const allowedExtensions = ['pdf', 'doc', 'docx'];
    const maxFileSize = 10 * 1024 * 1024; // 10MB

    // Click dropzone to open file dialog
    dropZone.addEventListener('click', () => {
        fileInput.click();
    });

    // Handle Drag & Drop
    ['dragenter', 'dragover', 'dragleave', 'drop'].forEach(eventName => {
        dropZone.addEventListener(eventName, preventDefaults, false);
    });

    function preventDefaults(e) {
        e.preventDefault();
        e.stopPropagation();
    }

    ['dragenter', 'dragover'].forEach(eventName => {
        dropZone.addEventListener(eventName, () => {
            dropZone.classList.add('dragover');
        }, false);
    });

    ['dragleave', 'drop'].forEach(eventName => {
        dropZone.addEventListener(eventName, () => {
            dropZone.classList.remove('dragover');
        }, false);
    });

    dropZone.addEventListener('drop', (e) => {
        const dt = e.dataTransfer;
        const files = dt.files;
        handleFiles(files);
    });

    // Handle file input change
    fileInput.addEventListener('change', function () {
        handleFiles(this.files);
    });

    function handleFiles(files) {
        hideError();

        if (files.length === 0) return;

        if (files.length > 1) {
            showError("Please upload only one file at a time.");
            return;
        }

        const file = files[0];

        // Validate Extension
        const fileName = file.name;
        const fileExt = fileName.split('.').pop().toLowerCase();

        if (!allowedExtensions.includes(fileExt)) {
            showError("Invalid file type. Please upload a PDF, DOC, or DOCX file.");
            resetFile();
            return;
        }

        // Validate Size
        if (file.size > maxFileSize) {
            showError("File size exceeds 10MB limit.");
            resetFile();
            return;
        }

        currentFile = file;

        // Update UI
        fileNameDisplay.textContent = fileName;
        dropZone.style.display = 'none';
        fileDetails.style.display = 'flex';
    }

    // Remove file
    removeFileBtn.addEventListener('click', () => {
        resetFile();
    });

    function resetFile() {
        currentFile = null;
        fileInput.value = '';
        dropZone.style.display = 'block';
        fileDetails.style.display = 'none';

        // Reset progress
        progressContainer.style.display = 'none';
        progressBar.style.width = '0%';
    }

    function showError(msg) {
        errorMessage.textContent = msg;
        errorMessage.style.display = 'block';
    }

    function hideError() {
        errorMessage.style.display = 'none';
    }

    // Handle Form Submit
    const uploadForm = document.getElementById('uploadForm');
    uploadForm.addEventListener('submit', (e) => {
        e.preventDefault();
        hideError();

        const studentName = document.getElementById('studentName').value.trim();
        const category = document.getElementById('category').value;

        if (!studentName) {
            showError("Please enter your name.");
            return;
        }

        if (!category) {
            showError("Please select a course category.");
            return;
        }

        if (!currentFile) {
            showError("Please select a file to upload.");
            return;
        }

        // Prepare FormData
        const formData = new FormData();
        formData.append('studentName', studentName);
        formData.append('category', category);
        formData.append('assignment', currentFile);

        // UI State: Uploading
        submitBtn.disabled = true;
        btnText.textContent = 'Uploading...';
        btnSpinner.style.display = 'inline-block';
        progressContainer.style.display = 'block';
        progressBar.style.width = '0%';

        // Use XMLHttpRequest for real progress tracking
        const xhr = new XMLHttpRequest();

        xhr.upload.addEventListener('progress', (event) => {
            if (event.lengthComputable) {
                const percentComplete = (event.loaded / event.total) * 100;
                progressBar.style.width = percentComplete + '%';
            }
        });

        xhr.addEventListener('load', () => {
            if (xhr.status >= 200 && xhr.status < 300) {
                // Success
                progressBar.style.width = '100%';
                setTimeout(() => {
                    showSuccessModal();
                    resetForm();
                }, 500); // slight delay to show 100%
            } else {
                // Error
                let errorMsg = 'An error occurred during upload.';
                try {
                    const response = JSON.parse(xhr.responseText);
                    if (response.error) errorMsg = response.error;
                } catch (e) { }
                handleUploadError(errorMsg);
            }
        });

        xhr.addEventListener('error', () => {
            handleUploadError('Network error occurred. Please try again.');
        });

        xhr.open('POST', '/upload', true);
        xhr.send(formData);
    });

    function handleUploadError(msg) {
        showError(msg);
        submitBtn.disabled = false;
        btnText.textContent = 'Submit Assignment';
        btnSpinner.style.display = 'none';
        progressContainer.style.display = 'none';
    }

    function resetForm() {
        uploadForm.reset();
        resetFile();
        submitBtn.disabled = false;
        btnText.textContent = 'Submit Assignment';
        btnSpinner.style.display = 'none';
    }

    function showSuccessModal() {
        successModal.style.display = 'flex';
    }

    closeModalBtn.addEventListener('click', () => {
        successModal.style.display = 'none';
    });
}


// --- Admin Page Logic ---
function setupSubmissionsLogic() {
    const tableBody = document.getElementById('submissionsTableBody');
    const emptyState = document.getElementById('emptyState');
    const errorState = document.getElementById('fetchErrorState');
    const searchInput = document.getElementById('searchInput');
    let allSubmissions = [];

    // Fetch data
    fetchSubmissions();

    async function fetchSubmissions() {
        try {
            const response = await fetch('/api/submissions');
            if (!response.ok) {
                throw new Error('Failed to fetch data');
            }

            allSubmissions = await response.json();
            renderTable(allSubmissions);

        } catch (error) {
            console.error('Error fetching submissions:', error);
            tableBody.style.display = 'none';
            errorState.style.display = 'block';
        }
    }

    function renderTable(data) {
        tableBody.innerHTML = '';
        errorState.style.display = 'none';

        if (data.length === 0) {
            tableBody.style.display = 'none';
            emptyState.style.display = 'block';
            return;
        }

        tableBody.style.display = 'table-row-group';
        emptyState.style.display = 'none';

        data.forEach(sub => {
            const row = document.createElement('tr');

            // Format Date
            const dateObj = new Date(sub.submissionDate);
            const dateStr = dateObj.toLocaleDateString() + ' ' + dateObj.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });

            const categoryName = sub.category || 'General';

            row.innerHTML = `
                <td class="font-medium">${escapeHTML(sub.studentName)}</td>
                <td><span class="badge" style="background: rgba(79, 70, 229, 0.1); color: var(--primary); padding: 0.25rem 0.5rem; border-radius: var(--radius-sm); font-size: 0.85rem;">${escapeHTML(categoryName)}</span></td>
                <td>${escapeHTML(sub.fileName)}</td>
                <td>
                    <a href="/api/download/${sub._id}" target="_blank" class="file-link">
                        <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
                            <path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4"></path>
                            <polyline points="7 10 12 15 17 10"></polyline>
                            <line x1="12" y1="15" x2="12" y2="3"></line>
                        </svg>
                        Download
                    </a>
                </td>
                <td><span class="date-badge">${dateStr}</span></td>
            `;
            tableBody.appendChild(row);
        });
    }

    // Basic search functionality
    if (searchInput) {
        searchInput.addEventListener('input', (e) => {
            const term = e.target.value.toLowerCase();
            const filtered = allSubmissions.filter(sub =>
                sub.studentName.toLowerCase().includes(term) ||
                sub.fileName.toLowerCase().includes(term)
            );
            renderTable(filtered);
        });
    }

    // Utility: sanitize text to prevent simple XSS
    function escapeHTML(str) {
        const div = document.createElement('div');
        div.textContent = str;
        return div.innerHTML;
    }

    // Handle Logout
    const logoutBtn = document.getElementById('logoutBtn');
    if (logoutBtn) {
        logoutBtn.addEventListener('click', async () => {
            try {
                await fetch('/api/logout', { method: 'POST' });
                window.location.href = '/login';
            } catch (error) {
                console.error("Logout failed:", error);
            }
        });
    }
}
