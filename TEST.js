const STORAGE_KEY = 'eduspace.studentAccounts';
const LOGIN_HISTORY_KEY = 'eduspace.loginHistory';
const SESSION_KEY = 'eduspace.currentStudent';
const LOGIN_PAGE = 'student_log-in.html';
const SUPERADMIN_ID = '01';
const ITERATIONS = 120000;

const dashboard = document.getElementById('dashboard');
const accountForm = document.getElementById('account-form');
const accountIdInput = document.getElementById('account-id');
const accountNameInput = document.getElementById('account-name');
const accountSectionInput = document.getElementById('account-section');
const accountPasswordInput = document.getElementById('account-password');
const accountRoleInput = document.getElementById('account-role');
const feedback = document.getElementById('feedback');
const accountsBody = document.getElementById('accounts-body');
const historyBody = document.getElementById('history-body');
const emptyAccounts = document.getElementById('empty-accounts');
const emptyHistory = document.getElementById('empty-history');
const formTitle = document.getElementById('form-title');
const saveAccountButton = document.getElementById('save-account');
const cancelEditButton = document.getElementById('cancel-edit');

let editingStudentId = null;
let editingOriginalSection = '';

function readSession() {
    const savedSession = window.sessionStorage.getItem(SESSION_KEY);
    if (savedSession === null) {
        return null;
    }

    try {
        return JSON.parse(savedSession);
    } catch (error) {
        if (error instanceof SyntaxError) {
            window.sessionStorage.removeItem(SESSION_KEY);
            return null;
        }
        throw error;
    }
}

const currentUser = readSession();
if (!currentUser || currentUser.studentId !== SUPERADMIN_ID || currentUser.role !== 'SuperAdmin') {
    window.location.replace(LOGIN_PAGE);
} else {
    dashboard.hidden = false;
}

function normalizeStudentId(studentId) {
    return String(studentId).trim().toLocaleLowerCase();
}

function readArray(key, description) {
    const saved = window.localStorage.getItem(key);
    if (saved === null) {
        return [];
    }

    let values;
    try {
        values = JSON.parse(saved);
    } catch (error) {
        if (error instanceof SyntaxError) {
            throw new Error(`Saved ${description} data is invalid. Clear this site’s browser data and try again.`);
        }
        throw error;
    }

    if (!Array.isArray(values)) {
        throw new Error(`Saved ${description} data is invalid. Clear this site’s browser data and try again.`);
    }
    return values;
}

function showFeedback(message, isError) {
    feedback.textContent = message;
    feedback.classList.toggle('error', isError);
    feedback.hidden = false;
}

function clearFeedback() {
    feedback.textContent = '';
    feedback.classList.remove('error');
    feedback.hidden = true;
}

function appendCell(row, value) {
    const cell = document.createElement('td');
    cell.textContent = value;
    row.appendChild(cell);
    return cell;
}

function makeRoleSelect(account) {
    const select = document.createElement('select');
    select.className = 'role-select';
    select.dataset.studentId = account.studentId;
    select.setAttribute('aria-label', `Role for ${account.studentName || account.studentId}`);

    ['Student', 'Admin', 'Teacher'].forEach((role) => {
        const option = document.createElement('option');
        option.value = role;
        option.textContent = role;
        select.appendChild(option);
    });
    select.value = ['Admin', 'Teacher'].includes(account.role) ? account.role : 'Student';
    return select;
}

function renderAccounts() {
    const accounts = readArray(STORAGE_KEY, 'account');
    accountsBody.replaceChildren();

    accounts
        .filter((account) => normalizeStudentId(account.studentId) !== normalizeStudentId(SUPERADMIN_ID))
        .forEach((account) => {
            const row = document.createElement('tr');
            appendCell(row, account.studentId || '');
            appendCell(row, account.studentName || '');
            appendCell(row, account.studentSection || '—');
            appendCell(row, '').appendChild(makeRoleSelect(account));

            const actionsCell = appendCell(row, '');
            const actions = document.createElement('div');
            actions.className = 'row-actions';
            [
                { label: 'Edit', action: 'edit', className: 'action-button' },
                { label: 'Delete', action: 'delete', className: 'action-button delete' }
            ].forEach((item) => {
                const button = document.createElement('button');
                button.type = 'button';
                button.className = item.className;
                button.dataset.action = item.action;
                button.dataset.studentId = account.studentId;
                button.textContent = item.label;
                actions.appendChild(button);
            });
            actionsCell.appendChild(actions);
            accountsBody.appendChild(row);
        });

    emptyAccounts.hidden = accountsBody.children.length > 0;
}

