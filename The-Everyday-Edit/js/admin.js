
const loginForm = document.getElementById("login-form");
const loginMessage = document.getElementById("login-message");

loginForm.addEventListener("submit", async function (event) {
    event.preventDefault();

    const email = document.getElementById("email").value;
    const password = document.getElementById("password").value;

    loginMessage.textContent = "Signing in...";

    // Check login details with Supabase
    const { data, error } = await supabaseClient.auth.signInWithPassword({
        email: email,
        password: password
    });

    if (error) {
        loginMessage.textContent = error.message;
        return;
    }

    // Check whether this account is an admin
    const { data: isAdmin, error: adminError } =
        await supabaseClient.rpc("is_admin");

    if (adminError || !isAdmin) {
        await supabaseClient.auth.signOut();
        loginMessage.textContent = "You are not authorised to access the dashboard.";
        return;
    }

    // Successful admin login
    window.location.href = "dashboard.html";
});

// Forgot Password functionality

const forgotPasswordLink =
    document.getElementById("forgot-password");

forgotPasswordLink.addEventListener("click", async function(event) {
    event.preventDefault();

    const email = document.getElementById("email").value.trim();

    if (!email) {
        loginMessage.textContent =
            "Please enter your email address first.";
        return;
    }

    loginMessage.textContent = "Sending recovery email...";

    const { error } = await supabaseClient.auth.resetPasswordForEmail(
        email,
        {
            redirectTo:
                "http://127.0.0.1:5500/reset-password.html"
        }
    );

    if (error) {
        loginMessage.textContent = error.message;
        return;
    }

    loginMessage.textContent =
        "Recovery email sent! Check your inbox.";
});
