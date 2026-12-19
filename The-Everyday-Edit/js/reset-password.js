
const resetForm = document.getElementById("reset-form");
const resetMessage = document.getElementById("reset-message");

let recoverySessionReady = false;

// Check whether the recovery link created a valid session
async function checkRecoverySession() {
    const { data, error } =
        await supabaseClient.auth.getSession();

    if (error || !data.session) {
        resetMessage.textContent =
            "Please open the latest password recovery email link.";
        return;
    }

    recoverySessionReady = true;
    resetMessage.textContent = "You can now set your new password.";
}

checkRecoverySession();

resetForm.addEventListener("submit", async function(event) {
    event.preventDefault();

    if (!recoverySessionReady) {
        resetMessage.textContent =
            "Your recovery session is missing. Please open the email link again.";
        return;
    }

    const password =
        document.getElementById("new-password").value;

    const confirmPassword =
        document.getElementById("confirm-password").value;

    if (password !== confirmPassword) {
        resetMessage.textContent = "Passwords do not match.";
        return;
    }

    resetMessage.textContent = "Updating password...";

    const { error } = await supabaseClient.auth.updateUser({
        password: password
    });

    if (error) {
        resetMessage.textContent = error.message;
        return;
    }

    resetMessage.textContent =
        "Password updated successfully! Redirecting to login...";

    await supabaseClient.auth.signOut();

    setTimeout(() => {
        window.location.href = "admin.html";
    }, 2000);
});