function renderHistory() {
    const history = readArray(LOGIN_HISTORY_KEY, 'login history');
    historyBody.replaceChildren();

    history
        .filter((entry) =>
            normalizeStudentId(entry.studentId) !== normalizeStudentId(SUPERADMIN_ID) &&
            entry.role !== 'SuperAdmin'
        )
        .forEach((entry) => {
            const row = document.createElement('tr');
            appendCell(row, entry.studentId || '');
            appendCell(row, entry.studentName || '');
            appendCell(row, entry.role || 'Student');
            const date = new Date(entry.loggedInAt);
            appendCell(row, Number.isNaN(date.getTime()) ? entry.loggedInAt || '' : date.toLocaleString());
            historyBody.appendChild(row);
        });

    emptyHistory.hidden = historyBody.children.length > 0;
}

function refreshDashboard() {
    try {
        renderAccounts();
        renderHistory();
    } catch (error) {
        showFeedback(`Could not load the dashboard: ${error.message}`, true);
    }
}

function resetForm() {
    editingStudentId = null;
    editingOriginalSection = '';
    accountForm.reset();
    accountIdInput.readOnly = false;
    accountPasswordInput.required = true;
    accountPasswordInput.placeholder = 'Required for new accounts';
    accountRoleInput.value = 'Student';
    formTitle.textContent = 'Create account';
    saveAccountButton.textContent = 'Create account';
    cancelEditButton.hidden = true;
}

function toHex(bytes) {
    return Array.from(bytes, (byte) => byte.toString(16).padStart(2, '0')).join('');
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
        { name: 'PBKDF2', salt, iterations: ITERATIONS, hash: 'SHA-256' },
        key,
        256
    );
    return toHex(new Uint8Array(bits));
}

function createSalt() {
    if (!window.crypto || !window.crypto.getRandomValues) {
        throw new Error('Secure password generation is unavailable in this browser.');
    }
    return window.crypto.getRandomValues(new Uint8Array(16));
}

function fromHex(value) {
    if (typeof value !== 'string' || !/^(?:[0-9a-f]{2})+$/i.test(value)) {
        throw new Error('Saved account data is invalid. Clear this site’s browser data and try again.');
    }
    return Uint8Array.from(value.match(/.{2}/g), (byte) => parseInt(byte, 16));
}

async function saveAccount(event) {
    event.preventDefault();
    clearFeedback();

    const studentId = accountIdInput.value.trim();
    const studentName = accountNameInput.value.trim();
    const selectedSection = accountSectionInput.value.trim();
    const knownSections = ['MAWD-12', 'TECHPRO-11', 'MERGE-12'];
    const studentSection = selectedSection || (
        editingStudentId && !knownSections.includes(editingOriginalSection) ? editingOriginalSection : ''
    );
    const password = accountPasswordInput.value;
    const role = accountRoleInput.value;

    if (!studentId || !studentName || !['Student', 'Admin', 'Teacher'].includes(role)) {
        showFeedback('Enter an ID and name, then choose a valid role.', true);
        return;
    }
    if (normalizeStudentId(studentId) === normalizeStudentId(SUPERADMIN_ID)) {
        showFeedback('The fixed SuperAdmin ID cannot be assigned to another account.', true);
        return;
    }
    if (!editingStudentId && !password) {
        showFeedback('Enter a password for the new account.', true);
        return;
    }

    try {
        const accounts = readArray(STORAGE_KEY, 'account');
        const duplicate = accounts.some((account) =>
            normalizeStudentId(account.studentId) === normalizeStudentId(studentId) &&
            normalizeStudentId(account.studentId) !== normalizeStudentId(editingStudentId || '')
        );
        if (duplicate) {
            showFeedback('An account with this ID already exists.', true);
            return;
        }

        if (editingStudentId) {
            const account = accounts.find(
                (savedAccount) => normalizeStudentId(savedAccount.studentId) === normalizeStudentId(editingStudentId)
            );
            if (!account) {
                throw new Error('The account being edited no longer exists.');
            }
            account.studentName = studentName;
            account.studentSection = studentSection;
            account.role = role;
            if (password) {
                const salt = createSalt();
                account.salt = toHex(salt);
                account.passwordHash = await hashPassword(password, salt);
            }
            window.localStorage.setItem(STORAGE_KEY, JSON.stringify(accounts));
            showFeedback('Account updated.', false);
        } else {
            const salt = createSalt();
            accounts.push({
                studentId,
                studentName,
                studentSection,
                role,
                salt: toHex(salt),
                passwordHash: await hashPassword(password, salt)
            });
            window.localStorage.setItem(STORAGE_KEY, JSON.stringify(accounts));
            showFeedback('Account created.', false);
        }

        resetForm();
        refreshDashboard();
    } catch (error) {
        showFeedback(`Could not save the account: ${error.message}`, true);
    }
}

