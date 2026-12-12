// ==========================================================
// Grommet app logic
// Plain JavaScript, no framework. Features get added here
// one at a time.
//
// Reminder: never put secret keys in this file. Everyone can
// see it. Only the Supabase "anon" (public) key belongs here.
// Never the "service_role" key.
// ==========================================================

// ---------- Supabase connection ----------
// Paste your values from Supabase: Project Settings → API.
const SUPABASE_URL = "https://zwbnzadmjqpigpmuyxyk.supabase.co";
const SUPABASE_ANON_KEY = "sb_publishable_W5KDLAAt0OSFb1avuxIx8g_sfnASLRG";

if (SUPABASE_URL.startsWith("PASTE")) {
  document.getElementById("loading").textContent =
    "Setup needed: add your Supabase URL and anon key at the top of app.js.";
  throw new Error("Supabase URL and anon key are missing in app.js");
}

const db = window.supabase.createClient(SUPABASE_URL, SUPABASE_ANON_KEY);

// ---------- Page elements ----------
const loading = document.getElementById("loading");
const authScreen = document.getElementById("auth-screen");
const homeScreen = document.getElementById("home-screen");
const authForm = document.getElementById("auth-form");
const emailInput = document.getElementById("email");
const passwordInput = document.getElementById("password");
const signInBtn = document.getElementById("sign-in-btn");
const signUpBtn = document.getElementById("sign-up-btn");
const signOutBtn = document.getElementById("sign-out-btn");
const authMessage = document.getElementById("auth-message");
const userEmail = document.getElementById("user-email");

// Show the current year in the footer.
document.getElementById("year").textContent = new Date().getFullYear();

// ---------- Helpers ----------

// Show a message under the form. isError = true makes it red.
function showMessage(text, isError = false) {
  authMessage.textContent = text;
  authMessage.classList.toggle("error", isError);
}

// Disable both buttons while we wait for Supabase, so people can't double-click.
function setBusy(isBusy) {
  signInBtn.disabled = isBusy;
  signUpBtn.disabled = isBusy;
}

// Switch between the sign-in screen and the home screen.
// "session" is Supabase's record of who is signed in (or null).
function showScreen(session) {
  loading.hidden = true;

  if (session) {
    userEmail.textContent = session.user.email;
    authScreen.hidden = true;
    homeScreen.hidden = false;
  } else {
    homeScreen.hidden = true;
    authScreen.hidden = false;
  }
}

// Move keyboard and screen reader focus to the new screen's heading.
function focusHeading(session) {
  const heading = document.getElementById(session ? "home-heading" : "auth-heading");
  heading.focus();
}

// Check the email and password fields. Returns true if both look OK.
function formIsValid() {
  if (!authForm.checkValidity()) {
    authForm.reportValidity(); // shows the browser's built-in field messages
    return false;
  }
  return true;
}

// ---------- Sign in ----------
authForm.addEventListener("submit", async (event) => {
  event.preventDefault(); // stop the page from reloading
  if (!formIsValid()) return;

  setBusy(true);
  showMessage("Signing in…");

  const { error } = await db.auth.signInWithPassword({
    email: emailInput.value.trim(),
    password: passwordInput.value,
  });

  setBusy(false);

  if (error) {
    showMessage(error.message, true);
  } else {
    showMessage("");
    authForm.reset();
  }
});

// ---------- Create account ----------
signUpBtn.addEventListener("click", async () => {
  if (!formIsValid()) return;

  setBusy(true);
  showMessage("Creating your account…");

  const { data, error } = await db.auth.signUp({
    email: emailInput.value.trim(),
    password: passwordInput.value,
    options: {
      // Where the confirmation email link sends people back to.
      emailRedirectTo: window.location.origin + window.location.pathname,
    },
  });

  setBusy(false);

  if (error) {
    showMessage(error.message, true);
  } else if (!data.session) {
    // Supabase wants the person to confirm their email first.
    showMessage("Check your email for a link to confirm your account, then sign in here.");
    authForm.reset();
  } else {
    showMessage("");
    authForm.reset();
  }
});

// ---------- Sign out ----------
signOutBtn.addEventListener("click", async () => {
  const { error } = await db.auth.signOut();
  if (error) alert("Couldn't sign out: " + error.message);
});

// ---------- Start up ----------
// Remembers whether someone was signed in, so we can tell when it changes.
let wasSignedIn = null;

// Runs once on page load, and again whenever the sign-in state changes.
db.auth.onAuthStateChange((event, session) => {
  const isSignedIn = Boolean(session);
  showScreen(session);

  // Move focus only when someone actually signed in or out,
  // not on first page load or when they come back to the tab.
  if (wasSignedIn !== null && wasSignedIn !== isSignedIn) {
    focusHeading(session);
  }
  wasSignedIn = isSignedIn;
});
