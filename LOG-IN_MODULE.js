// This function runs when a card is clicked.
// "role" will be "Student" or "Admin".
const rolePages = {
    Student: '../STUDENT_LOG-IN/student_log-in.html',
    Admin: '../ADMIN_FIXED/admin_fixed.html'
};

function selectRole(role) {
    if (!Object.prototype.hasOwnProperty.call(rolePages, role)) {
        return;
    }

    window.location.href = rolePages[role];
}