function editAccount(studentId) {
    const accounts = readArray(STORAGE_KEY, 'account');
    const account = accounts.find(
        (savedAccount) => normalizeStudentId(savedAccount.studentId) === normalizeStudentId(studentId)
    );
    if (!account) {
        showFeedback('The account could not be found.', true);
        return;
    }

    editingStudentId = account.studentId;
    editingOriginalSection = account.studentSection || '';
    accountIdInput.value = account.studentId;
    accountIdInput.readOnly = true;
    accountNameInput.value = account.studentName || '';
    accountSectionInput.value = account.studentSection || '';
    accountPasswordInput.value = '';
    accountPasswordInput.required = false;
    accountPasswordInput.placeholder = 'Leave blank to keep the current password';
    accountRoleInput.value = ['Admin', 'Teacher'].includes(account.role) ? account.role : 'Student';
    formTitle.textContent = 'Edit account';
    saveAccountButton.textContent = 'Save changes';
    cancelEditButton.hidden = false;
    accountNameInput.focus();
    clearFeedback();
}

accountsBody.addEventListener('click', (event) => {
    const button = event.target.closest('button[data-action]');
    if (!button) {
        return;
    }

    const studentId = button.dataset.studentId;
    if (button.dataset.action === 'edit') {
        try {
            editAccount(studentId);
        } catch (error) {
            showFeedback(`Could not edit the account: ${error.message}`, true);
        }
        return;
    }

    if (button.dataset.action === 'delete' && window.confirm(`Delete account ${studentId}?`)) {
        try {
            const accounts = readArray(STORAGE_KEY, 'account');
            const remainingAccounts = accounts.filter(
                (account) => normalizeStudentId(account.studentId) !== normalizeStudentId(studentId)
            );
            window.localStorage.setItem(STORAGE_KEY, JSON.stringify(remainingAccounts));
            if (normalizeStudentId(editingStudentId || '') === normalizeStudentId(studentId)) {
                resetForm();
            }
            showFeedback('Account deleted. Its login history is retained.', false);
            refreshDashboard();
        } catch (error) {
            showFeedback(`Could not delete the account: ${error.message}`, true);
        }
    }
});

accountsBody.addEventListener('change', (event) => {
    const select = event.target.closest('select[data-student-id]');
    if (!select) {
        return;
    }

    try {
        if (!['Student', 'Admin', 'Teacher'].includes(select.value)) {
            throw new Error('Choose a valid role.');
        }
        const accounts = readArray(STORAGE_KEY, 'account');
        const account = accounts.find(
            (savedAccount) => normalizeStudentId(savedAccount.studentId) === normalizeStudentId(select.dataset.studentId)
        );
        if (!account) {
            throw new Error('The account could not be found.');
        }
        account.role = select.value;
        window.localStorage.setItem(STORAGE_KEY, JSON.stringify(accounts));
        showFeedback(`Role updated to ${select.value}. The change applies at the account’s next login.`, false);
    } catch (error) {
        showFeedback(`Could not update the role: ${error.message}`, true);
        refreshDashboard();
    }
});

accountForm.addEventListener('submit', saveAccount);
cancelEditButton.addEventListener('click', resetForm);
document.getElementById('logout-button').addEventListener('click', () => {
    window.sessionStorage.removeItem(SESSION_KEY);
    window.location.href = LOGIN_PAGE;
});

if (currentUser && currentUser.role === 'SuperAdmin' && currentUser.studentId === SUPERADMIN_ID) {
    refreshDashboard();
}
