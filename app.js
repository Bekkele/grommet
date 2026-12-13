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
const householdInfo = document.getElementById("household-info");
const inviteBtn = document.getElementById("invite-btn");
const inviteResult = document.getElementById("invite-result");
const joinForm = document.getElementById("join-form");
const inviteCodeInput = document.getElementById("invite-code");
const joinBtn = document.getElementById("join-btn");
const joinResult = document.getElementById("join-result");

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

// ---------- Household ----------

// Make sure the user has a household (creates one the first time),
// then show its name and how many people are in it.
async function loadHousehold() {
  householdInfo.textContent = "Loading household…";

  // "rpc" calls a function we wrote in the database (see sql/001_households.sql).
  const { error: ensureError } = await db.rpc("ensure_household");
  if (ensureError) {
    householdInfo.textContent = "Couldn't load your household: " + ensureError.message;
    return;
  }

  // Row-level security means these only return OUR household's rows.
  const { data: household, error: householdError } = await db
    .from("households")
    .select("name")
    .single();

  const { count, error: countError } = await db
    .from("household_members")
    .select("*", { count: "exact", head: true });

  if (householdError || countError) {
    householdInfo.textContent = "Couldn't load your household.";
    return;
  }

  const people = count === 1 ? "1 member" : count + " members";
  householdInfo.textContent = household.name + " · " + people;
}

// Create an invite code and show it.
inviteBtn.addEventListener("click", async () => {
  inviteBtn.disabled = true;
  inviteResult.classList.remove("error");
  inviteResult.textContent = "Creating code…";

  const { data: code, error } = await db.rpc("create_invite");

  inviteBtn.disabled = false;

  if (error) {
    inviteResult.classList.add("error");
    inviteResult.textContent = error.message;
    return;
  }

  inviteResult.innerHTML = "";
  inviteResult.append("Your code: ");
  const codeEl = document.createElement("strong");
  codeEl.className = "code";
  codeEl.textContent = code;
  inviteResult.append(codeEl);
});

// Join another household with a code.
joinForm.addEventListener("submit", async (event) => {
  event.preventDefault();
  if (!joinForm.checkValidity()) {
    joinForm.reportValidity();
    return;
  }

  joinBtn.disabled = true;
  joinResult.classList.remove("error");
  joinResult.textContent = "Joining…";

  const { error } = await db.rpc("join_household", {
    invite_code: inviteCodeInput.value.trim(),
  });

  joinBtn.disabled = false;

  if (error) {
    joinResult.classList.add("error");
    joinResult.textContent = error.message;
    return;
  }

  joinForm.reset();
  joinResult.textContent = "You've joined the household.";
  loadHousehold();
});

// Clear old household messages, e.g. after signing out.
function resetHouseholdUI() {
  inviteResult.textContent = "";
  joinResult.textContent = "";
  joinForm.reset();
}

// ---------- Start up ----------
// Remembers who was signed in, so we can tell when it changes.
let currentUserId = undefined;

// Runs once on page load, and again whenever the sign-in state changes.
db.auth.onAuthStateChange((event, session) => {
  const newUserId = session ? session.user.id : null;
  const userChanged = newUserId !== currentUserId;
  const isFirstLoad = currentUserId === undefined;
  currentUserId = newUserId;

  showScreen(session);
  if (!userChanged) return; // e.g. a background token refresh

  // Move focus only when someone actually signed in or out,
  // not on first page load.
  if (!isFirstLoad) focusHeading(session);

  resetHouseholdUI();

  // Supabase asks us not to call it directly inside this listener,
  // so we wait a moment first.
  if (session) setTimeout(loadHousehold, 0);
});
