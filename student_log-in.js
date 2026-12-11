const STORAGE_KEY = 'eduspace.studentAccounts';
const ITERATIONS = 120000;
const SESSION_KEY = 'eduspace.currentStudent';
const HOME_PAGE = '../STUDENT_PAGE/student_page.html';
const LOGIN_HISTORY_KEY = 'eduspace.loginHistory';
const ADMIN_PAGE = '../ADMIN_FIXED/admin_fixed.html';
const SUPERADMIN_PAGE = '../TEST/TEST.html';
const TEACHER_PAGE = '../TEACHER_LOG-IN/teacher_log-in.html';
const FIXED_ACCOUNT = {
    studentId: '01',
    studentName: 'SuperAdmin',
    studentSection: '',
    role: 'SuperAdmin',
    salt: '1c8d6ee580d812024d4b0c647dabae95',
    passwordHash: '965b0d8d5fd7fb19c3d98ab1112d09c0dc679abb90e2b59cbd6fd83b446c0583'
};

const loginForm = document.getElementById('login-panel');
const signedInPanel = document.getElementById('signed-in-panel');
const feedback = document.getElementById('feedback');
const studentSummary = document.getElementById('student-summary');

function showFeedback(message, isSuccess) {
    feedback.textContent = message;
    feedback.classList.toggle('success', isSuccess);
    feedback.hidden = false;
}

function clearFeedback() {
    feedback.textContent = '';
    feedback.classList.remove('success');
    feedback.hidden = true;
}

function readAccounts() {
    const savedAccounts = window.localStorage.getItem(STORAGE_KEY);
    if (savedAccounts === null) {
        return [];
    }

    let accounts;
    try {
        accounts = JSON.parse(savedAccounts);
    } catch (error) {
        if (error instanceof SyntaxError) {
            throw new Error('Saved account data is invalid. Clear this site’s browser data and try again.');
        }
        throw error;
    }

    if (!Array.isArray(accounts)) {
        throw new Error('Saved account data is invalid. Clear this site’s browser data and try again.');
    }
    return accounts;
}

function recordLogin(account) {
    const savedHistory = window.localStorage.getItem(LOGIN_HISTORY_KEY);
    let history = [];
    if (savedHistory !== null) {
        try {
            history = JSON.parse(savedHistory);
        } catch (error) {
            if (error instanceof SyntaxError) {
                throw new Error('Saved login history is invalid. Clear this site’s browser data and try again.');
            }
            throw error;
        }
        if (!Array.isArray(history)) {
            throw new Error('Saved login history is invalid. Clear this site’s browser data and try again.');
        }
    }

    history.unshift({
        studentId: account.studentId,
        studentName: account.studentName,
        role: account.role,
        loggedInAt: new Date().toISOString()
    });
    window.localStorage.setItem(LOGIN_HISTORY_KEY, JSON.stringify(history));
}

function toHex(bytes) {
    return Array.from(bytes, (byte) => byte.toString(16).padStart(2, '0')).join('');
}

function fromHex(value) {
    if (typeof value !== 'string' || !/^(?:[0-9a-f]{2})+$/i.test(value)) {
        throw new Error('Saved account data is invalid. Clear this site’s browser data and try again.');
    }
    return Uint8Array.from(value.match(/.{2}/g), (byte) => parseInt(byte, 16));
}

async function hashPassword(password, salt) {
    if (!window.crypto || !window.crypto.subtle) {
        throw new Error('Secure password hashing is unavailable. Open this page through HTTPS or localhost.');
    }

    const key = await window.crypto.subtle.importKey(
        'raw',
        new TextEncoder().encode(password),
        'PBKDF2',
        false,
        ['deriveBits']
    );
    const bits = await window.crypto.subtle.deriveBits(
        {
            name: 'PBKDF2',
            salt,
            iterations: ITERATIONS,
            hash: 'SHA-256'
        },
        key,
        256
    );
    return toHex(new Uint8Array(bits));
}

function normalizeStudentId(studentId) {
    return studentId.trim().toLocaleLowerCase();
}

function showSignedIn(student) {
    loginForm.hidden = true;
    clearFeedback();
    const details = student.studentSection
        ? `${student.studentSection} · ID ${student.studentId}`
        : `ID ${student.studentId}`;
    studentSummary.textContent = `${student.studentName} · ${details}`;
    signedInPanel.hidden = false;
}

function showAuth() {
    signedInPanel.hidden = true;
    loginForm.reset();
    clearFeedback();
    loginForm.hidden = false;
    document.getElementById('login-student-id').focus();
}

document.getElementById('login-student-id').addEventListener('input', (event) => {
    event.target.value = event.target.value.replace(/\D/g, '');
});

loginForm.addEventListener('submit', async (event) => {
    event.preventDefault();
    clearFeedback();

    const formData = new FormData(loginForm);
    const studentId = formData.get('studentId').trim();

    try {
        const normalizedId = normalizeStudentId(studentId);
        let account;
        if (normalizedId === normalizeStudentId(FIXED_ACCOUNT.studentId)) {
            account = FIXED_ACCOUNT;
        } else {
            const accounts = readAccounts();
            account = accounts.find(
                (savedAccount) => normalizeStudentId(savedAccount.studentId) === normalizedId
            );
        }

        if (!account) {
            showFeedback('No account was found for that ID. Check your ID or contact an administrator.', false);
            return;
        }

        const enteredHash = await hashPassword(formData.get('password'), fromHex(account.salt));
        if (enteredHash !== account.passwordHash) {
            showFeedback('The password is incorrect. Please try again.', false);
            return;
        }

        const role = account === FIXED_ACCOUNT
            ? 'SuperAdmin'
            : ['Admin', 'Teacher'].includes(account.role) ? account.role : 'Student';
        if (role !== 'SuperAdmin') {
            recordLogin({ ...account, role });
        }

        window.sessionStorage.setItem(SESSION_KEY, JSON.stringify({
            studentId: account.studentId,
            studentName: account.studentName,
            studentSection: account.studentSection || '',
            role
        }));
        window.location.href = role === 'SuperAdmin'
            ? SUPERADMIN_PAGE
            : role === 'Admin' ? ADMIN_PAGE
                : role === 'Teacher' ? TEACHER_PAGE : HOME_PAGE;
    } catch (error) {
        showFeedback(`Could not log in: ${error.message}`, false);
    }
});

document.getElementById('logout-button').addEventListener('click', showAuth);