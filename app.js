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
const SUPABASE_URL = "https://zenbysgqefvgmrzfevpz.supabase.co";
const SUPABASE_ANON_KEY = "sb_publishable_vV6sUt2emDSn44rYhC4h2A__84NAYGL";

// Google Cloud → APIs & Services → Clients → "Grommet web" → Client ID.
// Not a secret: it only names the app to Google (like the key above).
const GOOGLE_CLIENT_ID = "211142063612-dei8f8h67to95ki9qi1skl4jd77679md.apps.googleusercontent.com";

// Cloudflare → Turnstile → "Grommet" → Site key. Checks that people using
// the email form aren't bots. Not a secret: it's made to be public. Its
// partner, the secret key, belongs only in Supabase, never here.
// While this is empty, the check is off.
const TURNSTILE_SITE_KEY = "0x4AAAAAAHG_ohQM-t78PMrM";

if (SUPABASE_URL.startsWith("PASTE")) {
  document.getElementById("loading").textContent =
    "Setup needed: add your Supabase URL and anon key at the top of app.js.";
  throw new Error("Supabase URL and anon key are missing in app.js");
}

// The address the page opened with. Links in our emails add details to it,
// and Supabase tidies them away, so keep a copy first.
const PAGE_OPENED_WITH = window.location.hash;

const db = window.supabase.createClient(SUPABASE_URL, SUPABASE_ANON_KEY);

// ---------- Page elements ----------
const loading = document.getElementById("loading");
const authScreen = document.getElementById("auth-screen");
const homeScreen = document.getElementById("home-screen");
const authForm = document.getElementById("auth-form");
const emailInput = document.getElementById("email");
const passwordInput = document.getElementById("password");
const signInBtn = document.getElementById("sign-in-btn");
const authSwitchBtn = document.getElementById("auth-switch-btn");
const googleBtn = document.getElementById("google-btn");
const forgotBtn = document.getElementById("forgot-btn");
const signOutBtn = document.getElementById("sign-out-btn");
const authMessage = document.getElementById("auth-message");
const userEmail = document.getElementById("user-email");
const tabbar = document.getElementById("tabbar");
const householdPill = document.getElementById("household-pill");
const householdInfo = document.getElementById("household-info");
const inviteBtn = document.getElementById("invite-btn");
const inviteResult = document.getElementById("invite-result");
const resetInvitesBtn = document.getElementById("reset-invites-btn");
const membersHeading = document.getElementById("members-heading");
const memberList = document.getElementById("member-list");
const memberResult = document.getElementById("member-result");
const leaveBtn = document.getElementById("leave-btn");
const joinForm = document.getElementById("join-form");
const inviteCodeInput = document.getElementById("invite-code");
const joinBtn = document.getElementById("join-btn");
const joinResult = document.getElementById("join-result");
const inviteRefused = document.getElementById("invite-refused");
const addAssetBtn = document.getElementById("add-asset-btn");
const assetsStatus = document.getElementById("assets-status");

// ---------- Toast ----------
// Every "Record added." / "Couldn't delete" message is written into
// assetsStatus. Whenever its text changes, the toast slides down from the
// top: green when something worked, red for an error. Good news slides
// away after 5 seconds (not while the pointer or keyboard focus is on it);
// errors stay until closed, so there's time to read them.
const toast = document.getElementById("toast");
const TOAST_SECONDS = 5;
let toastTimer = null;

function hideToast() {
  clearTimeout(toastTimer);
  toast.classList.remove("show");
}

function startToastTimer() {
  clearTimeout(toastTimer);
  // Errors wait to be closed; "working" waits for the next message.
  if (!toast.classList.contains("error") && !toast.classList.contains("working")) {
    toastTimer = setTimeout(hideToast, TOAST_SECONDS * 1000);
  }
}

function showToast() {
  if (!assetsStatus.textContent.trim()) return hideToast();
  toast.classList.toggle("error", assetsStatus.classList.contains("error"));
  toast.classList.toggle("working", assetsStatus.classList.contains("working"));
  toast.classList.add("show");
  startToastTimer();
}

// Watches for new text or a change to the "error" class.
new MutationObserver(showToast).observe(assetsStatus, {
  childList: true, characterData: true, subtree: true, attributes: true, attributeFilter: ["class"],
});
document.getElementById("toast-close").addEventListener("click", hideToast);
toast.addEventListener("mouseenter", () => clearTimeout(toastTimer));
toast.addEventListener("mouseleave", startToastTimer);
toast.addEventListener("focusin", () => clearTimeout(toastTimer));
toast.addEventListener("focusout", startToastTimer);
const assetsEmpty = document.getElementById("assets-empty");
const assetList = document.getElementById("asset-list");
const assetDialog = document.getElementById("asset-dialog");
const assetForm = document.getElementById("asset-form");
const assetFormError = document.getElementById("asset-form-error");
const saveAssetBtn = document.getElementById("save-asset-btn");
const cancelAssetBtn = document.getElementById("cancel-asset-btn");
const recordDialog = document.getElementById("record-dialog");
const recordDialogHeading = document.getElementById("record-dialog-heading");
const recordForm = document.getElementById("record-form");
const recordFormError = document.getElementById("record-form-error");
const recordMileageField = document.getElementById("record-mileage-field");
const recordMileageInput = document.getElementById("record-mileage");
const recordLocationField = document.getElementById("record-location-field");
const recordLocationInput = document.getElementById("record-location");
const saveRecordBtn = document.getElementById("save-record-btn");
const cancelRecordBtn = document.getElementById("cancel-record-btn");
const receiptConfirmHint = document.getElementById("receipt-confirm-hint");
const receiptCheck = document.getElementById("receipt-check");
const receiptCheckTitle = document.getElementById("receipt-check-title");
const receiptCheckList = document.getElementById("receipt-check-list");
const recordAssetField = document.getElementById("record-asset-field");
const recordAssetSelect = document.getElementById("record-asset");
const lineItemsField = document.getElementById("line-items-field");
const lineItemsList = document.getElementById("line-items-list");
const addLineItemBtn = document.getElementById("add-line-item-btn");
const recordDescriptionField = document.getElementById("record-description-field");
const recordCostField = document.getElementById("record-cost-field");
const splitSummary = document.getElementById("split-summary");
const splitSummaryHeading = document.getElementById("split-summary-heading");
const splitSummaryList = document.getElementById("split-summary-list");
const splitMileageNote = document.getElementById("split-mileage-note");

// Show the current year in the footer.
document.getElementById("year").textContent = new Date().getFullYear();

// ---------- Helpers ----------

// Show a message under the form. isError = true makes it red.
function showMessage(text, isError = false) {
  authMessage.textContent = text;
  authMessage.classList.toggle("error", isError);
  authMessage.classList.remove("check-email");
}

// After Create account or Email me a link: a red notice with Grommy that
// rattles, so people notice the next step is in their email.
function showCheckEmail(message) {
  const grommy = document.createElement("img");
  grommy.src = "grommy.svg";
  grommy.alt = "";
  grommy.width = 48;
  grommy.height = 48;
  const text = document.createElement("span");
  text.textContent = message;
  authMessage.replaceChildren(grommy, text);
  authMessage.classList.remove("error", "check-email");
  void authMessage.offsetWidth; // restarts the rattle if it's shown again
  authMessage.classList.add("check-email");
}

// ---------- Show / hide password ----------
const passwordToggle = document.getElementById("password-toggle");

function setPasswordVisible(isVisible) {
  passwordInput.type = isVisible ? "text" : "password";
  // A line through the eye while the password is showing. (SVG parts have
  // no .hidden property, so set the attribute.)
  document.getElementById("password-toggle-slash").toggleAttribute("hidden", !isVisible);
  passwordToggle.setAttribute("aria-label", isVisible ? "Hide password" : "Show password");
}

passwordToggle.addEventListener("click", () => {
  setPasswordVisible(passwordInput.type === "password");
  passwordInput.focus();
});

// Hide it again when the form is cleared, so it isn't left showing.
authForm.addEventListener("reset", () => setPasswordVisible(false));

// ---------- Sign in, create an account or reset a password ----------
// One form does all four jobs. Each "mode" below changes its words and what
// the main button does, so the button always does what it says.
const AUTH_MODES = {
  "sign-in": {
    heading: "Welcome back.",
    intro: "Sign in to see what\u2019s due, what you\u2019ve spent and every receipt.",
    button: "Sign in",
    switchText: "New to Grommet?",
    switchButton: "Create an account",
    placeholder: "Enter your password",
  },
  "sign-up": {
    heading: "Create your account.",
    intro: "Free to start. Use it on your own or with your household.",
    button: "Create account",
    switchText: "Already have an account?",
    switchButton: "Sign in",
    placeholder: "Choose a password",
  },
  // Asks for a reset link by email
  "forgot": {
    heading: "Reset your password.",
    intro: "Enter your email address and we\u2019ll send you a link to choose a new password.",
    button: "Email me a link",
    switchText: "Remembered it?",
    switchButton: "Sign in",
    placeholder: "",
  },
  // After opening the link in that email
  "new-password": {
    heading: "Choose a new password.",
    intro: "You\u2019ll use it the next time you sign in.",
    button: "Save password",
    switchText: "Changed your mind?",
    switchButton: "Keep my old password",
    placeholder: "Choose a password",
  },
};
let authMode = "sign-in";

function setAuthMode(mode) {
  authMode = mode;
  const words = AUTH_MODES[mode];
  authScreen.dataset.mode = mode; // styles.css hides the parts a mode doesn't need
  document.getElementById("auth-heading").textContent = words.heading;
  document.getElementById("auth-intro").textContent = words.intro;
  document.getElementById("sign-in-label").textContent = words.button;
  document.getElementById("auth-switch-text").textContent = words.switchText;
  authSwitchBtn.textContent = words.switchButton;
  passwordInput.placeholder = words.placeholder;
  // Password managers offer a new password, or fill in the saved one.
  passwordInput.autocomplete = mode === "sign-in" ? "current-password" : "new-password";
  // A switched-off box isn't checked, so "forgot" only needs the email.
  passwordInput.disabled = mode === "forgot";
}

// Change mode because someone pressed a link on the form.
function switchAuthMode(mode) {
  setAuthMode(mode);
  showMessage("");
  document.getElementById("auth-heading").focus(); // screen readers hear what changed
}

authSwitchBtn.addEventListener("click", () => {
  if (authMode === "new-password") finishNewPassword();
  else switchAuthMode(authMode === "sign-in" ? "sign-up" : "sign-in");
});

forgotBtn.addEventListener("click", () => switchAuthMode("forgot"));

// "Welcome back." only makes sense if someone has signed in on this device
// before. New visitors start on "Create your account."
// (Remembered in this browser only; no personal details are saved.)
setAuthMode(localStorage.getItem("grommet-signed-in-before") === "yes" ? "sign-in" : "sign-up");

// Disable the buttons while we wait for Supabase, so people can't double-click.
function setBusy(isBusy) {
  signInBtn.disabled = isBusy;
  authSwitchBtn.disabled = isBusy;
  forgotBtn.disabled = isBusy;
  googleBtn.disabled = isBusy;
}

// ---------- Bot check (Cloudflare Turnstile) ----------
// Before each email sign-in, sign-up or reset link, Cloudflare decides if
// this looks like a person. Most people see nothing; a few must tick a box.
// Google sign-in doesn't need it: Supabase leaves that to Google.
const BOT_CHECK_FAILED =
  "We couldn\u2019t check that you\u2019re not a bot. Please try again. " +
  "If it keeps happening, refresh the page, or turn off your ad blocker for Grommet.";
const BOT_CHECK_SECONDS = 30; // give up after this, so the form never stays stuck
const botCheckBox = document.getElementById("bot-check");
let botCheckScript = null;

// Fetch Cloudflare's script, once. It must come straight from Cloudflare.
// Only the sign-in screen needs it, so it isn't in index.html.
function loadBotCheck() {
  if (!botCheckScript) {
    botCheckScript = new Promise((resolve, reject) => {
      const script = document.createElement("script");
      script.src = "https://challenges.cloudflare.com/turnstile/v0/api.js?render=explicit";
      script.onload = resolve;
      script.onerror = () => {
        script.remove();
        botCheckScript = null; // so the next try fetches it again
        reject(new Error("Cloudflare's script didn't load"));
      };
      document.head.append(script);
    });
  }
  return botCheckScript;
}

// Gives back a one-time code ("token") for Supabase to check with Cloudflare.
// Each works once, for 5 minutes, so ask for a new one on every try.
// Gives back undefined while the check is off, or null if it failed.
async function checkForBots() {
  if (!TURNSTILE_SITE_KEY) return undefined;

  const waitingMessage = authMessage.textContent; // e.g. "Signing in…"
  let widget;
  let timer;
  try {
    const token = await new Promise((resolve, reject) => {
      timer = setTimeout(() => reject(new Error("took too long")), BOT_CHECK_SECONDS * 1000);
      loadBotCheck().then(() => {
        widget = turnstile.render(botCheckBox, {
          sitekey: TURNSTILE_SITE_KEY,
          appearance: "interaction-only", // hidden unless there's a box to tick
          size: "flexible",
          theme: "light",
          callback: resolve,
          "error-callback": reject,
          "timeout-callback": () => reject(new Error("the box wasn't ticked")),
          "unsupported-callback": () => reject(new Error("browser not supported")),
          "before-interactive-callback": () => {
            clearTimeout(timer); // no rush once the person has something to do
            botCheckBox.classList.add("showing");
            showMessage("One quick check: tick the box above the button to show you\u2019re human.");
          },
        });
      }).catch(reject);
    });
    showMessage(waitingMessage);
    return token;
  } catch (error) {
    console.error("Bot check failed:", error);
    showMessage(BOT_CHECK_FAILED, true);
    return null;
  } finally {
    clearTimeout(timer);
    if (widget) turnstile.remove(widget);
    botCheckBox.classList.remove("showing");
  }
}

// Supabase's own words, except when it turned down the bot check.
function authErrorText(error) {
  return error.code === "captcha_failed" ? BOT_CHECK_FAILED : error.message;
}

// Switch between the sign-in screen and the home screen.
// "session" is Supabase's record of who is signed in (or null).
function showScreen(session) {
  loading.hidden = true;

  if (session) {
    userEmail.textContent = session.user.email;
    // Google sign-ins come with a name; email accounts don't.
    const meta = session.user.user_metadata || {};
    currentFirstName = (meta.full_name || meta.name || "").trim().split(" ")[0];
    authScreen.hidden = true;
    setAuthMode("sign-in"); // ready for the next sign-in
    localStorage.setItem("grommet-signed-in-before", "yes");
    homeScreen.hidden = false;
  } else {
    homeScreen.hidden = true;
    authScreen.hidden = false;
    if (authMode === "new-password") setAuthMode("sign-in"); // signed out before saving it
    drawGoogleButton(); // now that the screen shows, fit the button to it
    // Get the bot check ready. If it can't load, checkForBots says so.
    if (TURNSTILE_SITE_KEY) loadBotCheck().catch(() => {});
  }
  // The tabs and household name only make sense once signed in.
  tabbar.hidden = !session;
  householdPill.hidden = !session;
  document.querySelector(".footer-feedback").hidden = !session;
  document.body.classList.toggle("signed-in", Boolean(session));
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

authForm.addEventListener("submit", (event) => {
  event.preventDefault(); // stop the page from reloading
  if (!formIsValid()) return;
  if (authMode === "sign-up") createAccount();
  else if (authMode === "forgot") sendResetLink();
  else if (authMode === "new-password") saveNewPassword();
  else signIn();
});

// ---------- Sign in ----------
async function signIn() {
  setBusy(true);
  showMessage("Signing in…");
  const captchaToken = await checkForBots();
  if (captchaToken === null) return setBusy(false);

  const { error } = await db.auth.signInWithPassword({
    email: emailInput.value.trim(),
    password: passwordInput.value,
    options: { captchaToken },
  });

  setBusy(false);

  if (error) {
    showMessage(authErrorText(error), true);
  } else {
    showMessage("");
    authForm.reset();
  }
}

// ---------- Create account ----------
async function createAccount() {
  setBusy(true);
  showMessage("Creating your account…");
  const captchaToken = await checkForBots();
  if (captchaToken === null) return setBusy(false);

  const { data, error } = await db.auth.signUp({
    email: emailInput.value.trim(),
    password: passwordInput.value,
    options: {
      // Where the confirmation email link sends people back to.
      emailRedirectTo: window.location.origin + window.location.pathname,
      captchaToken,
    },
  });

  setBusy(false);

  if (error) {
    showMessage(authErrorText(error), true);
  } else if (!data.session) {
    // Supabase wants the person to confirm their email first.
    showCheckEmail("Check your email for a link to confirm your account, then sign in here.");
    authForm.reset();
    setAuthMode("sign-in"); // next step: sign in, once confirmed
  } else {
    showMessage("");
    authForm.reset();
  }
}

// ---------- Forgot password ----------
// 1. Supabase emails a link (design/emails/reset-password.html).
async function sendResetLink() {
  setBusy(true);
  showMessage("Sending the link\u2026");
  const captchaToken = await checkForBots();
  if (captchaToken === null) return setBusy(false);

  const email = emailInput.value.trim();
  const { error } = await db.auth.resetPasswordForEmail(email, {
    redirectTo: window.location.origin + window.location.pathname,
    captchaToken,
  });
  setBusy(false);

  if (error) {
    showMessage(authErrorText(error), true);
    return;
  }
  setAuthMode("sign-in");
  // Says "if" on purpose, so nobody can use this to find out who has an account.
  showCheckEmail("If " + email + " has a Grommet account, we\u2019ve sent it a link to choose a new password.");
}

// 2. The link opens Grommet already signed in, with "type=recovery" in the
// address. Until they've chosen a password, we show the form instead of Home.
let isChoosingPassword = /[#&]type=recovery(&|$)/.test(PAGE_OPENED_WITH);

function showNewPasswordForm(session) {
  loading.hidden = true;
  homeScreen.hidden = true;
  authScreen.hidden = false;
  if (authMode === "new-password") return; // already showing
  setAuthMode("new-password");
  emailInput.value = session.user.email; // hidden, but tells password managers whose it is
  document.getElementById("auth-heading").focus();
}

async function saveNewPassword() {
  setBusy(true);
  showMessage("Saving your password\u2026");
  const { error } = await db.auth.updateUser({ password: passwordInput.value });
  setBusy(false);

  if (error) {
    showMessage(error.message, true);
    return;
  }
  await finishNewPassword();
  assetsStatus.classList.remove("error", "working");
  assetsStatus.textContent = "Password changed.";
}

// 3. Carry on to Home, with the new password or the old one.
async function finishNewPassword() {
  isChoosingPassword = false;
  showMessage("");
  authForm.reset();
  const { data } = await db.auth.getSession();
  handleSignInChange(data.session);
}

// A link that's too old, or was already used, comes back with an error.
if (/[#&]error_code=/.test(PAGE_OPENED_WITH)) {
  showMessage("That link has expired or was already used. If you still need one, choose \u201cForgot password?\u201d or create your account again.", true);
  setAuthMode("sign-in");
}

// ---------- Sign in with Google ----------
// Google's own button opens a Google pop-up on top of Grommet, so Google's
// screen names Grommet's address (not Supabase's). Google hands back a
// signed note saying who the person is (an "ID token"), and Supabase
// signs them in with it.
//
// A "nonce" is a one-time random code: Google puts a scrambled copy of it
// inside the note, and Supabase checks it, so a note can't be reused.
let googleNonce = "";
let googleButtonReady = false;

async function hashNonce(text) {
  const bytes = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(text));
  return [...new Uint8Array(bytes)].map((b) => b.toString(16).padStart(2, "0")).join("");
}

async function setUpGoogleButton() {
  if (googleButtonReady || !window.google?.accounts?.id || GOOGLE_CLIENT_ID.startsWith("PASTE")) return;
  googleButtonReady = true;
  googleNonce = crypto.randomUUID();
  google.accounts.id.initialize({
    client_id: GOOGLE_CLIENT_ID,
    callback: signInWithGoogleToken,
    nonce: await hashNonce(googleNonce),
    context: "signin",
    ux_mode: "popup",
  });
  drawGoogleButton();
}

// Google's button has a fixed width, so draw it to fit the sign-in screen.
function drawGoogleButton() {
  if (!googleButtonReady) return;
  const slot = document.getElementById("google-button-slot");
  const width = Math.max(200, Math.min(400, slot.offsetWidth || 360));
  google.accounts.id.renderButton(slot, {
    type: "standard",
    theme: "outline",
    size: "large",
    text: "continue_with",
    shape: "pill",
    logo_alignment: "center",
    width,
  });
}

// Turning a phone or resizing the window: draw it again at the new width,
// once the size has settled.
let googleRedrawTimer;
let widthWhenDrawn = window.innerWidth;
window.addEventListener("resize", () => {
  clearTimeout(googleRedrawTimer);
  googleRedrawTimer = setTimeout(() => {
    // Phones also "resize" when the keyboard opens; only the width matters.
    if (authScreen.hidden || window.innerWidth === widthWhenDrawn) return;
    widthWhenDrawn = window.innerWidth;
    drawGoogleButton();
  }, 200);
});

async function signInWithGoogleToken(response) {
  setBusy(true);
  showMessage("Signing in…");
  const { error } = await db.auth.signInWithIdToken({
    provider: "google",
    token: response.credential,
    nonce: googleNonce,
  });
  setBusy(false);
  // On success, onAuthStateChange shows the app; clear "Signing in…" so it
  // isn't still there after signing out.
  showMessage(error ? "Couldn't sign in with Google: " + error.message : "", Boolean(error));
}

// Google's script loads on its own; it may arrive before or after this file.
if (window.google?.accounts?.id) setUpGoogleButton();
else window.onGoogleLibraryLoad = setUpGoogleButton;

// If Google's button hasn't appeared after 6 seconds (blocked, offline, or
// no client ID yet), show the backup button that goes to Google's full page.
setTimeout(() => {
  if (googleButtonReady) return;
  document.getElementById("google-button-slot").hidden = true;
  googleBtn.hidden = false;
}, 6000);

// Backup: sends the person to Google's sign-in page. Google sends them back
// here afterwards, and Supabase signs them in from the link.
googleBtn.addEventListener("click", async () => {
  setBusy(true);
  showMessage("Opening Google…");

  const { error } = await db.auth.signInWithOAuth({
    provider: "google",
    options: {
      redirectTo: window.location.origin + window.location.pathname,
      // Always show Google's account picker, even if the phone is
      // signed in to just one account, so you can choose (or add) one.
      queryParams: { prompt: "select_account" },
    },
  });

  // On success the browser has already left this page.
  if (error) {
    setBusy(false);
    showMessage("Couldn't open Google sign-in: " + error.message, true);
  }
});

// ---------- Welcome / What's new (onboarding carousel) ----------
// Shown after sign-in when there are slides this account hasn't seen:
// all of them the first time, then only slides for new features.
//
// To announce a new feature: add a slide in index.html with the next
// data-version (e.g. "2") and change WELCOME_VERSION to match.
// We remember the highest version each person has seen in their
// Supabase account (user_metadata), so it follows them to every device.
// A slide with data-feature is skipped for returning people who have
// already opened that feature (see markFeatureUsed).
//
// To announce a new category: add it to NEW_CATEGORIES with the next version
// number and raise WELCOME_VERSION. Its slide is made for you.
const WELCOME_VERSION = 3;

// Categories added since the first welcome. Only returning people see these
// (to someone new, every category is new). Up to 3 get a slide each; more
// than 3 share one slide. tint is a pale version of the category's colour.
const NEW_CATEGORIES = [
  {
    type: "business",
    version: 3,
    tint: "#F1E6DC",
    text: "Keep your business's expenses and receipts together, with the sales tax you paid. Add it from Things.",
  },
];
const MOST_CATEGORY_SLIDES = 3;

// Features this person has opened, e.g. "insights". Saved in their
// account as used_insights: true, and read again at each sign-in.
let usedFeatures = new Set();

function loadUsedFeatures(user) {
  const meta = user.user_metadata || {};
  usedFeatures = new Set(["insights", "feedback"].filter((name) => meta["used_" + name]));
}

// Remember that a feature was opened. Saved once, the first time.
async function markFeatureUsed(name) {
  if (!currentUserId || usedFeatures.has(name)) return;
  usedFeatures.add(name);
  const { error } = await db.auth.updateUser({ data: { ["used_" + name]: true } });
  if (error) console.error("Couldn't save that " + name + " was opened:", error.message);
}

const welcomeDialog = document.getElementById("welcome-dialog");
const carouselTrack = document.getElementById("carousel-track");
const carouselDotsBox = document.getElementById("carousel-dots");
const welcomeNextBtn = document.getElementById("welcome-next-btn");

// The slides showing right now (the others are hidden).
function visibleSlides() {
  return [...carouselTrack.children].filter((slide) => !slide.hidden);
}

// Which slide is in view, counting from 0.
function currentSlideIndex() {
  return Math.round(carouselTrack.scrollLeft / carouselTrack.clientWidth);
}

function goToSlide(index) {
  const slide = visibleSlides()[index];
  // Glide to it, unless the person has asked their device for less motion.
  const reduceMotion = matchMedia("(prefers-reduced-motion: reduce)").matches;
  carouselTrack.scrollTo({ left: slide.offsetLeft - carouselTrack.offsetLeft, behavior: reduceMotion ? "auto" : "smooth" });
}

// Light up the dot for the slide in view, and set the buttons:
// "Continue" on the first slide, "Take a tour" (or "Done") on the last.
function updateCarousel() {
  const index = currentSlideIndex();
  const dots = carouselDotsBox.children;
  for (let i = 0; i < dots.length; i++) {
    if (i === index) dots[i].setAttribute("aria-current", "true");
    else dots[i].removeAttribute("aria-current");
  }
  const count = visibleSlides().length;
  const isFirst = index === 0;
  const isLast = index >= count - 1;
  welcomeNextBtn.textContent = isLast ? welcomeDialog.dataset.doneLabel : isFirst ? "Continue" : "Next";
  // Skip only on the middle slides: the first slide is short, and on
  // the last one "Done" does the same thing.
  const skipBtn = document.getElementById("welcome-skip-btn");
  // New people get a choice there instead: "Not now" or "Take a tour".
  const offersTour = isLast && welcomeDialog.dataset.offersTour === "yes";
  skipBtn.textContent = offersTour ? "Not now" : "Skip";
  const hideSkip = isFirst || (isLast && !offersTour);
  if (hideSkip && document.activeElement === skipBtn) welcomeNextBtn.focus();
  skipBtn.hidden = hideSkip;
}

carouselTrack.addEventListener("scroll", updateCarousel);

welcomeNextBtn.addEventListener("click", () => {
  const index = currentSlideIndex();
  if (index < visibleSlides().length - 1) {
    goToSlide(index + 1);
    return;
  }
  welcomeDialog.close();
  if (welcomeDialog.dataset.offersTour === "yes") startTour();
});
document.getElementById("welcome-skip-btn").addEventListener("click", () => welcomeDialog.close());

// However it closes (Take a tour, Not now, Done, Skip or Esc), remember it was seen.
welcomeDialog.addEventListener("close", saveWelcomeSeen);

async function saveWelcomeSeen() {
  const { error } = await db.auth.updateUser({ data: { welcome_seen: WELCOME_VERSION } });
  if (error) console.error("Couldn't save that the welcome was seen:", error.message);
}

// Makes the slides for categories this person hasn't been told about.
function addCategorySlides(seen) {
  // Clear any left from an earlier sign-in on this page.
  carouselTrack.querySelectorAll(".category-slide").forEach((slide) => slide.remove());
  if (seen === 0) return;

  const unseen = NEW_CATEGORIES.filter((category) => category.version > seen);
  if (unseen.length > MOST_CATEGORY_SLIDES) {
    carouselTrack.append(makeCategorySlide(
      unseen,
      unseen.length + " new categories",
      "Grommet can look after more of your life. Add any of these from Things.",
      "#DDE9FA"
    ));
    return;
  }
  for (const category of unseen) {
    carouselTrack.append(makeCategorySlide(
      [category], "New: " + TYPE_LABELS[category.type], category.text, category.tint
    ));
  }
}

// Fills a list with categories: each one's picture with its name under it.
function fillCategoryList(list, types) {
  list.replaceChildren(...types.map((type) => {
    const item = document.createElement("li");
    const name = document.createElement("span");
    name.textContent = TYPE_LABELS[type];
    item.append(makeTile({ type }), name);
    return item;
  }));
}

// One slide: the categories' pictures on their own colours, then the words.
// With several, each picture has its name under it.
function makeCategorySlide(categories, title, text, tint) {
  const slide = document.createElement("li");
  slide.className = "carousel-slide category-slide";
  slide.setAttribute("aria-roledescription", "slide");
  slide.style.setProperty("--tint", tint);

  const art = document.createElement("div");
  art.className = "carousel-art";
  if (categories.length === 1) {
    const tile = makeTile(categories[0]);
    tile.classList.add("category-tile-big");
    art.append(tile);
  } else {
    const list = document.createElement("ul");
    list.className = "category-list";
    fillCategoryList(list, categories.map((category) => category.type));
    art.append(list);
  }

  const words = document.createElement("div");
  words.className = "carousel-text";
  const heading = document.createElement("h3");
  heading.textContent = title;
  const paragraph = document.createElement("p");
  paragraph.textContent = text;
  words.append(heading, paragraph);

  slide.append(art, words);
  return slide;
}

// Called after sign-in. Opens the dialog if there's anything new to show.
function showWelcomeIfNew(user) {
  const seen = (user.user_metadata || {}).welcome_seen || 0;
  if (seen >= WELCOME_VERSION) return;

  // Opening the app straight on Insights counts as having found it.
  if (routeTab() === "insights") markFeatureUsed("insights");

  // "Every thing in one place" shows every category except Other, so a new
  // category appears there by itself.
  fillCategoryList(
    document.getElementById("welcome-categories"),
    Object.keys(TYPE_LABELS).filter((type) => type !== "other")
  );
  addCategorySlides(seen);

  // First time: every slide. Later: only slides newer than what this person
  // has seen, minus features they've already opened.
  const slides = [...carouselTrack.children];
  for (const slide of slides) {
    slide.hidden = seen > 0 &&
      (Number(slide.dataset.version) <= seen || usedFeatures.has(slide.dataset.feature));
  }
  const shown = visibleSlides();
  if (shown.length === 0) {
    saveWelcomeSeen(); // they've found everything new already
    return;
  }

  // First time: a welcome. Later: what's new.
  document.getElementById("welcome-heading").textContent = seen === 0 ? "Welcome to Grommet" : "What's new";
  welcomeDialog.dataset.doneLabel = seen === 0 ? "Take a tour" : "Done";
  welcomeDialog.dataset.offersTour = seen === 0 ? "yes" : "no";

  // Number the slides ("1 of 3") and make one dot button for each.
  const dots = shown.map((slide, i) => {
    slide.setAttribute("aria-label", i + 1 + " of " + shown.length);
    const dot = document.createElement("button");
    dot.type = "button";
    dot.className = "carousel-dot";
    dot.setAttribute("aria-label", "Slide " + (i + 1) + ": " + slide.querySelector("h3").textContent);
    dot.addEventListener("click", () => goToSlide(i));
    return dot;
  });
  carouselDotsBox.replaceChildren(...dots);
  // With just one slide there's nothing to swipe, so no dots.
  carouselDotsBox.hidden = shown.length < 2;

  welcomeDialog.showModal();
  carouselTrack.scrollLeft = 0;
  updateCarousel();
}

// ---------- Guided tour ----------
// Points at the app's real buttons, one at a time. New people are offered it
// on the last welcome slide; anyone can open it from the account ⋯ menu.
// It only looks around: nothing is added, changed or saved.
//
// Each step: the tab to show, the id of the button or tab to light up, and
// the words. To change the tour, edit this list; the count updates itself.
const TOUR_STEPS = [
  {
    tab: "home", target: "home-add-thing-btn", title: "Start with a thing",
    text: "A thing is anything you look after: a car, your home, a pet or a person. Add one here.",
  },
  {
    tab: "home", target: "upload-receipt-btn", title: "Then scan a receipt",
    text: "Take a photo or pick a PDF. Grommet fills in the details, and nothing is saved until you've checked them.",
  },
  {
    tab: "things", target: "tab-things", title: "Open a thing",
    text: "Everything you add is in Things. Open one to see its records, add a reminder or export its history.",
  },
  {
    tab: "history", target: "tab-history", title: "Look back",
    text: "History has every repair, service and expense, newest first. Search it by shop, part number or what was done.",
  },
  {
    tab: "reminders", target: "tab-reminders", title: "See what's due",
    text: "Reminders shows upkeep that's coming up or overdue. You can also add seasonal starter tasks here.",
  },
  {
    tab: "insights", target: "tab-insights", title: "See where the money goes",
    text: "Insights adds up your spending by month, by thing and by kind. It's part of Grommet Pro.",
  },
  {
    tab: "household", target: "household-pill", title: "Share with your household",
    text: "Invite the people you live with from here. To take this tour again, open the ⋯ menu beside Your account.",
  },
];

const tourDialog = document.getElementById("tour-dialog");
const tourCard = document.getElementById("tour-card");
const tourSpotlight = document.getElementById("tour-spotlight");
const tourHeading = document.getElementById("tour-heading");
const tourBackBtn = document.getElementById("tour-back-btn");
const tourNextBtn = document.getElementById("tour-next-btn");
let tourStep = 0;
let tourStartedAt = "#home"; // the page to go back to afterwards

function startTour() {
  tourStartedAt = location.hash || "#home";
  tourDialog.showModal();
  showTourStep(0);
}

function showTourStep(index) {
  tourStep = index;
  const step = TOUR_STEPS[index];
  document.getElementById("tour-count").textContent = index + 1 + " of " + TOUR_STEPS.length;
  tourHeading.textContent = step.title;
  document.getElementById("tour-text").textContent = step.text;
  tourBackBtn.hidden = index === 0;
  const isLast = index === TOUR_STEPS.length - 1;
  tourNextBtn.textContent = isLast ? "Done" : "Next";
  // "Done" does the same thing. Hidden but keeps its space, so nothing jumps.
  document.getElementById("tour-skip-btn").style.visibility = isLast ? "hidden" : "";

  // Show the step's screen. "replace" keeps the tour out of the Back button's
  // history. The hashchange listener below then moves the card.
  if (routeTab() !== step.tab || routeAssetId() || routeExportId()) location.replace("#" + step.tab);
  else bringTourTargetIntoView();
  tourHeading.focus({ preventScroll: true }); // so screen readers read the new step
}

function tourTarget() {
  return document.getElementById(TOUR_STEPS[tourStep].target);
}

function bringTourTargetIntoView() {
  // The tabs and household button never scroll away; buttons on a page can.
  const target = tourTarget();
  if (document.getElementById("main").contains(target)) target.scrollIntoView({ block: "center" });
  placeTour();
}

// Put the light around the button, and the card beside it: to the right if
// there's room (the sidebar), otherwise below, otherwise above.
function placeTour() {
  if (!tourDialog.open) return;
  const gap = 14;  // between the button and the card
  const edge = 12; // between the card and the edge of the screen
  const ring = 6;  // how far the light reaches past the button
  const box = tourTarget().getBoundingClientRect();
  const width = tourCard.offsetWidth;
  const height = tourCard.offsetHeight;

  tourSpotlight.style.left = box.left - ring + "px";
  tourSpotlight.style.top = box.top - ring + "px";
  tourSpotlight.style.width = box.width + ring * 2 + "px";
  tourSpotlight.style.height = box.height + ring * 2 + "px";

  let left = box.left + box.width / 2 - width / 2;
  let top = box.bottom + gap;
  if (box.right + gap + width + edge <= window.innerWidth) {
    left = box.right + gap;
    top = box.top;
  } else if (top + height + edge > window.innerHeight) {
    top = box.top - gap - height;
  }
  // Never let the card leave the screen.
  left = Math.max(edge, Math.min(left, window.innerWidth - width - edge));
  top = Math.max(edge, Math.min(top, window.innerHeight - height - edge));
  tourCard.style.left = left + "px";
  tourCard.style.top = top + "px";
}

tourNextBtn.addEventListener("click", () => {
  if (tourStep === TOUR_STEPS.length - 1) tourDialog.close();
  else showTourStep(tourStep + 1);
});
tourBackBtn.addEventListener("click", () => showTourStep(tourStep - 1));
document.getElementById("tour-skip-btn").addEventListener("click", () => tourDialog.close());
document.getElementById("tour-menu-btn").addEventListener("click", startTour);

// However it ends (Done, Skip tour or Esc): back to the page it started from.
tourDialog.addEventListener("close", () => {
  if (!currentUserId) return; // signed out meanwhile
  // Started from the ⋯ menu: keyboard users land back on its button.
  const startedOnHousehold = tourStartedAt === "#household";
  if (location.hash !== tourStartedAt) {
    if (startedOnHousehold) focusAfterRoute = "account-menu-btn";
    location.replace(tourStartedAt);
  } else {
    document.getElementById(startedOnHousehold ? "account-menu-btn" : TABS[routeTab()].heading).focus();
  }
});

// Keep the light on the button when the screen changes underneath.
// (setTimeout: let the app draw the new screen first.)
window.addEventListener("hashchange", () => setTimeout(() => {
  if (tourDialog.open) bringTourTargetIntoView();
}));
window.addEventListener("scroll", placeTour, { passive: true });
window.addEventListener("resize", placeTour);
new ResizeObserver(placeTour).observe(document.getElementById("main")); // e.g. things finish loading

// ---------- Sign out ----------
signOutBtn.addEventListener("click", async () => {
  clearRoute(); // next sign-in starts on the home view
  const { error } = await db.auth.signOut();
  if (error) alert("Couldn't sign out: " + error.message);
});

// ---------- Household ----------

// Make sure the user has a household (creates one the first time),
// then show its name and how many people are in it.
// The signed-in user's household id (receipts are saved in a folder named after it).
let currentHouseholdId = null;
let currentHouseholdName = "";
let iAmOnlyAdmin = false;
let householdMemberCount = 1; // 1 = just you (Delete account then deletes everything)

// Each household member's id → how to show them ("you", a name or an email).
let memberNames = new Map();

async function loadHousehold() {
  householdInfo.textContent = "Loading…";

  // "rpc" calls a function we wrote in the database (see sql/001_households.sql).
  // It returns the household's id.
  const { data: householdId, error: ensureError } = await db.rpc("ensure_household");
  if (ensureError) {
    householdInfo.textContent = "Couldn't load your account: " + ensureError.message;
    return;
  }
  currentHouseholdId = householdId;

  // Row-level security means these only return OUR household's rows.
  const { data: household, error: householdError } = await db
    .from("households")
    .select("name, set_up_at")
    .single();

  // list_members (sql/013) also gives each person's email and role.
  const { data: members, error: membersError } = await db.rpc("list_members");

  if (householdError || membersError) {
    householdInfo.textContent = "Couldn't load your account.";
    return;
  }

  // Names for "Added by …" on records: "you", a name, or an email.
  memberNames = new Map(members.map((m) => [m.user_id, m.is_me ? "you" : m.display_name || m.email]));

  const count = members.length;
  householdMemberCount = count;
  const me = members.find((member) => member.is_me);
  const iAmAdmin = Boolean(me && me.role === "admin");
  iAmOnlyAdmin = iAmAdmin && members.filter((member) => member.role === "admin").length === 1;
  myDisplayName = me ? me.display_name || "" : "";
  updateGreeting(); // "Hi Bekkele" now that we know your Grommet name
  const myLabel = me ? me.display_name || me.email : "";
  // A household is only "real" once it's named or someone joined (sql/022).
  // Until then it's just your own space, and the app doesn't call it a household.
  householdIsSetUp = Boolean(household.set_up_at) || count > 1;

  // Top card. Just you: your name, "Just you". Set up: household name,
  // e.g. "4 members · You're an admin" (or "Just you so far").
  const name = document.createElement("strong");
  name.className = "profile-name";
  name.textContent = householdIsSetUp ? household.name : myLabel;
  const detail = document.createElement("span");
  detail.className = "ui-secondary";
  const myRole = iAmAdmin ? "You're an admin" : "You're a member";
  detail.textContent = !householdIsSetUp ? "Just you"
    : count === 1 ? "Just you so far · " + myRole
    : count + " members · " + myRole;
  // e.g. "Free plan · 3 of 10 scans this month" or "Pro until 2027-01-31"
  const planLine = document.createElement("span");
  planLine.id = "household-plan";
  planLine.className = "ui-secondary";
  householdInfo.replaceChildren(name, detail, planLine);
  await refreshPlan();

  // The Grommet admin link, for the people who run Grommet only.
  // (Hiding it is for tidiness: the database refuses everyone else.)
  const { data: isAdmin } = await db.rpc("is_app_admin");
  document.getElementById("admin-link-card").hidden = !isAdmin;
  if (isAdmin) checkNewSignups();
  if (isAdmin) checkOpenFeedback();

  currentHouseholdName = household.name;
  const topName = householdIsSetUp ? household.name : myLabel;
  const initial = topName.charAt(0).toUpperCase();
  document.getElementById("household-initial").textContent = initial;
  // The header button: the household's name once set up; before that,
  // your name with "Invite your household" under it on tablet and desktop.
  document.getElementById("household-pill-name").textContent = topName;
  document.getElementById("household-pill-user").textContent = householdIsSetUp ? myLabel : "Invite your household";
  document.getElementById("household-pill-initial").textContent = initial;

  // Which parts of the Household screen show
  document.getElementById("household-description").textContent = householdIsSetUp
    ? "Your household's name, the people who share your things, invite codes and your plan."
    : "Your name, your plan, and sharing Grommet with the people you live with.";
  document.getElementById("create-household-card").hidden = householdIsSetUp;
  document.getElementById("invite-card").hidden = !householdIsSetUp;
  document.getElementById("members-section").hidden = count < 2;
  document.getElementById("join-card").hidden = count > 1;
  document.getElementById("edit-my-name-top-btn").hidden = householdIsSetUp;
  document.getElementById("account-name-row").hidden = !householdIsSetUp;
  document.getElementById("account-name").textContent = myDisplayName || "Not set";
  editMyNameBtn.hidden = !householdIsSetUp; // the menu item; before set-up the top card has the button
  editMyNameBtn.querySelector("span").textContent = myDisplayName ? "Edit name" : "Add your name";
  renderMembers(members);
  fillPendingInvite();
}

// Draw the member list. Admins get Make admin and Remove buttons.
// Hiding buttons is only for clarity: the database refuses these
// actions from non-admins anyway.
function renderMembers(members) {
  const me = members.find((member) => member.is_me);
  const iAmAdmin = me && me.role === "admin";

  memberList.replaceChildren();
  for (const member of members) {
    const item = document.createElement("li");

    const row = document.createElement("div");
    row.className = "ui-row";
    const text = document.createElement("div");
    text.className = "ui-row-text";
    // Their name on top if they've set one, else their email.
    const title = document.createElement("span");
    title.className = "ui-row-title member-email";
    title.textContent = (member.display_name || member.email) + (member.is_me ? " (you)" : "");
    const role = document.createElement("span");
    role.className = "ui-row-subtitle";
    role.textContent = (member.display_name ? member.email + " · " : "") + (member.role === "admin" ? "Admin" : "Member");
    text.append(title, role);
    row.append(text);
    item.append(row);

    // Admins get a ⋯ menu on everyone else's row: Make admin, Remove.
    if (iAmAdmin && !member.is_me) {
      const who = member.display_name || member.email;
      const items = [];
      if (member.role !== "admin") {
        items.push(makeMenuItem(memberButton("make-admin", member), "admin", "Make admin"));
      }
      const removeItem = makeMenuItem(memberButton("remove", member), "remove", "Remove");
      removeItem.classList.add("menu-item-danger");
      items.push(removeItem);
      row.append(makeMenu("More actions for " + who, "Actions for " + who, items));
    }

    memberList.append(item);
  }

  // You can't leave if you're the only one in the household.
  leaveBtn.hidden = members.length < 2;
  resetInvitesBtn.hidden = !iAmAdmin;
  renameHouseholdBtn.hidden = !(iAmAdmin && householdIsSetUp);
}

// ---------- Plans: Free and Pro (sql/017) ----------
// What the Household screen says about the plan.
// The plan as a tag ("Pro" or "Free"), plus a few words beside it:
// "until 2027-01-31", or "3 of 10 scans this month".
function planTag(plan) {
  const tag = document.createElement("span");
  tag.className = "ui-tag" + (plan.is_pro ? " ui-tag-pro" : "");
  tag.textContent = plan.is_pro ? "Pro" : "Free";
  // Screen readers hear "Pro plan", not just "Pro".
  const hidden = document.createElement("span");
  hidden.className = "visually-hidden";
  hidden.textContent = " plan";
  tag.append(hidden);

  let note = "";
  if (plan.is_pro) note = plan.pro_until ? "until " + plan.pro_until : "";
  else if (plan.scans_this_month >= plan.scan_limit) note = "all " + plan.scan_limit + " scans used this month";
  else note = plan.scans_this_month + " of " + plan.scan_limit + " scans this month";
  return note ? [tag, " " + note] : [tag];
}

// My household's plan, from my_plan. null until it loads (or if it fails).
// Insights (Pro only) and Home's Spent card look at it.
let currentPlan = null;

// The hint under Scan a receipt, as written in index.html.
const RECEIPT_HINT = document.getElementById("receipt-hint").textContent;

// Fetch my household's plan, then update the Household line and the
// hint under Scan a receipt (it warns when the free scans run low).
async function refreshPlan() {
  const { data } = await db.rpc("my_plan");
  const plan = data && data[0];
  currentPlan = plan || null;
  const line = document.getElementById("household-plan");
  if (line) line.replaceChildren(...(plan ? planTag(plan) : []));
  showProIfNew(plan);

  const hint = document.getElementById("receipt-hint");
  hint.textContent = RECEIPT_HINT;
  if (!plan || plan.is_pro) return;
  const left = Math.max(plan.scan_limit - plan.scans_this_month, 0);
  if (left === 0) {
    hint.textContent = "You've used this month's " + plan.scan_limit + " free scans. " +
      "You can still attach a receipt and fill in the details yourself. Scans reset on the 1st.";
  } else if (left <= 3) {
    hint.textContent = RECEIPT_HINT + " " + plural(left, "free scan") + " left this month.";
  }
}

// ---------- "You're on Pro" pop-up ----------
// Shown once, the next time someone opens Grommet after their household
// gets Pro, or gets a new end date. What they've already seen is saved in
// their own account as pro_seen, e.g. "pro:2027-01-31", "pro:forever" or "free".
const proDialog = document.getElementById("pro-dialog");
let proCheckedThisVisit = false;

function proKey(plan) {
  if (!plan || !plan.is_pro) return "free";
  return "pro:" + (plan.pro_until || "forever");
}

async function showProIfNew(plan) {
  if (proCheckedThisVisit || !plan) return;
  proCheckedThisVisit = true;

  const { data } = await db.auth.getUser();
  if (!data.user) return;
  const seen = (data.user.user_metadata || {}).pro_seen;
  const key = proKey(plan);
  if (seen === key) return;

  // Remember it either way. Free → nothing to celebrate. And the very
  // first check just notes the current plan, so people already on Pro
  // before this pop-up existed aren't told again.
  db.auth.updateUser({ data: { pro_seen: key } });
  if (!plan.is_pro || seen === undefined) return;

  document.getElementById("pro-text").textContent =
    "Unlimited receipt scans for everyone in " + (householdIsSetUp ? currentHouseholdName : "your account") + ". " +
    (plan.pro_until ? "Your Pro plan runs until " + plan.pro_until + "." : "No end date.");

  // Wait for the welcome slides to close, if they're open.
  if (welcomeDialog.open) {
    welcomeDialog.addEventListener("close", () => proDialog.showModal(), { once: true });
  } else {
    proDialog.showModal();
  }
}

document.getElementById("pro-done-btn").addEventListener("click", () => proDialog.close());

// ---------- Grommet admin: every household and its plan ----------
// Only the people in the app_admins table can use this. The database
// checks that on every call; the app only shows what it's given.
const adminList = document.getElementById("admin-list");
const adminSummary = document.getElementById("admin-summary");
const planDialog = document.getElementById("plan-dialog");
const planForm = document.getElementById("plan-form");
const planLengthSelect = document.getElementById("plan-length");
const planUntilField = document.getElementById("plan-until-field");
const planUntilInput = document.getElementById("plan-until");
const planNoteInput = document.getElementById("plan-note");
const planFormError = document.getElementById("plan-form-error");
let adminHouseholds = new Map(); // household id → its row
let editingPlanFor = null;       // the household being changed

// ---------- New sign-ups (Grommet admins only) ----------
// When you last opened the admin screen, saved in your own account
// (like welcome_seen). Sign-ups after this are "new".
const signupNotice = document.getElementById("signup-notice");
let signupsSeenAt = null;

async function getSignupsSeenAt() {
  const { data } = await db.auth.getUser();
  return (data.user && data.user.user_metadata || {}).signups_seen_at || null;
}

// The day something happened, in this device's own time zone. The database
// stores times in UTC, where an evening in Canada is already the next day.
function localDay(timestamp) {
  return toISODate(new Date(timestamp));
}

// Did this person sign up after "seen"? (Compared as dates: the database
// and the browser write times in slightly different formats.)
function signedUpAfter(signup, seen) {
  return Boolean(seen) && new Date(signup.signed_up_at) > new Date(seen);
}

async function markSignupsSeen() {
  signupsSeenAt = new Date().toISOString();
  signupNotice.hidden = true;
  const { error } = await db.auth.updateUser({ data: { signups_seen_at: signupsSeenAt } });
  if (error) console.error("Couldn't save that sign-ups were seen:", error.message);
}

// Home: "2 new sign-ups" if anyone joined since you last opened admin.
async function checkNewSignups() {
  const { data, error } = await db.rpc("admin_list_signups");
  if (error) return; // the notice is a nice-to-have; stay quiet
  signupsSeenAt = await getSignupsSeenAt();
  if (!signupsSeenAt) {
    // First time: start counting from now, so old accounts don't all show as new.
    await markSignupsSeen();
    return;
  }
  const count = data.filter((s) => signedUpAfter(s, signupsSeenAt)).length;
  document.getElementById("signup-notice-text").textContent = plural(count, "new sign-up");
  signupNotice.hidden = count === 0;
}

// "Last seen 2026-12-24 · Last sign-in 2026-12-19" (sql/032). People stay
// signed in, so the two can be days apart. Last seen is approximate.
function lastSeenText(s) {
  if (s.last_seen_at === undefined) return ""; // sql/032 hasn't been run yet
  if (!s.last_seen_at) return "Never signed in";
  return "Last seen " + localDay(s.last_seen_at) +
    (s.last_sign_in_at ? " · Last sign-in " + localDay(s.last_sign_in_at) : "");
}

// Admin: the 50 newest accounts, with "New" on ones since your last visit.
async function loadSignups() {
  const status = document.getElementById("signups-status");
  const list = document.getElementById("signup-list");
  status.textContent = "Loading sign-ups…";
  const { data, error } = await db.rpc("admin_list_signups");
  if (error) {
    list.replaceChildren();
    status.textContent = error.message;
    return;
  }
  if (signupsSeenAt === null) signupsSeenAt = await getSignupsSeenAt();
  const seen = signupsSeenAt;
  const newCount = data.filter((s) => signedUpAfter(s, seen)).length;
  status.textContent = newCount ? plural(newCount, "new sign-up") + " since your last visit" : "No new sign-ups since your last visit";

  list.replaceChildren(...data.map((s) => {
    const li = document.createElement("li");
    li.className = "signup-row";
    const text = document.createElement("div");
    const who = document.createElement("strong");
    who.textContent = s.display_name || s.email;
    // e.g. "bee@example.com · Joined 2026-12-18 · Hamilton household"
    const details = [s.display_name ? s.email : null, "Joined " + localDay(s.signed_up_at), s.household_name || "No household yet"];
    text.append(who, makeMeta(details.filter(Boolean).join(" · "), "ui-secondary"));
    if (lastSeenText(s)) text.append(makeMeta(lastSeenText(s), "ui-secondary"));
    li.append(text);
    if (signedUpAfter(s, seen)) {
      const badge = document.createElement("span");
      badge.className = "ui-tag ui-tag-pro";
      badge.textContent = "New";
      li.append(badge);
    }
    return li;
  }));

  // You've seen them now: the Home notice goes away until someone else joins.
  await markSignupsSeen();
}

async function loadAdmin() {
  loadSignups();
  loadFeedback();
  loadScanAccuracy();
  adminSummary.textContent = "Loading households…";
  const { data, error } = await db.rpc("admin_list_households");
  if (error) {
    adminList.replaceChildren();
    adminSummary.textContent = error.message; // e.g. "Only Grommet admins can see this."
    return;
  }
  adminHouseholds = new Map(data.map((h) => [h.household_id, h]));
  const pro = data.filter((h) => h.is_pro).length;
  adminSummary.textContent = plural(data.length, "household") + " · " + pro + " on Pro";
  adminList.replaceChildren(...data.map(buildAdminCard));
}

// ---------- Feedback (sql/028) ----------
// Anyone signed in can send a bug report or idea from the footer or the
// account ⋯ menu. The app adds the version, page, browser and screen size,
// which people rarely think to mention but are what's needed to find a bug.
const feedbackDialog = document.getElementById("feedback-dialog");
const feedbackForm = document.getElementById("feedback-form");
const feedbackFormError = document.getElementById("feedback-form-error");
const feedbackNotice = document.getElementById("feedback-notice");
let feedbackOpenedFrom = null;

for (const button of [document.getElementById("feedback-footer-btn"), document.getElementById("feedback-menu-btn")]) {
  button.addEventListener("click", () => {
    feedbackForm.reset();
    feedbackFormError.textContent = "";
    // From the ⋯ menu, go back to the ⋯ button afterwards (the menu is closed by then)
    feedbackOpenedFrom = button.closest(".asset-menu")?.querySelector(".menu-toggle") ?? button;
    feedbackDialog.showModal();
    markFeatureUsed("feedback");
  });
}

document.getElementById("cancel-feedback-btn").addEventListener("click", () => feedbackDialog.close());
feedbackDialog.addEventListener("close", () => feedbackOpenedFrom?.focus());

feedbackForm.addEventListener("submit", async (event) => {
  event.preventDefault();
  const message = document.getElementById("feedback-message");
  if (!message.value.trim()) {
    feedbackFormError.textContent = "Write a few words about what happened or what you'd like.";
    message.focus();
    return;
  }
  const sendBtn = document.getElementById("send-feedback-btn");
  sendBtn.disabled = true;
  feedbackFormError.textContent = "";

  const { error } = await db.from("feedback").insert({
    kind: feedbackForm.elements.kind.value,
    message: message.value.trim(),
    // "Version 0.14.0" in the footer → "0.14.0"
    app_version: document.querySelector(".app-version").textContent.replace("Version", "").trim(),
    page: (location.hash || "#home").slice(0, 200),
    browser: navigator.userAgent.slice(0, 300),
    screen_size: window.innerWidth + "x" + window.innerHeight,
    installed: isInstalledApp(),
  });
  sendBtn.disabled = false;

  if (error) {
    feedbackFormError.textContent = "Couldn't send it: " + error.message;
    return;
  }
  feedbackDialog.close();
  assetsStatus.classList.remove("error", "working");
  assetsStatus.textContent = "Thanks! Your feedback was sent.";
});

// Home, for Grommet admins: "2 feedback" that isn't marked done yet.
async function checkOpenFeedback() {
  const { data, error } = await db.rpc("admin_list_feedback");
  if (error) return; // the notice is a nice-to-have; stay quiet
  const open = data.filter((f) => !f.done_at).length;
  document.getElementById("feedback-notice-text").textContent =
    open === 1 ? "1 piece of feedback" : open + " pieces of feedback";
  feedbackNotice.hidden = open === 0;
}

// The notice's link lands on the Feedback heading in admin.
document.getElementById("feedback-notice-link").addEventListener("click", () => {
  focusAfterRoute = "feedback-heading";
});

const FEEDBACK_KINDS = { bug: "Bug", idea: "Idea", other: "Other" };

// Admin: every piece of feedback, open ones first, newest first.
async function loadFeedback() {
  const status = document.getElementById("feedback-status");
  const list = document.getElementById("feedback-list");
  status.textContent = "Loading feedback…";
  const { data, error } = await db.rpc("admin_list_feedback");
  if (error) {
    list.replaceChildren();
    status.textContent = "Couldn't load feedback: " + error.message;
    return;
  }
  const open = data.filter((f) => !f.done_at).length;
  status.textContent = data.length === 0 ? "No feedback yet."
    : open + " open · " + (data.length - open) + " done";
  list.replaceChildren(...data.map(buildFeedbackCard));
  feedbackNotice.hidden = open === 0;
  document.getElementById("feedback-notice-text").textContent =
    open === 1 ? "1 piece of feedback" : open + " pieces of feedback";
}

// One piece of feedback: kind, New, the message, who and where, Mark done.
function buildFeedbackCard(f) {
  const li = document.createElement("li");
  li.className = "ui-card admin-card feedback-card" + (f.done_at ? " is-done" : "");

  const top = document.createElement("div");
  top.className = "admin-card-top";
  const kind = document.createElement("span");
  kind.className = "ui-tag";
  kind.textContent = FEEDBACK_KINDS[f.kind] || f.kind;
  top.append(kind);
  if (!f.done_at) {
    const isNew = document.createElement("span");
    isNew.className = "ui-tag ui-tag-pro";
    isNew.textContent = "New";
    top.append(isNew);
  }

  const message = document.createElement("p");
  message.className = "feedback-message";
  message.textContent = f.message;

  // e.g. "Bee · 2026-12-21 · Hamilton household"
  const who = makeMeta([f.display_name || f.email || "A former member", localDay(f.created_at), f.household_name]
    .filter(Boolean).join(" · "), "ui-secondary");
  // e.g. "Version 0.14.0 · #home · 375x812 · Installed app"
  const where = makeMeta(["Version " + (f.app_version || "?"), f.page, f.screen_size,
    f.installed ? "Installed app" : "In the browser"].filter(Boolean).join(" · "), "ui-small");

  const browser = document.createElement("details");
  browser.className = "ui-small feedback-browser";
  const summary = document.createElement("summary");
  summary.textContent = "Browser details";
  browser.append(summary, f.browser || "Not sent");

  const toggle = document.createElement("button");
  toggle.type = "button";
  toggle.className = "ui-button ui-button-secondary ui-button-small";
  toggle.textContent = f.done_at ? "Mark as new" : "Mark done";
  toggle.addEventListener("click", async () => {
    toggle.disabled = true;
    const { error } = await db.rpc("admin_set_feedback_done", { feedback_id: f.id, is_done: !f.done_at });
    if (error) {
      toggle.disabled = false;
      document.getElementById("feedback-status").textContent = "Couldn't change it: " + error.message;
      return;
    }
    await loadFeedback();
    document.getElementById("feedback-heading").focus(); // the card was redrawn
  });

  li.append(top, message, who, where, browser, toggle);
  return li;
}

// Scan accuracy (sql/027): one table per AI model, e.g. "Date · 96% (24 of 25)".
async function loadScanAccuracy() {
  const status = document.getElementById("accuracy-status");
  const list = document.getElementById("accuracy-list");
  status.textContent = "Loading scan accuracy…";
  const { data, error } = await db.rpc("admin_scan_accuracy");
  if (error) {
    list.replaceChildren();
    status.textContent = "Couldn't load scan accuracy: " + error.message;
    return;
  }
  if (data.length === 0) {
    list.replaceChildren();
    status.textContent = "No scans checked yet. Numbers appear after the next scan is saved or cancelled.";
    return;
  }
  status.textContent = "";
  list.replaceChildren(...data.map(buildAccuracyTable));
}

// "96% (24 of 25)", or "—" when there's nothing to count yet.
function percentOf(part, whole) {
  if (!whole) return "—";
  return Math.round(part / whole * 100) + "% (" + numberFormat.format(part) + " of " + numberFormat.format(whole) + ")";
}

function buildAccuracyTable(m) {
  const card = document.createElement("div");
  card.className = "ui-card accuracy-card";

  const table = document.createElement("table");
  table.className = "accuracy-table";
  const caption = document.createElement("caption");
  const name = document.createElement("strong");
  name.textContent = m.model;
  const cancelled = m.scans - m.saved;
  caption.append(name, makeMeta(plural(m.scans, "scan") + " · " + m.saved + " saved · " + cancelled + " cancelled · " +
    localDay(m.first_at) + " to " + localDay(m.last_at), "ui-small"));
  table.append(caption);

  const head = table.createTHead().insertRow();
  for (const text of ["Field", "Kept as read"]) {
    const th = document.createElement("th");
    th.scope = "col";
    th.textContent = text;
    head.append(th);
  }
  const rows = [
    ["Date", percentOf(m.date_kept, m.saved)],
    ["Total", percentOf(m.total_kept, m.saved)],
    ["Shop", percentOf(m.shop_kept, m.saved)],
    ["Location (vehicles)", percentOf(m.location_kept, m.location_checked)],
    ["Km (vehicles)", percentOf(m.mileage_kept, m.mileage_checked)],
    ["Line items", percentOf(m.items_kept, m.items_read)],
    ["Line items added by hand", numberFormat.format(m.items_added)],
    ["Title (often renamed by choice)", percentOf(m.title_kept, m.saved)],
  ];
  const body = table.createTBody();
  for (const [field, value] of rows) {
    const tr = body.insertRow();
    const th = document.createElement("th");
    th.scope = "row";
    th.textContent = field;
    const td = tr.insertCell();
    td.textContent = value;
    tr.prepend(th);
  }
  card.append(table);
  return card;
}

// The badge for a household's plan.
function planBadge(h) {
  const badge = document.createElement("span");
  if (h.is_pro) {
    badge.className = "ui-tag ui-tag-pro";
    badge.textContent = h.pro_until ? "Pro until " + h.pro_until : "Pro";
  } else {
    badge.className = "ui-tag";
    badge.textContent = h.plan === "pro" ? "Free · Pro ended " + h.pro_until : "Free";
  }
  return badge;
}

// One household: name, plan, members, scans, note and Change plan.
function buildAdminCard(h) {
  const li = document.createElement("li");
  li.className = "ui-card admin-card";

  const top = document.createElement("div");
  top.className = "admin-card-top";
  const name = document.createElement("strong");
  name.className = "admin-card-name";
  name.textContent = h.name;
  top.append(name, planBadge(h));

  const members = makeMeta((h.member_emails || "No members") + " · " + plural(h.member_count, "member"), "ui-secondary admin-card-emails");
  const usage = makeMeta(
    "Since " + localDay(h.created_at) + " · " + plural(h.scans_this_month, "scan") + " this month" +
      (h.last_scan_at ? " · last " + localDay(h.last_scan_at) : ""),
    "ui-small");
  li.append(top, members, usage);
  if (h.plan_note) li.append(makeMeta("Note: " + h.plan_note, "ui-small"));

  const change = makeButton("Change plan", "ui-button-secondary", { planFor: h.household_id }, "Change plan for " + h.name);
  li.append(change);
  return li;
}

adminList.addEventListener("click", (event) => {
  const button = event.target.closest("[data-plan-for]");
  if (button) openPlanForm(adminHouseholds.get(button.dataset.planFor));
});

// Show "How long" only for Pro, and the date box only for "a date I pick".
function updatePlanFields() {
  const isPro = planForm.elements.plan.value === "pro";
  document.getElementById("plan-length-field").hidden = !isPro;
  planUntilField.hidden = !isPro || planLengthSelect.value !== "date";
}
planForm.addEventListener("change", updatePlanFields);

function openPlanForm(h) {
  editingPlanFor = h;
  document.getElementById("plan-dialog-for").textContent = h.name + " · " + (h.member_emails || "no members");
  planForm.elements.plan.value = h.is_pro ? "pro" : "free";
  // Pro already with an end date: keep that date. Otherwise suggest 30 days.
  if (h.is_pro && h.pro_until) {
    planLengthSelect.value = "date";
    planUntilInput.value = h.pro_until;
  } else {
    planLengthSelect.value = h.is_pro ? "none" : "30";
    planUntilInput.value = "";
  }
  planUntilInput.min = todayISO();
  planNoteInput.value = h.plan_note || "";
  planFormError.textContent = "";
  updatePlanFields();
  planDialog.showModal();
}

document.getElementById("cancel-plan-btn").addEventListener("click", () => planDialog.close());

planForm.addEventListener("submit", async (event) => {
  event.preventDefault();
  const plan = planForm.elements.plan.value;
  // The last day of Pro: none, today + N days, or the date picked.
  let until = null;
  if (plan === "pro" && planLengthSelect.value === "date") {
    until = planUntilInput.value;
    if (!until) {
      planFormError.textContent = "Pick the last day of Pro.";
      planUntilInput.focus();
      return;
    }
  } else if (plan === "pro" && planLengthSelect.value !== "none") {
    const end = parseISODate(todayISO());
    end.setDate(end.getDate() + Number(planLengthSelect.value));
    until = toISODate(end);
  }

  const saveBtn = document.getElementById("save-plan-btn");
  saveBtn.disabled = true;
  const { error } = await db.rpc("admin_set_plan", {
    target_household: editingPlanFor.household_id,
    new_plan: plan,
    new_pro_until: until,
    note: planNoteInput.value,
  });
  saveBtn.disabled = false;
  if (error) {
    planFormError.textContent = "Couldn't save: " + error.message;
    return;
  }

  const householdId = editingPlanFor.household_id;
  planDialog.close();
  await loadAdmin();
  adminSummary.textContent = "Plan saved for " + adminHouseholds.get(householdId).name + ".";
  adminList.querySelector('[data-plan-for="' + householdId + '"]')?.focus();
});

// ---------- Rename household (admins only, sql/016) ----------
const renameHouseholdBtn = document.getElementById("rename-household-btn");
const renameDialog = document.getElementById("rename-dialog");
const renameForm = document.getElementById("rename-form");
const householdNameInput = document.getElementById("household-name");
const renameFormError = document.getElementById("rename-form-error");

let householdIsSetUp = false;
let renameOpenedFrom = renameHouseholdBtn; // where focus goes back to

// Edit (set up) and Create a household (just you) both open this pop-up.
function openRenameDialog(isCreating) {
  document.getElementById("rename-dialog-heading").textContent = isCreating ? "Name your household" : "Rename household";
  document.getElementById("save-rename-btn").textContent = isCreating ? "Create household" : "Save";
  // A new household starts empty, with a suggestion as the placeholder.
  householdNameInput.value = isCreating ? "" : currentHouseholdName;
  householdNameInput.placeholder = isCreating ? "e.g. The Hamilton household" : "";
  householdNameInput.removeAttribute("aria-invalid");
  renameFormError.textContent = "";
  renameOpenedFrom = isCreating ? createHouseholdBtn : renameHouseholdBtn;
  renameDialog.showModal();
}

const createHouseholdBtn = document.getElementById("create-household-btn");
renameHouseholdBtn.addEventListener("click", () => openRenameDialog(false));
createHouseholdBtn.addEventListener("click", () => openRenameDialog(true));

document.getElementById("cancel-rename-btn").addEventListener("click", () => renameDialog.close());

renameForm.addEventListener("submit", async (event) => {
  event.preventDefault();
  const newName = householdNameInput.value.trim();
  if (!newName) {
    householdNameInput.setAttribute("aria-invalid", "true");
    renameFormError.textContent = "Enter a name for your household.";
    householdNameInput.focus();
    return;
  }

  const saveBtn = document.getElementById("save-rename-btn");
  saveBtn.disabled = true;
  renameFormError.textContent = "";
  // The database checks you're an admin and that the name is 1–40 characters.
  const { error } = await db.rpc("rename_household", { new_name: newName });
  saveBtn.disabled = false;

  if (error) {
    renameFormError.textContent = "Couldn't rename: " + error.message;
    return;
  }

  const wasCreating = !householdIsSetUp;
  renameDialog.close();
  await loadHousehold();
  if (wasCreating) {
    // Next step: invite people. Focus goes to the invite card's heading.
    inviteResult.replaceChildren(makeMeta(newName + " is ready. Now invite the people you live with.", "message"));
    document.getElementById("invite-heading").focus();
    return;
  }
  assetsStatus.classList.remove("error", "working");
  assetsStatus.textContent = "Household renamed.";
  renameOpenedFrom.focus(); // back where the person started
});

// ---------- Your own name (sql/019) ----------
let myDisplayName = "";
const myNameDialog = document.getElementById("my-name-dialog");
const myNameInput = document.getElementById("my-name");
const myNameFormError = document.getElementById("my-name-form-error");

// Just you: Edit on the top card. Set up: Edit name in Your account.
const editMyNameBtn = document.getElementById("edit-my-name-btn");
const editMyNameTopBtn = document.getElementById("edit-my-name-top-btn");
let myNameOpenedFrom = editMyNameBtn;
for (const button of [editMyNameBtn, editMyNameTopBtn]) {
  button.addEventListener("click", () => {
    myNameInput.value = myDisplayName;
    myNameFormError.textContent = "";
    // From a ⋯ menu item, go back to the ⋯ button afterwards (the menu is closed by then)
    myNameOpenedFrom = button.closest(".asset-menu")?.querySelector(".menu-toggle") ?? button;
    myNameDialog.showModal();
  });
}

document.getElementById("cancel-my-name-btn").addEventListener("click", () => myNameDialog.close());

document.getElementById("my-name-form").addEventListener("submit", async (event) => {
  event.preventDefault();
  const saveBtn = document.getElementById("save-my-name-btn");
  saveBtn.disabled = true;
  myNameFormError.textContent = "";
  // The database trims it and checks it's 40 characters or fewer.
  // Empty clears the name, so your email shows again.
  const { error } = await db.rpc("set_my_name", { new_name: myNameInput.value });
  saveBtn.disabled = false;

  if (error) {
    myNameFormError.textContent = "Couldn't save your name: " + error.message;
    return;
  }

  myNameDialog.close();
  await loadHousehold();
  assetsStatus.classList.remove("error", "working");
  assetsStatus.textContent = myNameInput.value.trim() ? "Name saved." : "Name removed.";
  myNameOpenedFrom.focus(); // back where the person started
});

// A menu button that remembers which member it's for.
function memberButton(action, member) {
  const button = document.createElement("button");
  button.type = "button";
  const who = member.display_name || member.email;
  button.dataset.action = action;
  button.dataset.userId = member.user_id;
  button.dataset.email = who; // their name if set, else their email
  return button;
}

// Show a message under the member list.
function showMemberMessage(text, isError = false) {
  memberResult.classList.toggle("error", isError);
  memberResult.textContent = text;
}

// One listener for every Make admin and Remove button.
memberList.addEventListener("click", async (event) => {
  const button = event.target.closest("button[data-action]");
  if (!button) return;
  const { action, userId, email } = button.dataset;

  if (action === "remove") {
    if (!confirm("Remove " + email + " from the household? They'll lose access to its things and records. Anything they've set to Only me goes with them.")) return;
  } else {
    if (!confirm("Make " + email + " an admin? They'll be able to remove people, including you.")) return;
  }

  button.disabled = true;
  const functionName = action === "remove" ? "remove_member" : "make_admin";
  const { error } = await db.rpc(functionName, { member_id: userId });

  if (error) {
    button.disabled = false;
    showMemberMessage(error.message, true);
    return;
  }

  showMemberMessage(action === "remove" ? email + " was removed." : email + " is now an admin.");
  await loadHousehold();
  // The button is gone now, so put focus somewhere sensible.
  membersHeading.focus();
});

// ---------- Delete account ----------
// Alone: your things, their receipt files and then your account go.
// (Receipt files can only be deleted through Storage, and only once no
// record points to them, so the order matters.)
// Sharing a household: only your account goes; the household keeps
// everything. The database refuses if you're its only admin (sql/024).
const deleteAccountDialog = document.getElementById("delete-account-dialog");
const deleteAccountConfirm = document.getElementById("delete-account-confirm");
const deleteAccountError = document.getElementById("delete-account-error");
const deleteAccountStatus = document.getElementById("delete-account-status");
const confirmDeleteAccountBtn = document.getElementById("confirm-delete-account-btn");

document.getElementById("delete-account-btn").addEventListener("click", () => {
  const alone = householdMemberCount <= 1;
  document.getElementById("delete-account-what").textContent = alone
    ? "This deletes your account and everything in Grommet: " + plural(allAssets.length, "thing") +
      (allAssets.length === 1 ? ", with its" : ", with their") + " records, receipts and reminders. This can't be undone."
    : "This deletes your account and your name. " + currentHouseholdName +
      " keeps its things, records and receipts, and records you added will say \"a former member\"." +
      (hasPrivateThings() ? " Things set to Only me are deleted, with their records and receipts." : "") +
      " This can't be undone.";
  deleteAccountConfirm.value = "";
  deleteAccountConfirm.removeAttribute("aria-invalid");
  deleteAccountError.textContent = "";
  deleteAccountStatus.textContent = "";
  confirmDeleteAccountBtn.disabled = false;
  deleteAccountDialog.showModal();
});

document.getElementById("cancel-delete-account-btn").addEventListener("click", () => deleteAccountDialog.close());
// Opened from the account ⋯ menu, which is closed by now: go back to the ⋯ button.
deleteAccountDialog.addEventListener("close", () => document.getElementById("account-menu-btn").focus());

document.getElementById("delete-account-form").addEventListener("submit", async (event) => {
  event.preventDefault();
  deleteAccountError.textContent = "";

  if (deleteAccountConfirm.value.trim().toUpperCase() !== "DELETE") {
    deleteAccountConfirm.setAttribute("aria-invalid", "true");
    deleteAccountError.textContent = "Type DELETE to confirm.";
    deleteAccountConfirm.focus();
    return;
  }
  deleteAccountConfirm.removeAttribute("aria-invalid");
  confirmDeleteAccountBtn.disabled = true;

  const problem = householdMemberCount <= 1 ? await deleteMyThingsAndReceipts() : await deletePrivateThings();
  if (problem) {
    deleteAccountStatus.textContent = "";
    deleteAccountError.textContent = problem;
    confirmDeleteAccountBtn.disabled = false;
    return;
  }

  deleteAccountStatus.textContent = "Deleting your account…";
  const { error } = await db.rpc("delete_my_account");
  if (error) {
    deleteAccountStatus.textContent = "";
    deleteAccountError.textContent = "Couldn't delete your account: " + error.message;
    confirmDeleteAccountBtn.disabled = false;
    return;
  }

  // The account is gone; forget this browser's sign-in too.
  deleteAccountDialog.close();
  clearRoute();
  await db.auth.signOut({ scope: "local" });
  showMessage("Your account was deleted. Thanks for trying Grommet.");
});

// Alone in your household: delete every thing (their records, line items
// and reminders go with them), then every receipt file in your folders.
// Returns a sentence saying what went wrong, or null if it all worked.
async function deleteMyThingsAndReceipts() {
  if (recordsFailed) return "Your records didn't load, so the receipts can't be found. Refresh the page and try again.";

  // Note the receipts first: once the records are gone, nothing says which files were yours.
  const paths = new Set(allRecords.map((record) => record.receipt_path).filter(Boolean));

  deleteAccountStatus.textContent = "Deleting your things…";
  const { error: thingsError } = await db.from("assets").delete().eq("household_id", currentHouseholdId);
  if (thingsError) return "Couldn't delete your things: " + thingsError.message;

  // Also any file in your folder that no record pointed to.
  for (const name of await receiptFileNames()) paths.add(currentHouseholdId + "/" + name);

  if (paths.size > 0) {
    deleteAccountStatus.textContent = "Deleting your receipts…";
    const { error } = await db.storage.from("receipts").remove([...paths]);
    // A storage rule that says no gives no error, so check nothing is left.
    if (error || (await receiptFileNames()).length > 0) {
      return "Your things were deleted, but your receipts couldn't be. Try again.";
    }
  }
  return null;
}

// Sharing a household: delete only the things set to "Only me", then their
// receipts. Returns a sentence saying what went wrong, or null.
async function deletePrivateThings() {
  // The database refuses this too, but by then the things would be gone.
  if (iAmOnlyAdmin) return "You're the only admin. Make someone else admin before you delete your account.";
  if (recordsFailed) return "Your records didn't load, so the receipts can't be found. Refresh the page and try again.";
  if (!hasPrivateThings()) return null;

  const privateIds = new Set(allAssets.filter((asset) => asset.private_to).map((asset) => asset.id));
  // A receipt split with a shared thing stays with the household.
  const shared = new Set(allRecords.filter((r) => !privateIds.has(r.asset_id)).map((r) => r.receipt_path));
  const paths = [...new Set(allRecords.filter((r) => privateIds.has(r.asset_id)).map((r) => r.receipt_path))]
    .filter((path) => path && !shared.has(path));

  deleteAccountStatus.textContent = "Deleting your things…";
  const { error } = await db.from("assets").delete().in("id", [...privateIds]);
  if (error) return "Couldn't delete your things: " + error.message;

  if (paths.length > 0) {
    deleteAccountStatus.textContent = "Deleting your receipts…";
    const { error: filesError } = await db.storage.from("receipts").remove(paths);
    if (filesError) return "Your things were deleted, but their receipts couldn't be. Try again.";
  }
  return null;
}

// The receipt files in your household's folder (names only).
async function receiptFileNames() {
  const { data } = await db.storage.from("receipts").list(currentHouseholdId, { limit: 1000 });
  // Storage can show a hidden placeholder file in folders; skip it.
  return (data || []).map((file) => file.name).filter((name) => !name.startsWith("."));
}

// Leave the household. You start again in a new, empty one.
leaveBtn.addEventListener("click", async () => {
  if (!confirm("Leave this household? Its things and records stay with it, and you'll start again on your own." +
      (hasPrivateThings() ? " Things set to Only me go with you." : ""))) return;

  leaveBtn.disabled = true;
  const { error } = await db.rpc("leave_household");
  leaveBtn.disabled = false;

  if (error) {
    showMemberMessage(error.message, true);
    return;
  }

  await loadHousehold();
  loadAssets();
  assetsStatus.classList.remove("error", "working");
  assetsStatus.textContent = "You left the household. You're on your own again.";
  document.getElementById("household-heading").focus();
});

// Admins: cancel every unused invite code.
resetInvitesBtn.addEventListener("click", async () => {
  if (!confirm("Cancel all unused invite codes? Anyone you've given a code to won't be able to join with it.")) return;

  resetInvitesBtn.disabled = true;
  const { data: cancelled, error } = await db.rpc("reset_invites");
  resetInvitesBtn.disabled = false;

  inviteResult.classList.toggle("error", Boolean(error));
  if (error) {
    inviteResult.textContent = error.message;
    return;
  }
  inviteResult.textContent =
    cancelled === 1 ? "Cancelled 1 unused code." : "Cancelled " + cancelled + " unused codes.";
});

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

  showInvite(code);
});

// The invite message, used by Share and Email. The link opens Grommet with
// the code filled in (see fillPendingInvite).
function inviteMessage(code) {
  const link = location.origin + location.pathname + "#join/" + code;
  return {
    subject: "Join our household on Grommet",
    text: "Join " + currentHouseholdName + " on Grommet, so we can keep track of our home, cars and other things together.\n\n" +
      "Open this link: " + link + "\n\n" +
      "Or sign in to Grommet, open Household and enter the code " + code + ".\n" +
      "The code works once and expires in 7 days.",
  };
}

// Show the code with Copy, Share (phones and some browsers) and Email.
function showInvite(code) {
  const line = document.createElement("p");
  line.className = "invite-code-line";
  const codeEl = document.createElement("strong");
  codeEl.className = "code";
  codeEl.textContent = code;
  line.append("Your code: ", codeEl);

  const buttons = document.createElement("div");
  buttons.className = "card-actions";
  buttons.append(makeCopyButton(code));

  const message = inviteMessage(code);
  // The phone's own share menu (Messages, WhatsApp, Mail…), where there is one.
  if (navigator.share) {
    const share = document.createElement("button");
    share.type = "button";
    share.className = "ui-button ui-button-secondary ui-button-small";
    share.textContent = "Share";
    share.addEventListener("click", async () => {
      try {
        await navigator.share({ title: message.subject, text: message.text });
      } catch {
        // Closing the share menu counts as an error; nothing to do.
      }
    });
    buttons.append(share);
  }
  // Opens your own email app with the invite written for you.
  const email = document.createElement("a");
  email.className = "ui-button ui-button-secondary ui-button-small";
  email.href = "mailto:?subject=" + encodeURIComponent(message.subject) + "&body=" + encodeURIComponent(message.text);
  email.textContent = "Email";
  buttons.append(email);

  inviteResult.replaceChildren(line, buttons);
}

// A small "Copy code" button. It says "Copied" for a moment afterwards.
function makeCopyButton(code) {
  const button = document.createElement("button");
  button.type = "button";
  button.className = "ui-button ui-button-secondary ui-button-small copy-code-btn";
  button.textContent = "Copy code";
  button.addEventListener("click", async () => {
    try {
      await navigator.clipboard.writeText(code);
      button.textContent = "Copied";
      setTimeout(() => { button.textContent = "Copy code"; }, 2000);
    } catch {
      // Some browsers block the clipboard; the code is still on screen.
      button.textContent = "Couldn't copy";
    }
  });
  return button;
}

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
  joinResult.textContent = "";
  await loadHousehold();
  loadAssets();
  assetsStatus.classList.remove("error", "working");
  assetsStatus.textContent = "You've joined " + currentHouseholdName + ". Your things came with you.";
  document.getElementById("household-heading").focus();
});

// Invite links look like …/#join/ABCD1234. The code is kept in this browser
// until it's filled in on the Household screen. It's in localStorage, not
// sessionStorage, because confirming a new account's email opens a new tab,
// and sessionStorage isn't shared between tabs. Codes expire after 7 days.
const INVITE_DAYS = 7;

function rememberInviteFromLink() {
  const match = location.hash.match(/^#join\/([A-Za-z0-9]{8})$/);
  if (!match) return false;
  localStorage.setItem("grommet-invite", JSON.stringify({ code: match[1].toUpperCase(), savedAt: Date.now() }));
  history.replaceState(null, "", location.pathname + location.search + "#household");
  return true;
}
rememberInviteFromLink();

// The saved code, or null if there isn't one or it's too old to work.
// Reading it also forgets it, so it's only filled in once.
function takeSavedInvite() {
  const saved = localStorage.getItem("grommet-invite");
  localStorage.removeItem("grommet-invite");
  if (!saved) return null;
  const { code, savedAt } = JSON.parse(saved);
  return Date.now() - savedAt < INVITE_DAYS * 24 * 60 * 60 * 1000 ? code : null;
}

function fillPendingInvite() {
  const code = takeSavedInvite();
  if (!code) return;
  // After confirming an email you land on Home, so go to where the code is.
  if (routeTab() !== "household" || routeAssetId() || routeExportId()) location.hash = "household";
  // This message has its own spot: the join card is hidden for people who share.
  if (document.getElementById("join-card").hidden) {
    inviteRefused.textContent = "You already share a household, so you can't join another with that invite.";
    return;
  }
  inviteCodeInput.value = code;
  joinResult.classList.remove("error");
  joinResult.textContent = "Invite code filled in. Check it, then tap Join household.";
}

// ---------- Assets ----------

const TYPE_LABELS = {
  vehicle: "Vehicle",
  home: "Home system or appliance",
  other: "Other",
  hobby: "Hobby",
  pet: "Pet",
  electronics: "Electronics",
  medical: "Health & medical",
  business: "Small business",
};

// Formats numbers the Canadian way, e.g. 84,500
const numberFormat = new Intl.NumberFormat("en-CA");

// Don't allow a vehicle year more than one year in the future.
document.getElementById("vehicle-year").max = new Date().getFullYear() + 1;

// The main name of an asset, e.g. "2019 Honda Civic" or "Furnace".
function assetTitle(asset) {
  if (asset.type === "vehicle") return asset.year + " " + asset.make + " " + asset.model;
  return asset.name;
}

// Formats money the Canadian way, e.g. $89.99
const moneyFormat = new Intl.NumberFormat("en-CA", { style: "currency", currency: "CAD" });

// Make one of the small buttons, e.g. Edit or Delete.
// style: "ui-button-primary", "ui-button-secondary" or "ui-button-danger".
// "data" becomes data-* attributes, e.g. { editId: "123" } → data-edit-id="123".
// aria-label names the thing, so a screen reader says
// "Edit 2019 Honda Civic" rather than just "Edit".
function makeButton(text, style, data, ariaLabel) {
  const button = document.createElement("button");
  button.type = "button";
  button.className = "ui-button ui-button-small " + style;
  button.textContent = text;
  Object.assign(button.dataset, data);
  button.setAttribute("aria-label", ariaLabel);
  return button;
}

// A short paragraph of grey text.
function makeMeta(text, className = "record-meta") {
  const p = document.createElement("p");
  p.className = className;
  p.textContent = text;
  return p;
}

// Things whose entries are "expenses" rather than maintenance "records".
const EXPENSE_TYPES = ["hobby", "pet", "medical", "business"];

function hasExpenses(asset) {
  return Boolean(asset) && EXPENSE_TYPES.includes(asset.type);
}

// What one entry is called for this thing: "expense" or "record".
function recordWord(asset) {
  return hasExpenses(asset) ? "expense" : "record";
}

// Pets and people are living, so the app talks about them as "who", not "what".
const LIVING_TYPES = ["pet", "medical"];
function isLiving(asset) {
  return Boolean(asset) && LIVING_TYPES.includes(asset.type);
}

// What the add/edit pop-up calls each category: "pet", "person", "business" or "thing".
function categoryNoun(type) {
  return { pet: "pet", medical: "person", business: "business" }[type] || "thing";
}

// "Record" or "Expense", with a capital.
function RecordWord(asset) {
  const word = recordWord(asset);
  return word.charAt(0).toUpperCase() + word.slice(1);
}

// The detail lines shown under an asset's name.
function assetDetails(asset) {
  if (asset.type === "vehicle") {
    return asset.mileage_km !== null ? [numberFormat.format(asset.mileage_km) + " km"] : [];
  }
  if (asset.type === "home") {
    // e.g. "Basement · Lennox · EL296V · Warranty until 2030-06-30"
    const parts = [asset.location, asset.brand, asset.model,
      asset.warranty_until && "Warranty until " + asset.warranty_until].filter(Boolean);
    return parts.length ? [parts.join(" · ")] : [];
  }
  if (asset.type === "pet") {
    // e.g. "Dog · Labrador · Born 2021-04-02 (4 years old)"
    const parts = [asset.species, bornText(asset.born_on)].filter(Boolean);
    return parts.length ? [parts.join(" · ")] : [];
  }
  if (asset.type === "medical") {
    // e.g. "Born 1985-03-14 (41 years old)"
    return asset.born_on ? [bornText(asset.born_on)] : [];
  }
  if (asset.type === "electronics") {
    // e.g. "Apple MacBook Air · Warranty until 2027-06-30"
    const parts = [[asset.brand, asset.model].filter(Boolean).join(" "),
      asset.warranty_until && "Warranty until " + asset.warranty_until].filter(Boolean);
    return parts.length ? [parts.join(" · ")] : [];
  }
  if (asset.type === "business") {
    // e.g. "GST/HST 12345 6789 RT0001 · Year-end December"
    const parts = [asset.gst_number && "GST/HST " + asset.gst_number,
      asset.year_end_month && "Year-end " + monthName(asset.year_end_month)].filter(Boolean);
    return parts.length ? [parts.join(" · ")] : [];
  }
  return asset.notes ? [asset.notes] : [];
}

// 12 → "December"
function monthName(month) {
  return new Intl.DateTimeFormat("en-CA", { month: "long" }).format(new Date(2000, month - 1, 1));
}

// "Born 2021-04-02 (4 years old)", or "" with no birth date.
function bornText(bornOn) {
  if (!bornOn) return "";
  const age = ageText(bornOn);
  return "Born " + bornOn + (age ? " (" + age + ")" : "");
}

// Age from a YYYY-MM-DD birth date, counted to today:
// "4 years old", "1 year old", "8 months old", "Under a month old".
// "" for a date in the future.
function ageText(bornOn) {
  const [bornYear, bornMonth, bornDay] = bornOn.split("-").map(Number);
  const [year, month, day] = todayISO().split("-").map(Number);
  // Whole months between the two dates; one less if this month's
  // birthday day hasn't come yet.
  let months = (year - bornYear) * 12 + (month - bornMonth);
  if (day < bornDay) months -= 1;
  if (months < 0) return "";
  if (months < 1) return "Under a month old";
  if (months < 12) return months + (months === 1 ? " month old" : " months old");
  const years = Math.floor(months / 12);
  return years + (years === 1 ? " year old" : " years old");
}

// A record counts toward Spent unless it's been left out of totals
// (e.g. buying the car itself, when you only want to track upkeep).
function countsInTotals(record) {
  return !record.exclude_from_totals;
}

// e.g. "$89.99 · Canadian Tire · 84,500 km" (the date is shown separately)
function recordMeta(record) {
  const parts = [];
  if (record.cost !== null) {
    parts.push(moneyFormat.format(record.cost) + (countsInTotals(record) ? "" : " (not in totals)"));
  }
  if (record.shop) parts.push(record.shop);
  if (record.location) parts.push(record.location);
  if (record.mileage_km !== null) parts.push(numberFormat.format(record.mileage_km) + " km");
  return parts.join(" · ");
}

// One record as a row you can open: title, date, and cost on the right.
// Opening it shows the line items, notes and buttons.
//   showAsset: true on History (names the thing, links to it, read-only);
//              false on an asset page (adds Edit and Delete)
// <details> is the browser's built-in open/close box: it works with the
// keyboard and tells screen readers whether it's open, with no extra code.
function buildRecordRow(record, showAsset) {
  const asset = assetsById.get(record.asset_id);
  const li = document.createElement("li");
  const details = document.createElement("details");
  details.className = "record-row";
  details.dataset.recordId = record.id;   // so a link can open this record

  const summary = document.createElement("summary");
  summary.className = "ui-row";

  const text = document.createElement("span");
  text.className = "ui-row-text";
  const title = document.createElement("span");
  title.className = "ui-row-title";
  title.textContent = record.description;
  // Records from a CARFAX report say so with a small grey tag after the name.
  if (record.from_carfax) {
    const tag = document.createElement("span");
    tag.className = "ui-tag ui-tag-carfax";
    tag.textContent = "CARFAX";
    title.append(" ", tag);
  }
  // Health records on History and Home: the person's name in a pink tag.
  if (showAsset && asset.type === "medical") {
    const tag = document.createElement("span");
    tag.className = "ui-tag ui-tag-person";
    const hidden = document.createElement("span");
    hidden.className = "visually-hidden";
    hidden.textContent = "for ";
    tag.append(hidden, assetTitle(asset));
    title.append(" ", tag);
  }
  const subtitle = document.createElement("span");
  subtitle.className = "ui-row-subtitle";
  // <time> tells browsers and screen readers this is a date.
  const date = document.createElement("time");
  date.dateTime = record.done_on;
  date.textContent = record.done_on;
  subtitle.append(date);
  // On History and Home, a health record names its person in a tag
  // instead of in the grey line.
  const personTag = showAsset && asset.type === "medical";
  // The km right after the date, so it's seen without opening the record.
  if (record.mileage_km !== null && record.mileage_km !== undefined) {
    subtitle.append(" · " + numberFormat.format(record.mileage_km) + " km");
  }
  if (showAsset && !personTag) subtitle.append(" · " + assetTitle(asset));
  if (record.shop) subtitle.append(" · " + record.shop);
  if (record.location) subtitle.append(" · " + record.location);
  text.append(title, subtitle);

  summary.append(makeRecordTile(record, asset), text);
  if (record.cost !== null) {
    const cost = document.createElement("span");
    cost.className = "record-cost";
    cost.textContent = moneyFormat.format(record.cost);
    if (!countsInTotals(record)) {
      const note = document.createElement("span");
      note.className = "record-cost-note";
      note.textContent = "Not in totals";
      cost.append(note);
    }
    summary.append(cost);
  }
  summary.append(makeIcon('<path d="m9 6 6 6-6 6"/>', 18));
  summary.lastChild.classList.add("ui-chevron", "record-chevron");
  details.append(summary);

  // What shows when it's open.
  const body = document.createElement("div");
  body.className = "record-body";

  // Line items, e.g. "Oil filter … $9.65".
  const items = record.record_line_items || [];
  if (items.length > 0) {
    const itemList = document.createElement("ul");
    itemList.className = "record-line-items";
    itemList.setAttribute("aria-label", "Line items");
    for (const item of items) {
      const itemLi = document.createElement("li");
      const name = document.createElement("span");
      name.textContent = item.description;
      // The part number, if any, in small grey text under the name.
      if (item.item_code) {
        const code = document.createElement("span");
        code.className = "line-item-code-text";
        code.textContent = item.item_code;
        name.append(code);
      }
      itemLi.append(name);
      if (item.cost !== null) {
        const cost = document.createElement("span");
        cost.textContent = moneyFormat.format(item.cost);
        itemLi.append(cost);
      }
      itemList.append(itemLi);
    }
    body.append(itemList);

    // Long receipts: only the first few items until "Show all N items".
    if (items.length > ITEMS_SHOWN_AT_FIRST) {
      const hiddenItems = [...itemList.children].slice(ITEMS_SHOWN_AT_FIRST);
      for (const itemLi of hiddenItems) itemLi.hidden = true;
      const more = document.createElement("button");
      more.type = "button";
      more.className = "ui-link-button record-show-more";
      more.textContent = "Show all " + items.length + " items";
      more.addEventListener("click", () => {
        for (const itemLi of hiddenItems) itemLi.hidden = false;
        // Keyboard and screen reader users land on the first item that was hidden.
        hiddenItems[0].tabIndex = -1;
        hiddenItems[0].focus();
        more.remove();
      });
      body.append(more);
    }
  }

  // A business expense's tax, e.g. "Tax paid: GST/HST $5.00 · QST $9.98".
  if (asset.type === "business" && taxText(record)) body.append(makeMeta("Tax paid: " + taxText(record), "ui-secondary"));

  if (record.notes) {
    const notes = makeMeta(record.notes, "ui-secondary record-notes");
    body.append(notes);
    // Long notes stop after 3 lines, with "Show more" to read the rest.
    if (record.notes.length > NOTES_SHORT_LENGTH) {
      notes.classList.add("clamped");
      notes.id = "notes-" + record.id;
      const toggle = document.createElement("button");
      toggle.type = "button";
      toggle.className = "ui-link-button record-show-more";
      toggle.textContent = "Show more";
      toggle.setAttribute("aria-expanded", "false");
      toggle.setAttribute("aria-controls", notes.id);
      toggle.addEventListener("click", () => {
        const open = notes.classList.toggle("clamped") === false;
        toggle.textContent = open ? "Show less" : "Show more";
        toggle.setAttribute("aria-expanded", String(open));
      });
      body.append(toggle);
    }
  }

  // Who added it: "Scanned by Bek" (from a receipt) or "Added by you".
  if (record.created_by) {
    const who = memberNames.get(record.created_by) || "a former member";
    body.append(makeMeta((record.receipt_path ? "Scanned by " : "Added by ") + who, "ui-secondary record-added-by"));
  }

  const label = record.description + " on " + record.done_on;
  const actions = document.createElement("div");
  actions.className = "record-actions";

  // Records saved from a receipt can show it (on both lists).
  if (record.receipt_path) {
    actions.append(
      makeButton("View receipt", "ui-button-secondary", { viewReceiptFor: record.id },
        "View receipt: " + label + " (opens in a new tab)")
    );
  }

  if (showAsset) {
    // History is read-only: changes happen on the thing's page.
    const link = document.createElement("a");
    link.className = "ui-link";
    link.href = "#asset/" + asset.id;
    link.textContent = "Open " + assetTitle(asset);
    actions.append(link);
  } else {
    actions.append(
      makeButton("Edit", "ui-button-secondary", { editRecordId: record.id }, "Edit record: " + label),
      makeButton("Delete", "ui-button-danger", { deleteRecordId: record.id }, "Delete record: " + label)
    );
  }
  body.append(actions);

  details.append(body);
  li.append(details);
  return li;
}

// An opened record shows this many line items before "Show all N items",
// and notes longer than this many characters stop after 3 lines.
const ITEMS_SHOWN_AT_FIRST = 5;
const NOTES_SHORT_LENGTH = 160;

// A grouped list of record rows, newest first.
function buildRecordRows(records, showAsset) {
  const list = document.createElement("ul");
  list.className = "ui-list";
  list.append(...records.map((record) => buildRecordRow(record, showAsset)));
  return list;
}

// The History tab: records grouped by month, e.g. "December 2026".
function buildHistory(records) {
  if (records === null) return makeMeta("History couldn't load. Try refreshing the page.");
  if (records.length === 0) return makeEmptyCard("No records yet. Scan a receipt or add a record from a thing's page.");

  const monthFormat = new Intl.DateTimeFormat("en-CA", { month: "long", year: "numeric" });
  const groups = new Map(); // "2026-12" → records in that month
  for (const record of records) {
    const month = record.done_on.slice(0, 7);
    if (!groups.has(month)) groups.set(month, []);
    groups.get(month).push(record);
  }

  const sections = [];
  for (const [month, monthRecords] of groups) {
    const section = document.createElement("section");
    const heading = document.createElement("h3");
    heading.className = "month-heading";
    heading.textContent = monthFormat.format(parseISODate(month + "-01"));
    section.append(heading, buildRecordRows(monthRecords, true));
    sections.push(section);
  }
  const wrapper = document.createElement("div");
  wrapper.className = "history-months";
  wrapper.append(...sections);
  return wrapper;
}

// Small line icons for the ⋯ menu (24×24, drawn with makeIcon).
const MENU_ICONS = {
  more: '<circle cx="5" cy="12" r="1.3" fill="currentColor"/><circle cx="12" cy="12" r="1.3" fill="currentColor"/>' +
    '<circle cx="19" cy="12" r="1.3" fill="currentColor"/>',
  edit: '<path d="M4 20h4L19 9l-4-4L4 16Z"/><path d="m13.5 6.5 4 4"/>',
  add: '<path d="M12 5v14M5 12h14"/>',
  export: '<path d="M12 4v11"/><path d="m7 10 5 5 5-5"/><path d="M5 20h14"/>',
  delete: '<path d="M4 7h16"/><path d="M9 7V4.5h6V7"/><path d="M6.5 7 7.5 20h9l1-13"/><path d="M10 11v5.5M14 11v5.5"/>',
  // A shield with a tick
  admin: '<path d="M12 3 5 6v5c0 4.5 3 8 7 10 4-2 7-5.5 7-10V6Z"/><path d="m9 12 2 2 4-4"/>',
  // A page with lines (a report)
  report: '<path d="M6 3h9l4 4v14H6Z"/><path d="M14 3v5h5"/><path d="M9 12h7M9 16h7"/>',
  // A clipboard with a tick (a vehicle history report, e.g. CARFAX)
  carfax: '<rect x="5" y="4.5" width="14" height="16.5" rx="2"/><path d="M9 4.5V3h6v1.5"/><path d="m8.5 13 2.5 2.5 4.5-5"/>',
  // A person with a minus
  remove: '<circle cx="9" cy="8" r="3.5"/><path d="M3 20c0-3.5 2.7-6 6-6s6 2.5 6 6"/><path d="M16 11h5"/>',
};

// The top of an asset's page: "Scan a receipt" (main button), then a ⋯ button
// with Add manually (type the record in yourself), Edit, Export and Delete.
// Scanning here works like on Home, so people don't have to go back to Home.
function assetActionButtons(asset) {
  const name = assetTitle(asset);
  const scan = makeButton("Scan a receipt", "ui-button-primary", { scanReceipt: asset.id }, "Scan a receipt for " + name);
  scan.classList.remove("ui-button-small");
  // Same scan icon as Home's button
  scan.prepend(makeIcon('<path d="M4 8V6a2 2 0 0 1 2-2h2M16 4h2a2 2 0 0 1 2 2v2M20 16v2a2 2 0 0 1-2 2h-2M8 20H6a2 2 0 0 1-2-2v-2"/><circle cx="12" cy="12" r="3"/>', 20));
  scan.disabled = scanIsBusy; // still busy from a scan started earlier
  return [scan, makeAssetMenu(asset)];
}

// One row in the ⋯ menu: an icon and a word.
function makeMenuItem(element, icon, text) {
  element.setAttribute("role", "menuitem");
  element.className = "menu-item";
  element.tabIndex = -1; // reached with the arrow keys, not Tab
  const label = document.createElement("span");
  label.textContent = text;
  element.append(makeIcon(MENU_ICONS[icon], 20), label);
  return element;
}

// A ⋯ button and its (closed) menu of items from makeMenuItem.
function makeMenu(toggleLabel, menuLabel, items) {
  const wrapper = document.createElement("div");
  wrapper.className = "asset-menu";

  const toggle = document.createElement("button");
  toggle.type = "button";
  toggle.className = "ui-button ui-button-secondary menu-toggle";
  toggle.setAttribute("aria-label", toggleLabel);
  toggle.setAttribute("aria-haspopup", "menu");
  toggle.setAttribute("aria-expanded", "false");
  toggle.append(makeIcon(MENU_ICONS.more, 22));

  const menu = document.createElement("div");
  menu.className = "menu";
  menu.setAttribute("role", "menu");
  menu.setAttribute("aria-label", menuLabel);
  menu.hidden = true;
  menu.append(...items);

  wrapper.append(toggle, menu);
  return wrapper;
}

function makeAssetMenu(asset) {
  const name = assetTitle(asset);
  const addManually = document.createElement("button");
  addManually.type = "button";
  addManually.dataset.addRecordFor = asset.id;
  const edit = document.createElement("button");
  edit.type = "button";
  edit.dataset.editId = asset.id;
  // "Export" goes to a new page (the print-friendly history), so it's a link.
  const exportLink = document.createElement("a");
  exportLink.href = "#export/" + asset.id;
  const del = document.createElement("button");
  del.type = "button";
  del.dataset.deleteId = asset.id;
  const items = [makeMenuItem(addManually, "add", "Add manually")];
  // Vehicles: bring in the history from a CARFAX report.
  if (asset.type === "vehicle") {
    const carfax = document.createElement("button");
    carfax.type = "button";
    carfax.dataset.importCarfax = asset.id;
    items.push(makeMenuItem(carfax, "carfax", "Import CARFAX report"));
  }
  items.push(
    makeMenuItem(edit, "edit", "Edit"),
    makeMenuItem(exportLink, "export", "Export"),
    // "Remove" for pets and people, "Delete" for objects.
    makeMenuItem(del, "delete", isLiving(asset) ? "Remove" : "Delete"),
  );
  del.classList.add("menu-item-danger");

  const wrapper = makeMenu("More actions for " + name, "Actions for " + name, items);
  wrapper.querySelector(".menu-toggle").dataset.menuFor = asset.id;
  return wrapper;
}

// ---------- Opening and closing the ⋯ menu ----------
// Keyboard: Enter, Space or ↓ opens it on the first item; ↑ opens it
// on the last. Inside it, ↑ ↓ Home End move, Escape closes and goes
// back to ⋯, Tab closes. A click anywhere else closes it too.
// Items hidden by CSS (like "Add manually" on wider screens) are skipped.
function menuItems(menu) {
  return [...menu.querySelectorAll('[role="menuitem"]')]
    .filter((item) => getComputedStyle(item).display !== "none");
}

function openMenu(toggle, focusLast = false) {
  const menu = toggle.nextElementSibling;
  menu.hidden = false;
  toggle.setAttribute("aria-expanded", "true");
  const items = menuItems(menu);
  (focusLast ? items.at(-1) : items[0]).focus();
}

function closeMenu(toggle, returnFocus = false) {
  toggle.nextElementSibling.hidden = true;
  toggle.setAttribute("aria-expanded", "false");
  if (returnFocus) toggle.focus();
}

function closeAllMenus() {
  for (const toggle of document.querySelectorAll('.menu-toggle[aria-expanded="true"]')) closeMenu(toggle);
}

document.addEventListener("click", (event) => {
  const toggle = event.target.closest(".menu-toggle");
  if (toggle) {
    const isOpen = toggle.getAttribute("aria-expanded") === "true";
    closeAllMenus();
    if (!isOpen) openMenu(toggle);
    return;
  }
  // Choosing an item, or clicking anywhere else, closes the menu.
  closeAllMenus();
});

document.addEventListener("keydown", (event) => {
  const toggle = event.target.closest(".menu-toggle");
  if (toggle && (event.key === "ArrowDown" || event.key === "ArrowUp")) {
    event.preventDefault();
    openMenu(toggle, event.key === "ArrowUp");
    return;
  }

  const menu = event.target.closest('[role="menu"]');
  if (!menu) return;
  const menuToggle = menu.previousElementSibling;
  const items = menuItems(menu);
  const index = items.indexOf(document.activeElement);
  if (event.key === "ArrowDown") items[(index + 1) % items.length].focus();
  else if (event.key === "ArrowUp") items[(index - 1 + items.length) % items.length].focus();
  else if (event.key === "Home") items[0].focus();
  else if (event.key === "End") items.at(-1).focus();
  else if (event.key === "Escape") closeMenu(menuToggle, true);
  else if (event.key === "Tab") { closeMenu(menuToggle); return; }
  else return;
  event.preventDefault();
});

// Whole dollars for the "Spent" number, e.g. $1,486
const wholeDollarFormat = new Intl.NumberFormat("en-CA", { style: "currency", currency: "CAD", maximumFractionDigits: 0 });

// The three numbers at the top of an asset's page.
function buildAssetStats(asset) {
  const records = recordsFor(asset.id);
  const spent = records === null ? "—"
    : wholeDollarFormat.format(records.filter(countsInTotals)
      .reduce((sum, r) => sum + (r.cost !== null ? Number(r.cost) : 0), 0));
  const count = records === null ? "—" : numberFormat.format(records.length);

  // The soonest reminder for this asset, if any.
  const next = remindersFailed ? null
    : remindersWithTiming().find((entry) => entry.reminder.asset_id === asset.id);

  const stats = [
    { value: spent, label: "Spent", note: "All time" },
    { value: count, label: RecordWord(asset) + "s", note: "On file" },
    next
      ? { value: dueBadgeText(next), label: "Next reminder", note: next.reminder.title }
      : { value: "—", label: "Next reminder", note: "None set" },
  ];

  return buildStatItems(stats);
}

// Turns { value, label, note } numbers into the white stat cards used on
// an asset's page and on Home. They go inside a description list (<dl>):
// each label (<dt>) with its value (<dd>).
// A stat with href is a link: its label is the link, and CSS stretches
// the link over the whole card so a tap anywhere on it works.
//   focusId: the heading to land on after the link opens its page
//   alert: true draws the card in red (e.g. Overdue above 0)
function buildStatItems(stats) {
  return stats.map(({ value, label, note, href, focusId, alert }) => {
    const div = document.createElement("div");
    div.className = "asset-stat";
    if (alert) div.classList.add("asset-stat-alert");
    const dt = document.createElement("dt");
    if (href) {
      const link = document.createElement("a");
      link.className = "asset-stat-link";
      link.href = href;
      link.textContent = label;
      if (focusId) link.addEventListener("click", () => { focusAfterRoute = focusId; });
      dt.append(link);
    } else {
      dt.textContent = label;
    }
    const dd = document.createElement("dd");
    dd.className = "asset-stat-value";
    // Long values such as a date shrink a little, so they stay on one line.
    if (String(value).length > 8) dd.classList.add("asset-stat-value-long");
    dd.textContent = value;
    const noteDd = document.createElement("dd");
    noteDd.className = "ui-small";
    noteDd.textContent = note;
    div.append(dt, dd, noteDd);
    return div;
  });
}

// ---------- Data ----------
// What we last loaded from Supabase. Both views are drawn from this.
let allAssets = [];
let allRecords = [];        // newest first
let recordsFailed = false;  // true if the records couldn't load
let allReminders = [];
let remindersFailed = false; // true if the reminders couldn't load

// Look things up by id (used by the Edit and Delete buttons).
const assetsById = new Map();
const recordsById = new Map();
const remindersById = new Map();

// One asset's records (newest first), or null if they couldn't load.
function recordsFor(assetId) {
  if (recordsFailed) return null;
  return allRecords.filter((record) => record.asset_id === assetId);
}

// Which asset the form is editing. null means we're adding a new one.
let editingAssetId = null;

// Get this household's assets and records, then redraw the page.
async function loadAssets() {
  // Clear any old loading error before trying again.
  if (assetsStatus.classList.contains("error")) {
    assetsStatus.classList.remove("error", "working");
    assetsStatus.textContent = "";
  }

  const { data: assets, error } = await db
    .from("assets")
    .select("*")
    .order("created_at");

  if (error) {
    assetsStatus.classList.remove("working");
    assetsStatus.classList.add("error");
    assetsStatus.textContent = "Couldn't load your things: " + error.message;
    return;
  }

  // Get all of the household's records, newest first.
  const { data: records, error: recordsError } = await db
    .from("maintenance_records")
    .select("*, record_line_items(*)") // each record with its line items
    .order("done_on", { ascending: false })
    .order("created_at", { ascending: false })
    .order("position", { referencedTable: "record_line_items" });

  // If the records fail, we still show the assets, with a note
  // that their history couldn't load.
  if (recordsError) {
    assetsStatus.classList.remove("working");
    assetsStatus.classList.add("error");
    assetsStatus.textContent = "Couldn't load maintenance records: " + recordsError.message;
  }

  // And the household's reminders.
  const { data: reminders, error: remindersError } = await db
    .from("reminders")
    .select("*")
    .order("created_at");

  if (remindersError) {
    assetsStatus.classList.remove("working");
    assetsStatus.classList.add("error");
    assetsStatus.textContent = "Couldn't load reminders: " + remindersError.message;
  }

  allAssets = assets;
  allRecords = records || [];
  recordsFailed = Boolean(recordsError);
  allReminders = reminders || [];
  remindersFailed = Boolean(remindersError);

  assetsById.clear();
  for (const asset of allAssets) assetsById.set(asset.id, asset);
  recordsById.clear();
  for (const record of allRecords) recordsById.set(record.id, record);
  remindersById.clear();
  for (const reminder of allReminders) remindersById.set(reminder.id, reminder);

  renderView(false);
}

// ---------- Views: the four tabs, Household, asset page and export ----------
// The address decides which view shows:
//   index.html              → Home
//   index.html#things       → Things (every asset)
//   index.html#history      → History (household timeline)
//   index.html#reminders    → Reminders (all of them)
//   index.html#household    → Household (from the household button)
//   index.html#admin        → Grommet admin (only for the people who run Grommet)
//   index.html#asset/<id>   → that asset's page
//   index.html#export/<id>  → print-friendly history
// Using the address means the browser's Back button works, and any
// screen can be bookmarked or refreshed.

const homeView = document.getElementById("home-view");
const thingsView = document.getElementById("things-view");
const historyView = document.getElementById("history-view");
const remindersView = document.getElementById("reminders-view");
const insightsView = document.getElementById("insights-view");
const householdView = document.getElementById("household-view");
const adminView = document.getElementById("admin-view");
const assetView = document.getElementById("asset-view");

// Each screen: its view, the heading that gets focus when you open it,
// and its browser-tab title. The first five are the tabs.
const TABS = {
  home: { view: homeView, heading: "home-heading", title: "Grommet" },
  things: { view: thingsView, heading: "assets-heading", title: "Things · Grommet" },
  history: { view: historyView, heading: "household-timeline-heading", title: "History · Grommet" },
  reminders: { view: remindersView, heading: "reminders-heading", title: "Reminders · Grommet" },
  insights: { view: insightsView, heading: "insights-heading", title: "Insights · Grommet" },
  household: { view: householdView, heading: "household-heading", title: "Household · Grommet" },
  admin: { view: adminView, heading: "admin-heading", title: "Admin · Grommet" },
};

// Names for "Back to …" on Household's back button
const BACK_NAMES = { home: "Home", things: "Things", history: "History", reminders: "Reminders", insights: "Insights" };

// Which tab the address asks for. Anything unknown means Home.
function routeTab() {
  const name = location.hash.slice(1);
  return TABS[name] ? name : "home";
}
const assetPageType = document.getElementById("asset-page-type");
const assetPageTitle = document.getElementById("asset-page-title");
const assetPageActions = document.getElementById("asset-page-actions");
const assetTimeline = document.getElementById("asset-timeline");
const householdTimeline = document.getElementById("household-timeline");

// The asset id in the address, or null on the home view.
function routeAssetId() {
  const match = location.hash.match(/^#asset\/(.+)$/);
  return match ? match[1] : null;
}

// The asset id in an export address (#export/<id>), or null.
function routeExportId() {
  const match = location.hash.match(/^#export\/(.+)$/);
  return match ? match[1] : null;
}

// Go back to the home view without adding a Back-button step.
function clearRoute() {
  history.replaceState(null, "", location.pathname + location.search);
}

// Draw the tabs: Home, the Things cards, History and Reminders.
// They're cheap to draw, so we redraw all of them every time.
function renderTabs() {
  renderHome();
  renderReminders();

  renderThings();

  renderHistory();

  renderInsights();
}

// ---------- Search (History and Things) ----------
// Everything is already loaded in the page, so search just filters it.

// Lowercase, without accents, so "cafe" finds "Café".
function simplify(text) {
  return String(text ?? "").normalize("NFD").replace(/\p{Diacritic}/gu, "").toLowerCase();
}

// True if every word typed appears somewhere in the given texts,
// e.g. "oil subaru" or "canadian tire filter".
function matchesSearch(texts, query) {
  const words = simplify(query).split(/\s+/).filter(Boolean);
  const haystack = simplify(texts.join(" "));
  return words.every((word) => haystack.includes(word));
}

// What a record search looks in: what was done, shop, notes,
// and each line item's name and part number.
function recordSearchTexts(record) {
  const items = record.record_line_items || [];
  return [record.description, record.shop, record.location, record.notes,
    ...items.flatMap((item) => [item.description, item.item_code])];
}

// What a thing search looks in: its name and the details on its card.
function assetSearchTexts(asset) {
  return [assetTitle(asset), TYPE_LABELS[asset.type], asset.type === "medical" ? "medical health" : null, asset.location, asset.brand, asset.model, asset.notes,
    asset.species, asset.serial_number, asset.gst_number];
}

// Tell screen readers how many matched (the list itself changes silently).
function announceSearch(statusEl, query, count, noun) {
  statusEl.textContent = query.trim() ? plural(count, noun) + " found" : "";
}

const historySearch = document.getElementById("history-search");
const thingsSearch = document.getElementById("things-search");

historySearch.addEventListener("input", renderHistory);
thingsSearch.addEventListener("input", () => renderThings(routeAssetId()));

// Draw the History tab, filtered by its search box.
function renderHistory() {
  // Only show records whose asset we know about.
  const records = recordsFailed ? null : allRecords.filter((r) => assetsById.has(r.asset_id));
  document.getElementById("history-search-field").hidden = !records || records.length === 0;

  const query = historySearch.value;
  if (!records || !query.trim()) {
    announceSearch(document.getElementById("history-search-status"), "", 0, "record");
    householdTimeline.replaceChildren(buildHistory(records));
    return;
  }
  const found = records.filter((r) => matchesSearch(recordSearchTexts(r), query));
  announceSearch(document.getElementById("history-search-status"), query, found.length, "record");
  householdTimeline.replaceChildren(found.length > 0
    ? buildHistory(found)
    : makeEmptyCard("No records match \u201c" + query.trim() + "\u201d."));
}

// Draw the Things tab: a card for every thing.
// openAssetId: the thing whose page is open beside the list (wide screens).
function renderThings(openAssetId = null) {
  const records = recordsFailed ? null : allRecords.filter((r) => assetsById.has(r.asset_id));
  document.getElementById("things-count").textContent =
    plural(allAssets.length, "thing") + (records ? " · " + plural(records.length, "record") : "");

  assetsEmpty.hidden = allAssets.length > 0;
  document.getElementById("things-search-field").hidden = allAssets.length === 0;
  if (allAssets.length === 0) {
    assetList.replaceChildren();
    return;
  }

  // Only the things that match the search box, if anything is typed.
  const query = thingsSearch.value;
  const shown = query.trim()
    ? allAssets.filter((asset) => matchesSearch(assetSearchTexts(asset), query))
    : allAssets;
  announceSearch(document.getElementById("things-search-status"), query, shown.length, "thing");
  if (shown.length === 0) {
    assetList.replaceChildren(makeEmptyCard("No things match \u201c" + query.trim() + "\u201d."));
    return;
  }

  const grid = document.createElement("ul");
  grid.className = "ui-thing-grid";
  grid.append(...shown.map(buildThingCard));
  // Mark the open one, so it's highlighted and screen readers say "current page".
  const open = grid.querySelector('a[href="#asset/' + openAssetId + '"]');
  if (open) open.setAttribute("aria-current", "page");
  assetList.replaceChildren(grid);
}

// Draw one asset's page.
function renderAssetPage(asset) {
  if (showAllRecordsFor !== asset.id) showAllRecordsFor = null; // a different thing starts short again
  // Opening a record that's past the first few: show them all, so it's there.
  const wanted = recordsById.get(openRecordAfterRoute);
  if (wanted && wanted.asset_id === asset.id &&
      (recordsFor(asset.id) || []).indexOf(wanted) >= RECORDS_SHOWN_AT_FIRST) {
    showAllRecordsFor = asset.id;
  }
  // e.g. "Vehicle · 84,500 km" or "Home system or appliance · Basement"
  assetPageType.textContent = [TYPE_LABELS[asset.type], ...assetDetails(asset)].join(" · ");
  const privateTag = makePrivateTag(asset);
  if (privateTag) assetPageType.append(" ", privateTag);
  assetPageTitle.textContent = assetTitle(asset);
  document.getElementById("asset-timeline-heading").textContent =
    hasExpenses(asset) ? "Expenses" : "Service history";
  const tile = makeTile(asset);
  tile.classList.add("ui-tile-large");
  tile.firstChild.setAttribute("width", 34);
  tile.firstChild.setAttribute("height", 34);
  document.getElementById("asset-page-tile").replaceChildren(tile);
  assetPageActions.replaceChildren(...assetActionButtons(asset));
  document.getElementById("asset-page-stats").replaceChildren(...buildAssetStats(asset));

  const records = recordsFor(asset.id);
  renderTaxPaid(asset, records);
  if (records === null) assetTimeline.replaceChildren(makeMeta("History couldn't load. Try refreshing the page."));
  else if (records.length === 0) assetTimeline.replaceChildren(makeEmptyCard("No " + recordWord(asset) + "s yet. Scan a receipt, or use ⋯ to add one manually."));
  else assetTimeline.replaceChildren(...buildAssetTimeline(asset, records));

  // On wide screens the Things list stays beside this page.
  renderThings(asset.id);
  addReminderBtn.setAttribute("aria-label", "Add reminder for " + assetTitle(asset));
  assetReminders.replaceChildren(buildAssetReminders(asset));
}

// A thing's history shows only the newest few records at first, so the
// page doesn't turn into a long scroll. "Show all" opens the rest, and
// stays open for that thing while you edit its records, until you open
// another thing.
const RECORDS_SHOWN_AT_FIRST = 5;
let showAllRecordsFor = null;

function buildAssetTimeline(asset, records) {
  if (records.length <= RECORDS_SHOWN_AT_FIRST || showAllRecordsFor === asset.id) {
    return [buildRecordRows(records, false)];
  }
  const list = buildRecordRows(records.slice(0, RECORDS_SHOWN_AT_FIRST), false);
  const more = document.createElement("button");
  more.type = "button";
  more.className = "ui-button ui-button-secondary ui-button-small show-all-records";
  more.textContent = "Show all " + plural(records.length, recordWord(asset));
  more.addEventListener("click", () => {
    showAllRecordsFor = asset.id;
    assetTimeline.replaceChildren(...buildAssetTimeline(asset, records));
    // Keyboard and screen reader users land on the first record that was hidden.
    assetTimeline.querySelectorAll("summary")[RECORDS_SHOWN_AT_FIRST]?.focus();
  });
  return [list, more];
}

// Set by a link that should land on part of the next page (see hashchange).
let focusAfterRoute = null;
// Set by a link to one record (e.g. Insights' Biggest costs): its thing's
// page opens with that record opened, scrolled to and focused.
let openRecordAfterRoute = null;

// Show the view the address asks for.
// moveFocus: true when the person just navigated, so keyboard and
// screen reader users land on the new page's heading.
function renderView(moveFocus) {
  const asset = assetsById.get(routeAssetId());
  const exportAsset = assetsById.get(routeExportId());
  const tab = routeTab();
  const onTab = !asset && !exportAsset;

  for (const [name, { view }] of Object.entries(TABS)) view.hidden = !(onTab && name === tab);
  assetView.hidden = !asset;
  exportView.hidden = !exportAsset;
  // Hides the tab bar, header extras and Sign out on the export page.
  document.body.classList.toggle("exporting", Boolean(exportAsset));
  // Wide screens show the Things list beside an asset's page.
  document.body.classList.toggle("asset-open", Boolean(asset));

  // Light up the current tab. An asset page belongs to Things;
  // Household lights up the household button instead.
  const activeTab = asset ? "things" : tab;
  for (const link of tabbar.querySelectorAll("[data-tab]")) {
    if (link.dataset.tab === activeTab) link.setAttribute("aria-current", "page");
    else link.removeAttribute("aria-current");
  }
  if (onTab && tab === "household") householdPill.setAttribute("aria-current", "page");
  else householdPill.removeAttribute("aria-current");

  // Remember the last page that isn't Household or admin,
  // so Household's back button can return to it.
  if (!(onTab && (tab === "household" || tab === "admin"))) {
    const householdBack = document.getElementById("household-back");
    householdBack.href = location.hash || "#";
    document.getElementById("household-back-label").textContent =
      "Back to " + (asset ? assetTitle(asset) : exportAsset ? "Export" : BACK_NAMES[tab]);
  }

  if (exportAsset) renderExport(exportAsset);
  else if (asset) renderAssetPage(asset);
  else renderTabs();
  if (onTab && tab === "admin") loadAdmin();
  if (onTab && tab === "insights") markFeatureUsed("insights");

  // The title is also the file name the browser suggests when saving as PDF.
  if (exportAsset) document.title = assetTitle(exportAsset) + (hasExpenses(exportAsset) ? " expenses" : " maintenance history");
  else if (asset) document.title = assetTitle(asset) + " · Grommet";
  else document.title = TABS[tab].title;

  if (moveFocus) {
    window.scrollTo(0, 0);
    if (exportAsset) exportTitle.focus();
    else if (asset) assetPageTitle.focus();
    else document.getElementById(TABS[tab].heading).focus();
  }
}

// Runs when the address changes: a link click or the Back button.
window.addEventListener("hashchange", () => {
  // An invite link opened while Grommet was already open in this tab.
  if (rememberInviteFromLink() && currentHouseholdId) fillPendingInvite();
  if (routeTab() !== "household") inviteRefused.textContent = "";
  // Old messages go, but a scan that's still running keeps its progress.
  if (!assetsStatus.classList.contains("working")) {
    assetsStatus.classList.remove("error");
    assetsStatus.textContent = "";
  }
  renderView(true);
  // A link can ask to land on a part of the new page (e.g. the Overdue
  // group on Reminders) instead of the page's heading.
  const target = focusAfterRoute && document.getElementById(focusAfterRoute);
  focusAfterRoute = null;
  if (target) target.focus();

  // A link to one record: open it, bring it into view and focus it.
  const recordRow = openRecordAfterRoute &&
    assetTimeline.querySelector('[data-record-id="' + openRecordAfterRoute + '"]');
  openRecordAfterRoute = null;
  if (recordRow) {
    recordRow.open = true;
    recordRow.querySelector("summary").focus({ preventScroll: true });
    recordRow.scrollIntoView({ block: "center" });
  }
});

// Move focus to a button in whichever view is showing.
function focusInView(selector) {
  const views = [...Object.values(TABS).map((tab) => tab.view), assetView];
  const view = views.find((v) => !v.hidden);
  const element = view && view.querySelector(selector);
  if (!element) return;
  // A button inside a closed record row (<details>) can't take focus,
  // so open the row first. Otherwise focus is lost after the page redraws.
  const row = element.closest("details");
  if (row) row.open = true;
  element.focus();
}

// Show only the fields for the chosen type. "disabled" fields are
// skipped by form checks and not sent, so hidden fields don't get in the way.
// ---------- Make and model suggestions (list in vehicle-models.js) ----------
// The browser's own suggestion list (<datalist>) doesn't show on some phones
// and has no arrow on desktop, so we draw our own: a text box with a ▾ button
// and a list underneath. People can still type anything.
const vehicleMakeInput = document.getElementById("vehicle-make");

// "honda" finds Honda. Unknown makes return undefined.
function knownMake(text) {
  const typed = text.trim().toLowerCase();
  return Object.keys(VEHICLE_MODELS).find((m) => m.toLowerCase() === typed);
}

// ---------- Date boxes on iPhone ----------
// Safari on iPhone writes dates in the phone's own format ("Dec 19, 2026").
// styles.css hides that text on iPhone and shows the wrapper's data-date
// instead, so dates read YYYY-MM-DD like everywhere else in Grommet.
// This keeps data-date in step with each box, however its value changes.
function showDateAsTyped(input) {
  const wrapper = input.parentElement;
  wrapper.dataset.date = input.value || "YYYY-MM-DD";
  wrapper.classList.toggle("is-empty", !input.value);
}

document.querySelectorAll(".date-input input").forEach((input) => {
  // The app often sets a box's value in code, which fires no event.
  // So each date box gets its own "value": it works exactly like the
  // normal one, then also updates what the wrapper shows.
  const normal = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "value");
  Object.defineProperty(input, "value", {
    get() { return normal.get.call(this); },
    set(newValue) {
      normal.set.call(this, newValue);
      showDateAsTyped(this);
    },
  });
  input.addEventListener("input", () => showDateAsTyped(input));
  input.addEventListener("change", () => showDateAsTyped(input));
  // form.reset() also changes values without an event; it's done just after.
  input.form?.addEventListener("reset", () => setTimeout(() => showDateAsTyped(input)));
  showDateAsTyped(input);
});

// Makes one suggestion box. getOptions() returns every suggestion for now.
// Returns a function that shows or hides the ▾ button (hidden when there's nothing to suggest).
function setUpSuggestions(input, getOptions) {
  const toggle = input.parentElement.querySelector(".suggest-toggle");
  const list = document.getElementById(input.getAttribute("aria-controls"));
  let shown = [];     // suggestions in the open list
  let active = -1;    // which one the arrow keys are on (-1 = none)

  function open(showAll) {
    const typed = showAll ? "" : input.value.trim().toLowerCase();
    const all = getOptions();
    // Names that start with what was typed come first, then ones that contain it
    shown = [
      ...all.filter((o) => o.toLowerCase().startsWith(typed)),
      ...all.filter((o) => !o.toLowerCase().startsWith(typed) && o.toLowerCase().includes(typed)),
    ];
    active = -1;
    list.replaceChildren(...shown.map((option, i) => {
      const li = document.createElement("li");
      li.id = list.id + "-" + i;
      li.setAttribute("role", "option");
      li.setAttribute("aria-selected", "false");
      li.textContent = option;
      return li;
    }));
    const isOpen = shown.length > 0;
    list.hidden = !isOpen;
    input.setAttribute("aria-expanded", String(isOpen));
    input.removeAttribute("aria-activedescendant");
  }

  function close() {
    list.hidden = true;
    input.setAttribute("aria-expanded", "false");
    input.removeAttribute("aria-activedescendant");
    active = -1;
  }

  function highlight(index) {
    const items = list.children;
    if (active >= 0) items[active].setAttribute("aria-selected", "false");
    active = index;
    items[active].setAttribute("aria-selected", "true");
    items[active].scrollIntoView({ block: "nearest" });
    input.setAttribute("aria-activedescendant", items[active].id);
  }

  function choose(index) {
    input.value = shown[index];
    close();
    // Tell the rest of the form the value changed (e.g. Model follows Make)
    input.dispatchEvent(new Event("input", { bubbles: true }));
    input.dispatchEvent(new Event("change", { bubbles: true }));
  }

  input.addEventListener("input", (event) => {
    if (event.isTrusted) open(false); // only for real typing, not choose()
  });
  input.addEventListener("click", () => {
    if (list.hidden) open(false);
  });
  input.addEventListener("blur", close);

  input.addEventListener("keydown", (event) => {
    const isOpen = !list.hidden;
    if (event.key === "ArrowDown") {
      event.preventDefault();
      if (!isOpen) open(event.altKey);
      else highlight(Math.min(active + 1, shown.length - 1));
    } else if (event.key === "ArrowUp" && isOpen) {
      event.preventDefault();
      highlight(Math.max(active - 1, 0));
    } else if (event.key === "Enter" && isOpen && active >= 0) {
      event.preventDefault(); // pick the suggestion, don't submit the form
      choose(active);
    } else if (event.key === "Escape" && isOpen) {
      event.preventDefault(); // close the list, not the whole pop-up
      event.stopPropagation();
      close();
    }
  });

  // mousedown + preventDefault keeps focus (and the phone keyboard) in the box
  toggle.addEventListener("mousedown", (event) => event.preventDefault());
  toggle.addEventListener("click", () => {
    if (list.hidden) open(true);
    else close();
    input.focus();
  });
  list.addEventListener("mousedown", (event) => event.preventDefault());
  list.addEventListener("click", (event) => {
    const li = event.target.closest("li");
    if (li) choose([...list.children].indexOf(li));
  });

  return function refresh() {
    toggle.hidden = getOptions().length === 0;
    close();
  };
}

setUpSuggestions(vehicleMakeInput, () => Object.keys(VEHICLE_MODELS))();

// Model suggestions follow the make. An unknown make gets none.
const refreshModelSuggestions = setUpSuggestions(
  document.getElementById("vehicle-model"),
  () => VEHICLE_MODELS[knownMake(vehicleMakeInput.value)] || []
);
function updateModelSuggestions() {
  refreshModelSuggestions();
}

vehicleMakeInput.addEventListener("input", updateModelSuggestions);

// Leaving the box: "subaru" becomes "Subaru", so names stay consistent.
vehicleMakeInput.addEventListener("change", () => {
  const make = knownMake(vehicleMakeInput.value);
  if (make) vehicleMakeInput.value = make;
});

function showFieldsForType(type) {
  for (const t of Object.keys(TYPE_LABELS)) {
    const group = document.getElementById("fields-" + t);
    group.hidden = t !== type;
    group.disabled = t !== type;
  }
  // "Add a pet", "Edit person", "Save thing"… follows the category picked.
  const noun = categoryNoun(type);
  document.getElementById("asset-type-legend").textContent = editingAssetId ? "Who or what is this?" : "What are you adding?";
  assetDialogHeading.textContent = editingAssetId ? "Edit " + noun : "Add a " + noun;
  saveAssetBtn.textContent = editingAssetId ? "Save changes" : "Save " + noun;
}

assetForm.addEventListener("change", (event) => {
  if (event.target.name === "type") showFieldsForType(event.target.value);
});

const assetDialogHeading = document.getElementById("asset-dialog-heading");

// Open the form. Pass an asset to edit it, or nothing to add a new one.
// "Only me": a thing with private_to set is hidden from everyone else in the
// household, by the database (sql/030). So if you can see one, it's yours.
function hasPrivateThings() {
  return allAssets.some((asset) => asset.private_to);
}

// The small "Only me" tag, or null for a thing the household shares.
function makePrivateTag(asset) {
  if (!asset.private_to) return null;
  const tag = document.createElement("span");
  tag.className = "ui-tag ui-tag-private";
  tag.textContent = "Only me";
  return tag;
}

const visibilityField = document.getElementById("visibility-field");

// "Who can see this?" shows when there's a household to hide from, and only
// to the person who added the thing (the database checks that too).
function showVisibilityField(asset) {
  const isMine = !asset || asset.created_by === currentUserId;
  const isPrivate = Boolean(asset && asset.private_to);
  visibilityField.hidden = !(isPrivate || (householdIsSetUp && isMine));
  visibilityField.disabled = visibilityField.hidden; // so it isn't sent when hidden
  document.getElementById("visibility-hint").hidden = visibilityField.hidden;
  document.getElementById("visibility-everyone-label").textContent =
    householdIsSetUp ? "Everyone in " + currentHouseholdName : "Anyone who joins your household";
  assetForm.elements.visibility.value = isPrivate ? "me" : "everyone";
}

function openAssetForm(asset = null) {
  editingAssetId = asset ? asset.id : null;
  assetForm.reset();
  assetFormError.textContent = "";
  assetsStatus.textContent = "";

  const type = asset ? asset.type : "vehicle";
  assetForm.elements.type.value = type;
  showFieldsForType(type);

  // Fill in the saved values for this type's fields.
  if (asset) {
    const group = document.getElementById("fields-" + type);
    for (const input of group.querySelectorAll("input, select, textarea")) {
      const value = asset[input.name];
      input.value = value === null ? "" : value;
    }
  }

  showVisibilityField(asset);
  updateModelSuggestions(); // models for the saved make, or none
  assetDialog.showModal(); // opens as a pop-up; Escape closes it
}

addAssetBtn.addEventListener("click", () => openAssetForm());
document.getElementById("home-add-asset-btn").addEventListener("click", () => openAssetForm());
document.getElementById("home-add-thing-btn").addEventListener("click", () => openAssetForm());

cancelAssetBtn.addEventListener("click", () => assetDialog.close());

// Add record, Edit and Delete buttons, on cards, the asset page and
// timelines. One listener on the whole screen handles them all,
// even ones drawn later.
homeScreen.addEventListener("click", (event) => {
  const button = event.target.closest("button");
  if (!button) return;

  if (button.dataset.scanReceipt) {
    // Progress shows on this thing's page, and the confirm screen picks this thing
    startScan(assetReceiptStatus, button.dataset.scanReceipt);
  } else if (button.dataset.addRecordFor) {
    openRecordForm(assetsById.get(button.dataset.addRecordFor));
  } else if (button.dataset.importCarfax) {
    startCarfaxImport(button.dataset.importCarfax);
  } else if (button.dataset.editId) {
    openAssetForm(assetsById.get(button.dataset.editId));
  } else if (button.dataset.deleteId) {
    deleteAsset(assetsById.get(button.dataset.deleteId));
  } else if (button.dataset.editRecordId) {
    const record = recordsById.get(button.dataset.editRecordId);
    openRecordForm(assetsById.get(record.asset_id), record);
  } else if (button.dataset.deleteRecordId) {
    deleteRecord(recordsById.get(button.dataset.deleteRecordId));
  } else if (button.dataset.viewReceiptFor) {
    viewReceipt(recordsById.get(button.dataset.viewReceiptFor));
  } else if (button.dataset.doneReminderId) {
    markReminderDone(remindersById.get(button.dataset.doneReminderId));
  } else if (button.dataset.editReminderId) {
    const reminder = remindersById.get(button.dataset.editReminderId);
    openReminderForm(assetsById.get(reminder.asset_id), reminder);
  } else if (button.dataset.deleteReminderId) {
    deleteReminder(remindersById.get(button.dataset.deleteReminderId));
  }
});

// Open a record's receipt in a new tab.
// The receipts bucket is private, so we ask Supabase for a "signed"
// link that only works for 60 seconds. Storage security still checks
// that the receipt is in your household's folder before giving one.
async function viewReceipt(record) {
  // Open the tab straight away: phones block tabs opened after a wait.
  const tab = window.open("", "_blank");

  const { data, error } = await db.storage
    .from("receipts")
    .createSignedUrl(record.receipt_path, 60);

  if (error) {
    if (tab) tab.close();
    assetsStatus.classList.remove("working");
    assetsStatus.classList.add("error");
    assetsStatus.textContent = "Couldn't open the receipt: " + error.message;
    return;
  }

  if (tab) {
    tab.opener = null; // the new tab can't control this page
    tab.location.href = data.signedUrl;
  } else {
    // The browser blocked the new tab, so open it here instead (Back returns).
    window.location.assign(data.signedUrl);
  }
}

// Delete an asset after asking first.
async function deleteAsset(asset) {
  const name = assetTitle(asset);
  const message = isLiving(asset)
    ? "Remove " + name + " from Grommet? Their " + recordWord(asset) + "s, receipts and reminders will be deleted too. This can't be undone."
    : "Delete " + name + " and all its " + recordWord(asset) + "s, receipts and reminders? This can't be undone.";
  if (!confirm(message)) return;

  // Note its receipts first: deleting the asset deletes its records,
  // and then nothing would say which files were theirs.
  const receiptPaths = (recordsFor(asset.id) || []).map((record) => record.receipt_path);

  const { error } = await db.from("assets").delete().eq("id", asset.id);

  if (error) {
    assetsStatus.classList.remove("working");
    assetsStatus.classList.add("error");
    assetsStatus.textContent = "Couldn't delete: " + error.message;
    return;
  }

  await removeUnusedReceipts(receiptPaths);

  // If we were on this asset's page, go back to the Things tab.
  if (routeAssetId() === asset.id) history.replaceState(null, "", "#things");

  await loadAssets();
  assetsStatus.classList.remove("error", "working");
  assetsStatus.textContent = name + (isLiving(asset) ? " removed." : " deleted.");
  // The card (and its button) is gone, so move focus somewhere sensible.
  document.getElementById("assets-heading").focus();
}

// Every asset column the form can fill in.
const ASSET_FIELDS = ["name", "make", "model", "year", "mileage_km", "location", "brand", "notes",
  "species", "born_on", "serial_number", "warranty_until", "gst_number", "year_end_month"];

// Take spaces off both ends of every text box. A box with only spaces becomes
// empty, so the browser's "fill in this field" message catches it.
function trimTextBoxes(form) {
  for (const box of form.querySelectorAll('input[type="text"], textarea')) {
    if (box.value !== box.value.trim()) box.value = box.value.trim();
  }
}

// Turn the form's values into a row for the database.
// Empty boxes become null, number boxes become whole numbers.
// Fields for other types are set to null, so changing an asset's
// type doesn't leave old values behind.
function readAssetForm() {
  const row = {};
  for (const field of ASSET_FIELDS) row[field] = null;
  for (const [key, value] of new FormData(assetForm)) {
    const text = value.trim();
    // Only sent when "Who can see this?" is showing, so other edits never change it.
    if (key === "visibility") row.private_to = text === "me" ? currentUserId : null;
    else if (text === "") row[key] = null;
    else if (key === "year" || key === "mileage_km" || key === "year_end_month") row[key] = parseInt(text, 10);
    else row[key] = text;
  }
  return row;
}

// Save the new asset.
assetForm.addEventListener("submit", async (event) => {
  event.preventDefault();
  trimTextBoxes(assetForm);
  if (!assetForm.checkValidity()) {
    assetForm.reportValidity();
    return;
  }

  saveAssetBtn.disabled = true;
  assetFormError.textContent = "";

  // household_id is filled in by the database, so we don't send it.
  const row = readAssetForm();
  const { error } = editingAssetId
    ? await db.from("assets").update(row).eq("id", editingAssetId)
    : await db.from("assets").insert(row);

  saveAssetBtn.disabled = false;

  if (error) {
    assetFormError.textContent = "Couldn't save: " + error.message;
    return;
  }

  const editedId = editingAssetId;
  const savedName = assetTitle(row); // "Albie added." rather than "Thing added."
  assetDialog.close();
  await loadAssets();
  assetsStatus.classList.remove("error", "working");
  assetsStatus.textContent = editedId ? "Changes saved." : (savedName ? savedName + " added." : "Added.");

  // The page was redrawn, so put focus back on the asset's Edit button.
  if (editedId) focusInView(`[data-menu-for="${editedId}"]`);
});

// ---------- Maintenance records ----------

// Which asset the record form is for.
let recordAssetId = null;

// Which record the form is editing. null means we're adding a new one.
let editingRecordId = null;

// Today's date as YYYY-MM-DD in the person's own time zone.
function todayISO() {
  const now = new Date();
  const month = String(now.getMonth() + 1).padStart(2, "0");
  const day = String(now.getDate()).padStart(2, "0");
  return now.getFullYear() + "-" + month + "-" + day;
}

// When confirming a receipt: the receipt's path in storage.
// null means the form is a normal add/edit form.
let confirmingReceiptPath = null;

// Show the mileage and location boxes only for vehicles.
// A disabled field is skipped when saving.
function showMileageFor(asset) {
  const isVehicle = Boolean(asset) && asset.type === "vehicle";
  recordMileageField.hidden = !isVehicle;
  recordMileageInput.disabled = !isVehicle;
  recordLocationField.hidden = !isVehicle;
  recordLocationInput.disabled = !isVehicle;
}

// ---------- Tax paid (small businesses only, sql/031) ----------
const recordTaxField = document.getElementById("record-tax-field");
const recordTaxHint = document.getElementById("record-tax-hint");
const taxInputs = [document.getElementById("record-gst"), document.getElementById("record-qst")];

// The whole receipt's tax: { gst_paid, qst_paid }, as read by the AI or typed.
let receiptTax = {};
// True once someone changes the estimated share of a split receipt:
// after that we leave their numbers alone.
let taxShareEdited = false;

function showTaxFor(show) {
  recordTaxField.hidden = !show;
  recordTaxField.disabled = !show; // so it isn't saved when hidden
}

const isBusinessGroup = (group) => assetsById.get(group.assetId)?.type === "business";

// Confirm screen: show the tax boxes when a business is involved.
// Split receipt: the business gets a share of the tax, by its items' share
// of the prices. It's an estimate, because some items may not be taxed.
function updateTaxFields(groups, isSplit) {
  showTaxFor(assetsForSave(groups).some((asset) => asset.type === "business"));

  if (!isSplit) {
    taxShareEdited = false;
    for (const input of taxInputs) input.value = asMoneyText(receiptTax[input.name]);
    recordTaxHint.textContent = "Part of the cost above, not added to it.";
    return;
  }
  if (taxShareEdited) return;

  const allItems = subtotal(groups.flatMap((group) => group.items));
  const businessItems = subtotal(groups.filter(isBusinessGroup).flatMap((group) => group.items)) || 0;
  const share = allItems > 0 ? businessItems / allItems : null;
  for (const input of taxInputs) {
    const whole = receiptTax[input.name];
    input.value = share === null || whole == null ? "" : asMoneyText(whole * share);
  }
  recordTaxHint.textContent = share === null
    ? "Add the item prices to estimate the business's share."
    : "An estimate: the business's items are " + Math.round(share * 100) +
      "% of this receipt, so it gets that much of the tax. Change it if some items weren't taxed.";
}

// 5 → "5.00"; nothing → "".
function asMoneyText(amount) {
  return amount === null || amount === undefined || amount === "" ? "" : Number(amount).toFixed(2);
}

for (const input of taxInputs) {
  input.addEventListener("input", () => {
    if (!splitSummary.hidden) taxShareEdited = true;
    else receiptTax[input.name] = input.value === "" ? null : Number(input.value);
  });
}

// Share an amount between the business parts of a split receipt, by
// subtotal. The last one gets what's left, so the cents always add up.
function shareTax(amount, groups) {
  const shares = new Map();
  const businesses = groups.filter(isBusinessGroup);
  if (amount === null || amount === undefined || businesses.length === 0) return shares;
  const all = businesses.reduce((sum, group) => sum + (subtotal(group.items) || 0), 0);
  let left = Math.round(amount * 100);
  businesses.forEach((group, i) => {
    const part = all > 0 ? (subtotal(group.items) || 0) / all : 1 / businesses.length;
    const cents = i === businesses.length - 1 ? left : Math.min(left, Math.round(amount * 100 * part));
    left -= cents;
    shares.set(group.assetId, cents / 100);
  });
  return shares;
}

// "GST/HST $5.00 · QST $9.98", or "" when no tax is recorded.
function taxText(record) {
  return [["GST/HST", record.gst_paid], ["QST", record.qst_paid]]
    .filter(([, amount]) => amount !== null && amount !== undefined)
    .map(([name, amount]) => name + " " + moneyFormat.format(amount)).join(" · ");
}

// Add up one kind of tax. null if none of the records has it.
function taxTotal(records, field) {
  return subtotal(records.map((r) => ({ cost: r[field] === undefined || r[field] === null ? null : Number(r[field]) })));
}

// A business's page: tax paid each year, newest first. Years follow its
// fiscal year ("Year ending March 2027") when that doesn't end in December.
// Expenses left out of spending totals still count: the tax was still paid.
function renderTaxPaid(asset, records) {
  const section = document.getElementById("asset-tax");
  const taxed = asset.type === "business" ? (records || []).filter((r) => taxText(r)) : [];
  section.hidden = taxed.length === 0;
  if (taxed.length === 0) return;

  const endMonth = asset.year_end_month || 12;
  const byYear = new Map();
  for (const record of taxed) {
    const [year, month] = record.done_on.split("-").map(Number);
    const endsIn = month > endMonth ? year + 1 : year;
    if (!byYear.has(endsIn)) byYear.set(endsIn, []);
    byYear.get(endsIn).push(record);
  }

  // The QST column only shows if any was paid.
  const columns = [["GST/HST", "gst_paid"], ["QST", "qst_paid"]]
    .filter(([, field]) => field === "gst_paid" || taxTotal(taxed, field) !== null);

  const table = document.getElementById("asset-tax-table");
  table.replaceChildren();
  const addHeading = (row, scope, text) => {
    const th = document.createElement("th");
    th.scope = scope;
    th.textContent = text;
    row.append(th);
  };
  const headRow = table.createTHead().insertRow();
  addHeading(headRow, "col", "Year");
  for (const [name] of columns) addHeading(headRow, "col", name);

  const body = table.createTBody();
  for (const year of [...byYear.keys()].sort((a, b) => b - a)) {
    const row = body.insertRow();
    addHeading(row, "row", endMonth === 12 ? String(year) : "Year ending " + monthName(endMonth) + " " + year);
    for (const [, field] of columns) {
      row.insertCell().textContent = moneyFormat.format(taxTotal(byYear.get(year), field) || 0);
    }
  }
}

// Switch the receipt-only parts of the form (hint + asset dropdown) on or off.
function setReceiptMode(on) {
  receiptConfirmHint.hidden = !on;
  cancelRecordBtn.textContent = "Cancel";
  stopScansBtn.hidden = true;
  clearFieldWarnings();
  showReceiptCheck(null); // the confirm screen shows it again if needed
  recordAssetField.hidden = !on;
  recordAssetSelect.disabled = !on;
  showLineItems(on, on);
  setSplitView(false, false);
}

// Show or hide the line item rows, starting empty.
// canSplit: whether each row gets an asset dropdown (only for a new receipt;
// editing a saved record keeps its items on that record).
let lineItemsCanSplit = false;
function showLineItems(on, canSplit) {
  lineItemsField.hidden = !on;
  lineItemsField.disabled = !on;
  lineItemsCanSplit = canSplit;
  lineItemsList.replaceChildren();
}

// When a receipt is split across assets, "What was done" and "Cost" come
// from each asset's items instead, so hide those two boxes and show a summary.
// A disabled field is skipped when saving and when checking required fields.
function setSplitView(isSplit, tooManyVehicles, mixesPrivate = false) {
  recordDescriptionField.hidden = isSplit;
  recordDescriptionField.querySelector("input").disabled = isSplit;
  recordCostField.hidden = isSplit;
  recordCostField.querySelector("input").disabled = isSplit;
  splitSummary.hidden = !isSplit;
  splitMileageNote.hidden = !tooManyVehicles;
  document.getElementById("split-private-note").hidden = !mixesPrivate;
  if (!isSplit) splitSummaryHeading.textContent = "";
}

// Which asset each line item goes to. "Same asset as above" (an empty value)
// means the main Asset dropdown at the top.
function itemAssetId(row) {
  return row.querySelector(".line-item-asset").value || recordAssetSelect.value;
}

// Group the line items by asset, keeping receipt order inside each group.
// Returns [{ assetId, items: [{ description, item_code, quantity, unit_price, cost, position }] }].
function groupLineItems() {
  const groups = new Map();
  for (const row of lineItemsList.children) {
    const assetId = itemAssetId(row);
    if (!groups.has(assetId)) groups.set(assetId, []);
    const items = groups.get(assetId);
    items.push({ ...readLineItem(row), position: items.length });
  }
  return [...groups].map(([assetId, items]) => ({ assetId, items }));
}

// Add up the item costs. null if none of the items has a cost.
function subtotal(items) {
  const costs = items.map((item) => item.cost).filter((cost) => cost !== null);
  if (costs.length === 0) return null;
  const cents = costs.reduce((sum, cost) => sum + Math.round(cost * 100), 0);
  return cents / 100;
}

// The assets a save would touch: one per group, or the main asset if there are no items.
function assetsForSave(groups) {
  const ids = groups.length > 0 ? groups.map((group) => group.assetId) : [recordAssetSelect.value];
  return ids.map((id) => assetsById.get(id)).filter(Boolean);
}

// Run after any change on the confirm screen that could change the split:
// shows or hides the summary and the mileage box.
function updateSplit() {
  if (!confirmingReceiptPath) return;
  const groups = groupLineItems();
  const isSplit = groups.length > 1;
  const vehicles = assetsForSave(groups).filter((asset) => asset.type === "vehicle");
  const tooManyVehicles = isSplit && vehicles.length > 1;

  // One receipt file for both: the household can open it and see every item.
  const assets = assetsForSave(groups);
  const mixesPrivate = isSplit && assets.some((asset) => asset.private_to) && assets.some((asset) => !asset.private_to);

  setSplitView(isSplit, tooManyVehicles, mixesPrivate);
  // Mileage only when exactly one vehicle is involved, so it can't land on the wrong car.
  showMileageFor(vehicles.length === 1 ? vehicles[0] : null);
  updateTaxFields(groups, isSplit);

  if (!isSplit) return;
  const heading = "Saving as " + groups.length + " records:";
  // Only change the text when it's different, so screen readers don't repeat it.
  if (splitSummaryHeading.textContent !== heading) splitSummaryHeading.textContent = heading;

  splitSummaryList.replaceChildren();
  for (const group of groups) {
    const asset = assetsById.get(group.assetId);
    const count = group.items.length + (group.items.length === 1 ? " item" : " items");
    const total = subtotal(group.items);
    const li = document.createElement("li");
    li.textContent = (asset ? assetTitle(asset) : "Not chosen yet") + ": " + count +
      (total === null ? "" : ", " + moneyFormat.format(total));
    splitSummaryList.append(li);
  }
}


// ---------- Line item rows (receipt confirm screen and Edit record) ----------

// A short name made from line items, for when the AI gave no title, or for
// each part of a split receipt. Short lists are joined ("Oil change, Oil
// filter"); long ones become the first item plus a count ("Oil change and 5 more").
function shortTitle(items) {
  const names = items.map((item) => item.description).filter(Boolean);
  if (names.length === 0) return "";
  const joined = names.join(", ");
  if (joined.length <= 60) return joined;
  let first = names[0];
  if (first.length > 40) first = first.slice(0, 39).trimEnd() + "…";
  return names.length > 1 ? first + " and " + (names.length - 1) + " more" : first;
}

// Add one editable row: item, part number, quantity, unit price, total and
// a Remove button. Pass a line item (from a receipt or a saved record) to
// fill it in, or nothing for an empty row.
function addLineItemRow(item = {}) {
  const row = document.createElement("li");
  // Money as "17.50", not "17.5". Empty stays empty.
  const asMoney = (amount) => (amount === null || amount === undefined || amount === "" ? "" : Number(amount).toFixed(2));
  row.className = "line-item-row";

  // Each box sits in a small wrapper with a visible title above it.
  // The title also says the row number to screen readers ("Cost (CAD), item 1").
  function field(areaClass, box) {
    const wrapper = document.createElement("div");
    wrapper.className = "line-item-field " + areaClass;
    const label = document.createElement("label");
    wrapper.append(label, box);
    return wrapper;
  }

  const descInput = document.createElement("input");
  descInput.type = "text";
  descInput.required = true;
  descInput.autocomplete = "off";
  descInput.className = "line-item-description";
  descInput.value = item.description ?? "";

  // The part number, SKU or barcode, kept apart from the name. Optional.
  const codeInput = document.createElement("input");
  codeInput.type = "text";
  codeInput.autocomplete = "off";
  codeInput.maxLength = 100;
  codeInput.className = "line-item-code";
  codeInput.value = item.item_code ?? "";

  // How many, and the price for one. Total = quantity × unit price.
  const qtyInput = document.createElement("input");
  qtyInput.type = "number";
  qtyInput.inputMode = "decimal";
  qtyInput.min = "0.001";
  qtyInput.step = "any";         // allows e.g. 4.5 litres
  qtyInput.required = true;
  qtyInput.className = "line-item-qty";
  qtyInput.value = item.quantity ?? 1;

  const unitInput = document.createElement("input");
  unitInput.type = "number";
  unitInput.inputMode = "decimal";
  unitInput.min = "0";
  unitInput.step = "0.01";
  unitInput.className = "line-item-unit-price";
  unitInput.placeholder = "0.00";
  unitInput.value = asMoney(item.unit_price);
  const unitBox = document.createElement("span");
  unitBox.className = "money-input";
  unitBox.append(unitInput);

  const costInput = document.createElement("input");
  costInput.type = "number";
  costInput.inputMode = "decimal";
  costInput.min = "0";
  costInput.step = "0.01";
  costInput.className = "line-item-cost";
  costInput.placeholder = "0.00";
  costInput.value = asMoney(item.cost);
  costInput.addEventListener("input", updateSplit); // keeps subtotals current

  // Typing a quantity or unit price works out the total for you.
  // You can still change the total by hand afterwards (e.g. a discount).
  function updateTotal() {
    const qty = Number(qtyInput.value);
    if (qtyInput.value === "" || unitInput.value === "" || !(qty > 0)) return;
    costInput.value = (Math.round(qty * Number(unitInput.value) * 100) / 100).toFixed(2);
    updateSplit();
  }
  qtyInput.addEventListener("input", updateTotal);
  unitInput.addEventListener("input", updateTotal);
  // The box shows a "$" in front (see .money-input in styles.css).
  const moneyBox = document.createElement("span");
  moneyBox.className = "money-input";
  moneyBox.append(costInput);

  // Which asset this item is for. The default follows the main Asset dropdown.
  const assetSelect = document.createElement("select");
  assetSelect.className = "line-item-asset";
  assetSelect.append(new Option("Same as above", ""));
  for (const asset of allAssets) {
    assetSelect.append(new Option(assetTitle(asset), asset.id));
  }
  assetSelect.addEventListener("change", updateSplit);
  const assetField = field("line-item-asset-box", assetSelect);
  // Only a new receipt can be split, so hide the dropdown when editing.
  assetField.hidden = !lineItemsCanSplit;
  assetSelect.disabled = !lineItemsCanSplit;

  const removeBtn = document.createElement("button");
  removeBtn.type = "button";
  removeBtn.className = "ui-button ui-button-secondary ui-button-small";
  removeBtn.textContent = "Remove";
  removeBtn.addEventListener("click", () => {
    // Move focus somewhere sensible before the row disappears.
    const next = row.nextElementSibling || row.previousElementSibling;
    row.remove();
    numberLineItemRows();
    updateSplit();
    if (next) next.querySelector("input").focus();
    else addLineItemBtn.focus();
  });

  row.append(
    field("line-item-desc-box", descInput),
    field("line-item-code-box", codeInput),
    field("line-item-qty-box", qtyInput),
    field("line-item-unit-box", unitBox),
    field("line-item-cost-box", moneyBox),
    removeBtn,
    assetField,
  );
  lineItemsList.append(row);
  numberLineItemRows();
  return row;
}

// Give every box an id and a title with its row number (after adds and removes).
function numberLineItemRows() {
  [...lineItemsList.children].forEach((row, index) => {
    const n = index + 1;
    const labelled = [
      [".line-item-description", "line-item-", "Item"],
      [".line-item-code", "line-item-code-", "Part or item number", true],
      [".line-item-qty", "line-item-qty-", "Qty"],
      [".line-item-unit-price", "line-item-unit-", "Unit price"],
      [".line-item-cost", "line-item-cost-", "Total"],
      [".line-item-asset", "line-item-asset-", "For"],
    ];
    for (const [selector, idPrefix, title, optional] of labelled) {
      const box = row.querySelector(selector);
      box.id = idPrefix + n;
      const label = box.closest(".line-item-field").querySelector("label");
      label.htmlFor = box.id;
      // Visible title, plus the row number for screen readers only.
      label.innerHTML = "";
      const hiddenNumber = document.createElement("span");
      hiddenNumber.className = "visually-hidden";
      hiddenNumber.textContent = ", item " + n + " "; // space before "(optional)"
      label.append(title, hiddenNumber);
      // "(optional)" sits at the far right, like the form's other labels.
      if (optional) {
        const tag = document.createElement("span");
        tag.className = "optional";
        tag.textContent = "(optional)";
        label.append(tag);
      }
    }
    row.querySelector("button").setAttribute("aria-label", "Remove item " + n);
  });
}

addLineItemBtn.addEventListener("click", () => {
  const row = addLineItemRow();
  updateSplit();
  row.querySelector("input").focus();
});

// Read one row as data for the database.
function readLineItem(row) {
  const costText = row.querySelector(".line-item-cost").value.trim();
  const codeText = row.querySelector(".line-item-code").value.trim();
  const qtyText = row.querySelector(".line-item-qty").value.trim();
  const unitText = row.querySelector(".line-item-unit-price").value.trim();
  return {
    description: row.querySelector(".line-item-description").value.trim(),
    item_code: codeText === "" ? null : codeText,
    quantity: qtyText === "" ? 1 : Number(qtyText),
    unit_price: unitText === "" ? null : Number(unitText),
    cost: costText === "" ? null : Number(costText),
  };
}

// ---------- Scan accuracy (sql/027) ----------
// When a scan's confirm screen opens, we remember what the AI filled in.
// On Save we compare each field with what's being saved, and store only
// "kept" or "changed" (plus line item counts): never the receipt's text,
// amounts or dates. Cancelling a scan is counted too. Grommet admins see
// the totals on #admin, per AI model.
let scanDraft = null;   // { model, date, title, total, shop, location, mileage, items }

// The confirm screen's fields, tidied for comparing: case, accents and
// extra spaces don't count as a change ("SUBARU" → "Subaru" is kept).
function readScanFields() {
  const text = (value) => simplify(value).replace(/\s+/g, " ").trim();
  const number = (value) => (String(value).trim() === "" ? null : Number(value));
  return {
    date: document.getElementById("record-date").value,
    title: text(document.getElementById("record-description").value),
    total: number(document.getElementById("record-cost").value),
    shop: text(document.getElementById("record-shop").value),
    location: text(recordLocationInput.value),
    mileage: number(recordMileageInput.value),
    items: readAllLineItems().map((item) => JSON.stringify([text(item.description),
      text(item.item_code), Number(item.quantity), item.unit_price, item.cost])),
  };
}

// Add one row to scan_checks. Never holds anything up: if it fails, the
// record is still saved, and the console notes it.
//   final: the fields as saved; hasVehicle: location and km count only then.
function logScanCheck(outcome, final = null, hasVehicle = false) {
  const draft = scanDraft;
  scanDraft = null;
  if (!draft) return;

  const row = { model: draft.model, outcome };
  if (final) {
    row.date_kept = final.date === draft.date;
    row.title_kept = final.title === draft.title;
    row.total_kept = final.total === draft.total;
    row.shop_kept = final.shop === draft.shop;
    if (hasVehicle) {
      row.location_kept = final.location === draft.location;
      row.mileage_kept = final.mileage === draft.mileage;
    }
    // Line items: each one the AI read that was saved exactly as read.
    const left = [...final.items];
    let kept = 0;
    for (const item of draft.items) {
      const at = left.indexOf(item);
      if (at !== -1) { kept += 1; left.splice(at, 1); }
    }
    row.items_read = draft.items.length;
    row.items_kept = kept;
    row.items_added = left.length;
  }
  db.from("scan_checks").insert(row).then(({ error }) => {
    if (error) console.warn("Couldn't save the scan check:", error.message);
  });
}

// Open the record form for one asset. Pass a record to edit it,
// or leave it out to add a new one.
function openRecordForm(asset, record = null) {
  scanDraft = null;
  recordAssetId = asset.id;
  editingRecordId = record ? record.id : null;
  confirmingReceiptPath = null;
  setReceiptMode(false);
  recordForm.reset();
  recordFormError.textContent = "";
  assetsStatus.textContent = "";

  recordDialogHeading.textContent =
    (record ? "Edit " : "Add ") + recordWord(asset) + " for " + assetTitle(asset);
  saveRecordBtn.textContent = record ? "Save changes" : "Save " + recordWord(asset);
  // Expenses: "What was it" (e.g. Vet check-up); everything else: "What was done".
  const expense = hasExpenses(asset);
  document.querySelector('label[for="record-description"]').textContent = expense ? "What was it" : "What was done";
  document.getElementById("record-description").placeholder =
    asset.type === "pet" ? "e.g. Vet check-up"
      : asset.type === "medical" ? "e.g. New glasses"
      : asset.type === "business" ? "e.g. Website hosting"
      : expense ? "e.g. New bike tires" : "e.g. Oil change";

  // Default to today, and don't allow dates in the future.
  const dateInput = document.getElementById("record-date");
  dateInput.value = todayISO();
  dateInput.max = todayISO();

  // Mileage only makes sense for vehicles, tax paid only for businesses.
  showMileageFor(asset);
  showTaxFor(asset.type === "business");
  recordTaxHint.textContent = "Part of the cost above, not added to it.";

  // Fill in the saved values when editing.
  if (record) {
    for (const input of recordForm.querySelectorAll("input, textarea")) {
      const value = record[input.name];
      if (input.type === "checkbox") input.checked = Boolean(value);
      else input.value = value === null || value === undefined ? "" : value;
    }

    // And its line items, one editable row each.
    showLineItems(true, false);
    for (const item of record.record_line_items || []) {
      addLineItemRow(item);
    }
  }

  // The heading has "autofocus", so the pop-up starts there instead of
  // on the Date box (focusing a date box opens the calendar on phones).
  // Screen readers also hear what opened.
  recordDialog.showModal();
}

// Look for signs the AI misread the receipt. Returns a list of
// { input, label, text }: which box it's about and what to say under it
// (empty if nothing looks off).
function receiptWarnings(r, items) {
  const warnings = [];
  const today = todayISO();
  const dateInput = document.getElementById("record-date");
  const costInput = document.getElementById("record-cost");

  if (!isRealDate(r.date)) {
    warnings.push({ input: dateInput, label: "Date", text: "No date found, so it's set to today." });
  } else if (r.date > today) {
    warnings.push({ input: dateInput, label: "Date", text: "The receipt seemed to say " + r.date + ", which is in the future, so it's set to today." });
  }

  const total = typeof r.total === "number" ? r.total : null;
  if (total === null) {
    warnings.push({ input: costInput, label: "Cost", text: "No total found. Add the cost if you know it." });
  }

  // Compare the items with the total. With the tax printed, items + tax
  // should match it (or the items alone, when prices include tax).
  // Without it, tax (up to 15% in Canada) makes the total a bit higher than
  // the items, so only flag bigger gaps.
  const taxes = [r.gst_hst, r.qst, r.pst].filter((tax) => typeof tax === "number" && tax > 0);
  const taxSum = taxes.reduce((sum, tax) => sum + tax, 0);
  const costs = items.map((item) => item.cost).filter((cost) => typeof cost === "number");
  if (total !== null && costs.length > 0) {
    const itemsSum = Math.round(costs.reduce((sum, cost) => sum + cost, 0) * 100) / 100;
    if (itemsSum > total + 0.05) {
      warnings.push({ input: costInput, label: "Cost", text: "The items add up to " + moneyFormat.format(itemsSum) + ", more than this total. Check the prices." });
    } else if (taxSum > 0) {
      const withTax = Math.round((itemsSum + taxSum) * 100) / 100;
      const matches = (sum) => Math.abs(sum - total) < 0.055; // cash totals round to 5 cents
      if (!matches(withTax) && !matches(itemsSum)) {
        warnings.push({ input: costInput, label: "Cost", text: "The items and tax add up to " + moneyFormat.format(withTax) + ", not this total. It may be a tip or fee, or something was misread." });
      }
    } else if (itemsSum * 1.16 < total - 0.05) {
      warnings.push({ input: costInput, label: "Cost", text: "The items add up to " + moneyFormat.format(itemsSum) + ", much less than this total. An item may be missing." });
    }
  }
  return warnings;
}

// Put each warning under its box, with an amber edge, and link it to the
// box (aria-describedby) so screen readers read it with the field.
// Changing that box takes its warning away.
function showFieldWarnings(warnings) {
  for (const { input, text } of warnings) {
    const field = input.closest(".ui-field");
    const note = document.createElement("p");
    note.className = "field-warning";
    note.id = input.id + "-warning";
    note.textContent = text;
    field.append(note);
    field.classList.add("has-warning");
    input.setAttribute("aria-describedby", note.id);
    input.addEventListener("input", () => clearFieldWarning(input), { once: true });
  }
  updateWarningSummary();
}

function clearFieldWarning(input) {
  const field = input.closest(".ui-field");
  field.querySelector(".field-warning")?.remove();
  field.classList.remove("has-warning");
  input.removeAttribute("aria-describedby");
  updateWarningSummary();
}

function clearFieldWarnings() {
  for (const note of recordForm.querySelectorAll(".field-warning")) {
    clearFieldWarning(note.closest(".ui-field").querySelector("input"));
  }
}

// The top box just points at the marked boxes, e.g. "Check Date and Cost below."
// It goes away once none are left.
function updateWarningSummary() {
  const labels = [...recordForm.querySelectorAll(".has-warning label")]
    .map((label) => label.firstChild.textContent.trim().replace(/ \(CAD\)$/, ""));
  if (labels.length === 0) {
    if (receiptCheckTitle.dataset.kind === "fields") showReceiptCheck(null);
    return;
  }
  showReceiptCheck("Check " + labels.join(" and ") + " below.", []);
  receiptCheckTitle.dataset.kind = "fields";
}

// Show (or hide) the "Check these" box at the top of the confirm screen.
// The pop-up is described by it, so screen readers hear it when it opens.
function showReceiptCheck(title, lines) {
  receiptCheck.hidden = !title;
  receiptCheckTitle.dataset.kind = "";
  receiptCheckTitle.textContent = title || "";
  receiptCheckList.replaceChildren(...(lines || []).map((line) => {
    const li = document.createElement("li");
    li.textContent = line;
    return li;
  }));
  if (title) recordDialog.setAttribute("aria-describedby", "receipt-check");
  else recordDialog.removeAttribute("aria-describedby");
}

// Open the form as a confirm screen for an uploaded receipt.
// "receipt" is what the AI read (or null if it couldn't read it).
// "problem" is { title, lines } for the "Check these" box when it couldn't be read.
// Nothing is saved until the person taps Save.
function openReceiptConfirm(path, receipt, problem = null, model = null) {
  scanDraft = null;
  recordAssetId = null;
  editingRecordId = null;
  confirmingReceiptPath = path;
  setReceiptMode(true);
  recordForm.reset();
  recordFormError.textContent = "";
  assetsStatus.textContent = "";

  recordDialogHeading.textContent = "Confirm receipt";
  // Several receipts: "Confirm receipt 2 of 5", Cancel skips just this
  // one, and Stop scanning skips the rest too.
  if (scanTotal > 1) {
    recordDialogHeading.textContent = "Confirm receipt " + scanNumber + " of " + scanTotal;
    cancelRecordBtn.textContent = "Skip this one";
    stopScansBtn.hidden = scanQueue.length === 0;
  }
  saveRecordBtn.textContent = "Save record";
  // The receipt screen isn't tied to one thing yet, so the general words.
  document.querySelector('label[for="record-description"]').textContent = "What was done";
  document.getElementById("record-description").placeholder = "e.g. Oil change";

  // The asset dropdown: a "Choose" prompt, then every asset.
  // Scanned from Home: nothing is picked, so a record can't land on the wrong asset.
  // Scanned from a thing's page: that thing is picked (it can still be changed).
  const prompt = new Option("Choose one", "");
  recordAssetSelect.replaceChildren(prompt);
  for (const asset of allAssets) {
    recordAssetSelect.append(new Option(assetTitle(asset), asset.id));
  }
  if (scanAssetId && assetsById.has(scanAssetId)) recordAssetSelect.value = scanAssetId;
  showMileageFor(null);

  const dateInput = document.getElementById("record-date");
  dateInput.max = todayISO();

  const r = receipt || {};
  const items = Array.isArray(r.line_items) ? r.line_items : [];

  // A date the date box can't show (not YYYY-MM-DD), or one in the future
  // (always a misread), falls back to today.
  const dateIsUsable = isRealDate(r.date) && r.date <= todayISO();
  dateInput.value = dateIsUsable ? r.date : todayISO();

  // "What was done": the AI's short title, e.g. "Oil change".
  // If it didn't give one, a short name made from the line items.
  document.getElementById("record-description").value =
    (typeof r.title === "string" && r.title.trim()) || shortTitle(items);
  document.getElementById("record-cost").value = r.total ?? "";
  document.getElementById("record-shop").value = r.vendor ?? "";
  recordLocationInput.value = r.location ?? "";
  recordMileageInput.value = r.mileage_km ?? "";

  // The tax lines printed on the receipt (shown if it's for a business).
  const taxAmount = (value) => (typeof value === "number" && value >= 0 ? value : null);
  receiptTax = { gst_paid: taxAmount(r.gst_hst), qst_paid: taxAmount(r.qst) };
  taxShareEdited = false;

  // One editable row per line item on the receipt.
  for (const item of items) {
    if (item.description) addLineItemRow(item);
  }
  updateSplit();

  // Tell the person up front if reading failed or something looks off.
  const foundNothing = !r.title && !r.vendor && r.total == null && items.length === 0;
  // Remember what the AI filled in, to see on Save what was kept (scan accuracy).
  if (receipt && model && !problem && !foundNothing) scanDraft = { model, ...readScanFields() };
  if (problem) {
    showReceiptCheck(problem.title, problem.lines);
  } else if (foundNothing) {
    showReceiptCheck("Nothing found on this receipt", ["Is it a clear, flat photo of a whole receipt? Cancel to try again, or type the details in."]);
  } else {
    showFieldWarnings(receiptWarnings(r, items));
  }

  recordDialog.showModal();
  recordAssetSelect.focus(); // the one field the AI can't fill in
}

// Picking an asset can change the split and shows or hides the mileage box.
recordAssetSelect.addEventListener("change", updateSplit);

// Leaving the confirm screen without saving (Cancel button or Escape key).
// The receipt was already uploaded, so delete it again.
function receiptNotSaved() {
  if (!confirmingReceiptPath) return;
  logScanCheck("cancelled");
  receiptWasSkipped = true;
  // The next receipt in a batch waits until this file is removed.
  removingReceipt = removeUnsavedReceipt();
  return removingReceipt;
}

async function removeUnsavedReceipt() {
  const path = confirmingReceiptPath;
  confirmingReceiptPath = null;
  showReceiptStatus("Not saved. Removing the uploaded receipt…");
  const { data, error } = await db.storage.from("receipts").remove([path]);

  // If a security rule says no, remove() lists nothing instead of giving an error.
  if (error || !data || data.length === 0) {
    showReceiptStatus("Not saved, but the uploaded receipt couldn't be removed.", true);
    return;
  }
  showReceiptStatus("Not saved. The uploaded receipt was removed.");
}
recordDialog.addEventListener("cancel", receiptNotSaved); // Escape key, or a click outside

// ---------- Clicking outside a pop-up closes it ----------
// The dark area around a pop-up belongs to the <dialog> itself, so a click
// there has the dialog as its target but lands outside its box. It's treated
// exactly like Escape: a "cancel" event first (so e.g. an unsaved receipt is
// tidied up), then the pop-up closes. The press must also start outside, so
// dragging to select text in a box and letting go outside doesn't close it.
// (On phones pop-ups fill the screen, so there's nothing outside to tap.)
function isOutsideDialog(dialog, event) {
  const box = dialog.getBoundingClientRect();
  return event.clientX < box.left || event.clientX > box.right ||
    event.clientY < box.top || event.clientY > box.bottom;
}

// If a dropdown's list is open, that click only closes the list.
// (Browsers that don't know ":open" show their own list, which already does this.)
const canCheckOpenLists = CSS.supports("selector(select:open)");

let pressStartedOutside = false;
document.addEventListener("pointerdown", (event) => {
  const dialog = event.target;
  const listIsOpen = canCheckOpenLists && document.querySelector("select:open") !== null;
  pressStartedOutside = !listIsOpen && dialog instanceof HTMLDialogElement && dialog.open && isOutsideDialog(dialog, event);
});

document.addEventListener("click", (event) => {
  const dialog = event.target;
  if (!(dialog instanceof HTMLDialogElement) || !dialog.open) return;
  if (!pressStartedOutside || !isOutsideDialog(dialog, event)) return;
  pressStartedOutside = false;
  const cancel = new Event("cancel", { cancelable: true });
  if (dialog.dispatchEvent(cancel)) dialog.close();
});

// After records are deleted, remove their receipt files from storage.
// A split receipt is shared by several records: storage's security rule
// refuses to delete a file that any record still points to, so it stays
// until the last of those records is deleted. That's expected, not an error.
async function removeUnusedReceipts(paths) {
  const unique = [...new Set(paths.filter(Boolean))];
  if (unique.length === 0) return;
  const { error } = await db.storage.from("receipts").remove(unique);
  // The record is already gone, so don't bother the user; just note it.
  if (error) console.warn("Couldn't remove receipt files:", error.message);
}

// Delete a record after asking first.
async function deleteRecord(record) {
  const label = '"' + record.description + '" on ' + record.done_on;
  // A split receipt's file stays while another record still uses it.
  const isShared = Boolean(record.receipt_path) &&
    allRecords.some((other) => other.id !== record.id && other.receipt_path === record.receipt_path);
  const what = "the record " + label + (record.receipt_path && !isShared ? " and its receipt" : "");
  const receiptStays = isShared ? " The receipt stays, because another record uses it." : "";
  if (!confirm("Delete " + what + "? This can't be undone." + receiptStays)) return;

  const { error } = await db.from("maintenance_records").delete().eq("id", record.id);

  if (error) {
    assetsStatus.classList.remove("working");
    assetsStatus.classList.add("error");
    assetsStatus.textContent = "Couldn't delete: " + error.message;
    return;
  }

  await removeUnusedReceipts([record.receipt_path]);

  await loadAssets();
  assetsStatus.classList.remove("error", "working");
  assetsStatus.textContent = "Record deleted.";

  // The record's buttons are gone, so move focus to its thing's ⋯ button.
  // (Add manually is inside that menu, and a closed menu can't take focus.)
  focusInView(`[data-menu-for="${record.asset_id}"]`);
}

cancelRecordBtn.addEventListener("click", () => {
  receiptNotSaved();
  recordDialog.close();
});

// Turn the record form into a row for the database.
// mileage_km starts as null, so a non-vehicle record always saves
// with no mileage (the hidden mileage box isn't sent).
function readRecordForm() {
  const row = { asset_id: recordAssetId, mileage_km: null, location: null, gst_paid: null, qst_paid: null };
  // On the confirm screen, attach the receipt (asset_id comes from the dropdown below).
  if (confirmingReceiptPath) row.receipt_path = confirmingReceiptPath;
  // A checkbox only appears in the form data when ticked, so read it directly.
  row.exclude_from_totals = document.getElementById("record-exclude").checked;
  for (const [key, value] of new FormData(recordForm)) {
    if (key === "exclude_from_totals") continue;
    const text = value.trim();
    if (text === "") row[key] = null;
    else if (key === "mileage_km") row[key] = parseInt(text, 10);
    else if (key === "cost" || key === "gst_paid" || key === "qst_paid") row[key] = Number(text);
    else row[key] = text;
  }
  return row;
}

// Save the record (new or edited).
recordForm.addEventListener("submit", async (event) => {
  event.preventDefault();
  trimTextBoxes(recordForm);
  if (!recordForm.checkValidity()) {
    recordForm.reportValidity();
    return;
  }

  saveRecordBtn.disabled = true;
  recordFormError.textContent = "";

  // household_id is filled in by the database, so we don't send it.
  const row = readRecordForm();
  const editedId = editingRecordId;
  const fromReceipt = Boolean(confirmingReceiptPath);
  // What the confirm screen holds now, before it closes (scan accuracy).
  const scanFinal = fromReceipt && scanDraft ? readScanFields() : null;

  let error;
  let savedAssetIds;
  if (editedId) {
    ({ error } = await db.from("maintenance_records").update(row).eq("id", editedId));
    if (!error) error = await replaceLineItems(recordsById.get(editedId), readAllLineItems());
    savedAssetIds = [row.asset_id];
  } else {
    const toSave = fromReceipt ? receiptRecords(row) : [{ row, items: [] }];
    error = await saveNewRecords(toSave);
    savedAssetIds = toSave.map((record) => record.row.asset_id);
  }

  saveRecordBtn.disabled = false;

  if (error) {
    recordFormError.textContent = "Couldn't save: " + error.message;
    return;
  }

  confirmingReceiptPath = null; // saved, so closing isn't a "Not saved"
  // One of several receipts: closing starts the next one, which shows its own
  // progress, and finishScans sums up at the end. So no message for each.
  const inBatch = fromReceipt && scanTotal > 1;
  if (scanFinal) {
    const hasVehicle = savedAssetIds.some((id) => assetsById.get(id)?.type === "vehicle");
    logScanCheck("saved", scanFinal, hasVehicle);
  }
  recordDialog.close();
  await loadAssets();
  const count = savedAssetIds.length;
  if (!fromReceipt) {
    assetsStatus.classList.remove("error", "working");
    assetsStatus.textContent = editedId ? "Changes saved." : RecordWord(assetsById.get(savedAssetIds[0])) + " added.";
  } else if (!inBatch) {
    const names = savedAssetIds.map((id) => assetTitle(assetsById.get(id)));
    showReceiptStatus(count > 1
      ? count + " records added, each with the receipt attached: " + names.join(", ") + "."
      : "Record added to " + names[0] + ", with the receipt attached.");
  }

  // The page was redrawn, so put focus back where the person was: the
  // Scan button, the record's Edit button, or the thing's ⋯ button.
  if (inBatch) return; // finishScans does it after the last receipt
  if (fromReceipt) focusScanButton();
  else focusInView(editedId ? `[data-edit-record-id="${editedId}"]` : `[data-menu-for="${savedAssetIds[0]}"]`);
});

// Every line item row, in order, as data for the database.
function readAllLineItems() {
  return [...lineItemsList.children].map((row, index) => ({ ...readLineItem(row), position: index }));
}

// Save the edited line items of a saved record.
// Adds the new rows first, then removes the old ones. If removing fails,
// the new rows are taken out again, so items are never lost or doubled.
// Returns the error, or null if it worked (or nothing changed).
async function replaceLineItems(record, items) {
  const oldItems = record.record_line_items || [];
  const asData = (list) => JSON.stringify(list.map((item, index) => ({
    description: item.description,
    item_code: item.item_code ?? null,
    quantity: Number(item.quantity ?? 1),
    unit_price: item.unit_price === null || item.unit_price === undefined ? null : Number(item.unit_price),
    cost: item.cost === null ? null : Number(item.cost),
    position: index,
  })));
  if (asData(oldItems) === asData(items)) return null; // nothing changed

  let newIds = [];
  if (items.length > 0) {
    const added = await db
      .from("record_line_items")
      .insert(items.map((item) => ({ ...item, record_id: record.id })))
      .select("id");
    if (added.error) return added.error;
    newIds = added.data.map((item) => item.id);
  }

  if (oldItems.length > 0) {
    const removed = await db.from("record_line_items").delete().in("id", oldItems.map((item) => item.id));
    if (removed.error) {
      if (newIds.length > 0) await db.from("record_line_items").delete().in("id", newIds);
      return removed.error;
    }
  }
  return null;
}

// Turn the confirm screen into the records to save: one per asset.
// Returns [{ row, items }].
function receiptRecords(row) {
  const groups = groupLineItems();

  // One asset (or no items): one record, using the form's description and total.
  if (groups.length <= 1) {
    const assetId = groups.length === 1 ? groups[0].assetId : row.asset_id;
    return [{ row: { ...row, asset_id: assetId }, items: groups.length === 1 ? groups[0].items : [] }];
  }

  // Split: each asset gets its own items, a short name made from them and
  // their subtotal. Date, shop, notes and the receipt are shared. Mileage only
  // goes on the vehicle (updateSplit allows it only when there's one vehicle).
  // Tax goes on the business parts only.
  const gst = shareTax(row.gst_paid, groups);
  const qst = shareTax(row.qst_paid, groups);
  return groups.map((group) => ({
    row: {
      ...row,
      asset_id: group.assetId,
      description: shortTitle(group.items),
      cost: subtotal(group.items),
      mileage_km: assetsById.get(group.assetId).type === "vehicle" ? row.mileage_km : null,
      location: assetsById.get(group.assetId).type === "vehicle" ? row.location : null,
      gst_paid: gst.get(group.assetId) ?? null,
      qst_paid: qst.get(group.assetId) ?? null,
    },
    items: group.items,
  }));
}

// Save new records, each followed by its line items.
// If anything fails, remove the records saved so far, so nothing is half-saved.
// Returns the error, or null if everything saved.
async function saveNewRecords(toSave) {
  const savedIds = [];
  for (const { row, items } of toSave) {
    // .select() gives back the new record, so we know its id.
    const result = await db.from("maintenance_records").insert(row).select("id").single();
    if (result.error) return undoNewRecords(savedIds, result.error);
    savedIds.push(result.data.id);

    if (items.length > 0) {
      const itemsResult = await db
        .from("record_line_items")
        .insert(items.map((item) => ({ ...item, record_id: result.data.id })));
      if (itemsResult.error) return undoNewRecords(savedIds, itemsResult.error);
    }
  }
  return null;
}

// Deleting a record deletes its line items too (on delete cascade).
async function undoNewRecords(ids, error) {
  if (ids.length > 0) await db.from("maintenance_records").delete().in("id", ids);
  return error;
}

// ---------- Export: print-friendly history ----------
// A plain page with one asset's full history, newest first, grouped by
// year, that prints cleanly or saves as a PDF. No buttons or menus are printed.

const exportView = document.getElementById("export-view");
const exportTitle = document.getElementById("export-title");
const exportFrom = document.getElementById("export-from");
const exportTo = document.getElementById("export-to");

// Which asset the date range was picked for. Opening another asset's
// export starts again with all dates.
let exportRangeAssetId = null;

document.getElementById("print-btn").addEventListener("click", () => window.print());

// Changing a date redraws the page with just that range.
function rerenderExport() {
  const asset = assetsById.get(routeExportId());
  if (asset) renderExport(asset);
}
exportFrom.addEventListener("change", rerenderExport);
exportTo.addEventListener("change", rerenderExport);
document.getElementById("export-range-clear").addEventListener("click", () => {
  exportFrom.value = "";
  exportTo.value = "";
  rerenderExport();
});

function renderExport(asset) {
  if (exportRangeAssetId !== asset.id) {
    exportRangeAssetId = asset.id;
    exportFrom.value = "";
    exportTo.value = "";
  }

  document.getElementById("export-type").textContent = TYPE_LABELS[asset.type];
  exportTitle.textContent = assetTitle(asset);
  document.getElementById("export-details").replaceChildren(
    ...assetDetails(asset).map((text) => makeMeta(text, "asset-detail"))
  );
  document.getElementById("export-back").href = "#asset/" + asset.id;
  document.getElementById("export-back-label").textContent = "Back to " + assetTitle(asset);

  const allForAsset = recordsFor(asset.id);
  const summary = document.getElementById("export-summary");
  const history = document.getElementById("export-history");

  if (allForAsset === null) {
    summary.textContent = "";
    history.replaceChildren(makeMeta("History couldn't load. Try refreshing the page."));
    return;
  }

  // Only the records inside the date range (dates are YYYY-MM-DD, so
  // comparing them as text puts them in date order).
  const from = exportFrom.value;
  const to = exportTo.value;
  const records = allForAsset.filter((record) =>
    (!from || record.done_on >= from) && (!to || record.done_on <= to)
  );

  // e.g. "3 records from 2025-04-02 to 2026-12-10 · $412.50 in total · Exported 2026-12-14 from Grommet"
  // With a range: "Showing 2026-01-01 to 2026-12-31 · 2 records · …"
  const parts = [];
  if (from || to) {
    parts.push("Showing " + (from && to ? from + " to " + to : from ? "from " + from : "up to " + to));
    parts.push(plural(records.length, recordWord(asset)));
  } else {
    parts.push(plural(records.length, recordWord(asset)));
    if (records.length > 0) parts[0] += " from " + records.at(-1).done_on + " to " + records[0].done_on;
  }
  const total = subtotal(records.filter(countsInTotals)); // the same records the table adds up
  if (total !== null) parts.push(moneyFormat.format(total) + " in total");
  parts.push("Exported " + todayISO() + " from Grommet");
  summary.textContent = parts.join(" · ");

  let empty = "No records yet.";
  if (from && to && from > to) empty = "The From date is after the To date.";
  else if (from || to) empty = "No records in these dates.";
  history.replaceChildren(
    records.length === 0 ? makeMeta(empty) : buildExportTable(asset, records)
  );

  // The table's title, above the scrolling box (hidden when there's no table).
  const tableTitle = document.getElementById("export-table-title");
  tableTitle.textContent = exportTableTitle(asset);
  tableTitle.hidden = records.length === 0;
}

// "Maintenance history by year, newest first" (or "Expenses …").
function exportTableTitle(asset) {
  return (hasExpenses(asset) ? "Expenses" : "Maintenance history") + " by year, newest first";
}

// The table: one section per year, newest first. Each record has a row,
// then a row per line item underneath, then the year's subtotal.
// Columns: Date, Work done, Shop, Mileage (vehicles), Qty, Unit price, Total.
function buildExportTable(asset, records) {
  const isVehicle = asset.type === "vehicle";
  const table = document.createElement("table");
  table.className = "export-table";

  // The caption names the table for screen readers; the visible title is
  // the heading above the scrolling box, so it doesn't scroll away.
  const caption = document.createElement("caption");
  caption.className = "visually-hidden";
  caption.textContent = exportTableTitle(asset);
  table.append(caption);

  const headings = ["Date", hasExpenses(asset) ? "Expense" : "Work done", "Shop"];
  if (isVehicle) headings.push("Mileage");
  headings.push("Qty", "Unit price", "Total");
  const numberColumns = ["Mileage", "Qty", "Unit price", "Total"];
  const headRow = document.createElement("tr");
  for (const text of headings) {
    const th = document.createElement("th");
    th.scope = "col";
    th.textContent = text;
    if (numberColumns.includes(text)) th.className = "number";
    headRow.append(th);
  }
  table.createTHead().append(headRow);

  // Add one row of cells. A null value leaves the cell empty.
  function addRow(section, className, values) {
    const row = section.insertRow();
    if (className) row.className = className;
    headings.forEach((heading, i) => {
      const td = row.insertCell();
      const value = values[i];
      if (value instanceof Node) td.append(value);
      else if (value !== null && value !== undefined) td.textContent = value;
      if (numberColumns.includes(heading) || heading === "Date") td.classList.add("nowrap");
      if (numberColumns.includes(heading)) td.classList.add("number");
    });
    return row;
  }
  const money = (amount) => (amount === null || amount === undefined ? null : moneyFormat.format(amount));

  // A row that spans every column, e.g. the year heading or its subtotal.
  function addSpanRow(section, className, label, amount) {
    const row = section.insertRow();
    row.className = className;
    const th = document.createElement("th");
    th.scope = amount === undefined ? "rowgroup" : "row";
    th.colSpan = amount === undefined ? headings.length : headings.length - 1;
    th.textContent = label;
    row.append(th);
    if (amount !== undefined) {
      const td = row.insertCell();
      td.className = "number nowrap";
      td.textContent = money(amount) ?? "";
    }
  }

  // Businesses: "2026 GST/HST paid" and "2026 QST paid", under the total.
  function addTaxRows(section, period, periodRecords) {
    if (asset.type !== "business") return;
    for (const [name, field] of [["GST/HST", "gst_paid"], ["QST", "qst_paid"]]) {
      const amount = taxTotal(periodRecords, field);
      if (amount !== null) addSpanRow(section, "export-subtotal", period + " " + name + " paid", amount);
    }
  }

  // Records are newest first, so years come out newest first too.
  const years = [];
  for (const record of records) {
    const year = record.done_on.slice(0, 4);
    if (years.at(-1)?.year !== year) years.push({ year, records: [] });
    years.at(-1).records.push(record);
  }

  for (const { year, records: yearRecords } of years) {
    const section = table.createTBody();
    addSpanRow(section, "export-year", year);

    for (const record of yearRecords) {
      // Work done: the description, then notes and a receipt note.
      const work = document.createElement("div");
      const title = document.createElement("strong");
      title.textContent = record.description;
      work.append(title);
      if (asset.type === "business" && taxText(record)) work.append(makeMeta("Tax paid: " + taxText(record), "export-note"));
      if (record.notes) work.append(makeMeta(record.notes, "export-note"));
      if (record.receipt_path) work.append(makeMeta("Receipt on file", "export-note"));
      if (!countsInTotals(record)) work.append(makeMeta("Not in totals", "export-note"));

      // Shop, with its city under it
      let shopCell = record.shop || null;
      if (record.location) {
        shopCell = document.createElement("div");
        if (record.shop) shopCell.append(record.shop);
        shopCell.append(makeMeta(record.location, "export-note"));
      }
      const values = [record.done_on, work, shopCell];
      if (isVehicle) values.push(record.mileage_km !== null ? numberFormat.format(record.mileage_km) + " km" : null);
      values.push(null, null, money(record.cost));
      addRow(section, "export-record", values);

      // One row per line item, indented under the record.
      for (const item of record.record_line_items || []) {
        const name = document.createElement("div");
        name.textContent = item.description;
        if (item.item_code) name.append(makeMeta(item.item_code, "export-note"));
        const qty = Number(item.quantity ?? 1);
        // Items saved before quantities existed have no unit price: with a
        // quantity of 1, the price for one is the line's total.
        const unitPrice = item.unit_price ?? (qty === 1 ? item.cost : null);

        const itemValues = [null, name, null];
        if (isVehicle) itemValues.push(null);
        itemValues.push(numberFormat.format(qty), money(unitPrice), money(item.cost));
        addRow(section, "export-item", itemValues);
      }
    }

    addSpanRow(section, "export-subtotal", year + " total", subtotal(yearRecords.filter(countsInTotals)));
    addTaxRows(section, year, yearRecords);
  }

  // The grand total, when there's more than one year.
  if (years.length > 1) {
    const foot = table.createTFoot();
    addSpanRow(foot, "export-grand-total", "Total, all years", subtotal(records.filter(countsInTotals)));
    addTaxRows(foot, "All years:", records);
  }
  return table;
}

// ---------- Reminders ----------
// A reminder repeats every X months, every X km (vehicles), or both.
// We store when it's next due (a date and/or a mileage), and it shows in
// "Due soon" when that's within 30 days or 1,000 km, or already past.

const DUE_SOON_DAYS = 30;
const DUE_SOON_KM = 1000;

const dueSoon = document.getElementById("due-soon");
const assetReminders = document.getElementById("asset-reminders");
const addReminderBtn = document.getElementById("add-reminder-btn");
const reminderDialog = document.getElementById("reminder-dialog");
const reminderDialogHeading = document.getElementById("reminder-dialog-heading");
const reminderForm = document.getElementById("reminder-form");
const reminderFormError = document.getElementById("reminder-form-error");
const saveReminderBtn = document.getElementById("save-reminder-btn");
const reminderKmField = document.getElementById("reminder-km-field");
const reminderLastKmField = document.getElementById("reminder-last-km-field");
const reminderLastDoneField = document.getElementById("reminder-last-done-field");
const reminderNextDueField = document.getElementById("reminder-next-due-field");
const reminderNextKmField = document.getElementById("reminder-next-km-field");

// Turn a YYYY-MM-DD string into a local date (at midnight), and back.
function parseISODate(text) {
  const [year, month, day] = text.split("-").map(Number);
  return new Date(year, month - 1, day);
}
function toISODate(date) {
  const month = String(date.getMonth() + 1).padStart(2, "0");
  const day = String(date.getDate()).padStart(2, "0");
  return date.getFullYear() + "-" + month + "-" + day;
}

// True for a full date that exists: not "2024-05" or "2026-02-31".
function isRealDate(text) {
  return /^\d{4}-\d{2}-\d{2}$/.test(text || "") && toISODate(parseISODate(text)) === text;
}

// Add months to a date. Jan 31 + 1 month gives Feb 28 (or 29), not March 3.
function addMonths(isoDate, months) {
  const start = parseISODate(isoDate);
  const target = new Date(start.getFullYear(), start.getMonth() + months, 1);
  const lastDay = new Date(target.getFullYear(), target.getMonth() + 1, 0).getDate();
  target.setDate(Math.min(start.getDate(), lastDay));
  return toISODate(target);
}

// Days from today until a date: 0 is today, negative is in the past.
function daysUntil(isoDate) {
  const msPerDay = 24 * 60 * 60 * 1000;
  return Math.round((parseISODate(isoDate) - parseISODate(todayISO())) / msPerDay);
}

// Work out how close a reminder is to being due.
//   days:   days until the due date (null if it doesn't repeat by time)
//   kmLeft: km until the due mileage (null if not by km, or the car has no mileage yet)
function reminderTiming(reminder) {
  const asset = assetsById.get(reminder.asset_id);
  const days = reminder.next_due_on ? daysUntil(reminder.next_due_on) : null;
  const kmLeft = reminder.next_due_km !== null && asset && asset.mileage_km !== null
    ? reminder.next_due_km - asset.mileage_km
    : null;
  return {
    days,
    kmLeft,
    isDueSoon: (days !== null && days <= DUE_SOON_DAYS) || (kmLeft !== null && kmLeft <= DUE_SOON_KM),
    isOverdue: (days !== null && days < 0) || (kmLeft !== null && kmLeft < 0),
    // For sorting: roughly 1,000 km counts the same as 30 days.
    sortKey: Math.min(
      days ?? Infinity,
      kmLeft !== null ? (kmLeft * DUE_SOON_DAYS) / DUE_SOON_KM : Infinity
    ),
  };
}

function plural(count, word) {
  return numberFormat.format(count) + " " + word + (count === 1 ? "" : "s");
}

// e.g. "Due 2026-10-15 (in 12 days) or at 90,000 km (1,200 km to go)"
function reminderDueText(reminder) {
  const { days, kmLeft } = reminderTiming(reminder);
  const parts = [];
  if (reminder.next_due_on) {
    let when;
    if (days === 0) when = "today";
    else if (days > 0) when = "in " + plural(days, "day");
    else when = plural(-days, "day") + " ago";
    parts.push(reminder.next_due_on + " (" + when + ")");
  }
  if (reminder.next_due_km !== null) {
    let km = "at " + numberFormat.format(reminder.next_due_km) + " km";
    if (kmLeft !== null) {
      km += kmLeft >= 0
        ? " (" + numberFormat.format(kmLeft) + " km to go)"
        : " (" + numberFormat.format(-kmLeft) + " km over)";
    }
    parts.push(km);
  }
  return "Due " + parts.join(" or ");
}

// e.g. "Every 6 months or 8,000 km"
function reminderRepeatText(reminder) {
  const parts = [];
  if (reminder.every_months) parts.push(monthsText(reminder.every_months));
  if (reminder.every_km) parts.push(numberFormat.format(reminder.every_km) + " km");
  return "Every " + parts.join(" or ");
}

// "year" for 12 months, otherwise e.g. "3 months".
function monthsText(months) {
  return months === 12 ? "year" : plural(months, "month");
}

// One reminder on an asset's page: title, how often, a status badge,
// then Mark done, Edit and Delete.
function buildReminderItem(reminder) {
  const timing = reminderTiming(reminder);
  const li = document.createElement("li");
  li.className = "reminder-item";

  const row = document.createElement("div");
  row.className = "ui-row";
  const text = document.createElement("div");
  text.className = "ui-row-text";
  const title = document.createElement("span");
  title.className = "ui-row-title";
  title.textContent = reminder.title;
  const subtitle = document.createElement("span");
  subtitle.className = "ui-row-subtitle";
  subtitle.textContent = reminderRepeatText(reminder) + ". " + reminderDueText(reminder) + ".";
  text.append(title, subtitle);

  // The badge says the status in words ("3 days late"), not by colour alone.
  const badge = document.createElement("span");
  badge.className = dueBadgeClass(timing);
  badge.textContent = dueBadgeText({ reminder, timing });
  row.append(text, badge);

  const actions = document.createElement("div");
  actions.className = "record-actions reminder-actions";
  actions.append(
    makeButton("Mark done", "ui-button-secondary", { doneReminderId: reminder.id }, "Mark done: " + reminder.title),
    makeButton("Edit", "ui-button-secondary", { editReminderId: reminder.id }, "Edit reminder: " + reminder.title),
    makeButton("Delete", "ui-button-danger", { deleteReminderId: reminder.id }, "Delete reminder: " + reminder.title)
  );
  li.append(row, actions);
  return li;
}

// ---------- Home and Reminders tabs ----------

// Every reminder whose asset we know about, with its timing, soonest first.
function remindersWithTiming() {
  return allReminders
    .filter((reminder) => assetsById.has(reminder.asset_id))
    .map((reminder) => ({ reminder, timing: reminderTiming(reminder) }))
    .sort((a, b) => a.timing.sortKey - b.timing.sortKey);
}

// Short status for a badge, e.g. "3 days late", "Today", "In 9 days",
// "1,200 km to go", or for later ones the due date or mileage.
function dueBadgeText({ reminder, timing }) {
  const { days, kmLeft } = timing;
  if (days !== null && days < 0) return plural(-days, "day") + " late";
  if (kmLeft !== null && kmLeft < 0) return numberFormat.format(-kmLeft) + " km over";
  if (days === 0) return "Today";
  if (timing.isDueSoon) {
    if (days !== null && days <= DUE_SOON_DAYS) return "In " + plural(days, "day");
    return numberFormat.format(kmLeft) + " km to go";
  }
  if (reminder.next_due_on) return reminder.next_due_on;
  return "At " + numberFormat.format(reminder.next_due_km) + " km";
}

// Late is red, due soon is amber, later is grey. Each says so in words
// too ("late", "In 9 days"), so nobody has to rely on the colour.
function dueBadgeClass(timing) {
  if (timing.isOverdue) return "ui-badge ui-badge-late";
  if (timing.isDueSoon) return "ui-badge ui-badge-soon";
  return "ui-badge ui-badge-later";
}

// Each asset type's picture, drawn like Grommy (the logo): cream and warm
// shapes with thick dark outlines, sitting on the coloured tile.
// Drawn on a 32 × 32 grid. Colours: outline #1B1B1F, cream #FFF1DC,
// window blue #CFE8FF, Grommy red #E4574A, gold #D99A2B and #F4CF7A.
const TYPE_STICKERS = {
  vehicle:
    '<path d="M9 13.5 11.4 8h9.2l2.4 5.5Z" fill="#CFE8FF"/>' +
    '<rect x="4" y="13.5" width="24" height="8" rx="3" fill="#FFF1DC"/>' +
    '<circle cx="24.5" cy="17" r="1.4" fill="#F4CF7A" stroke="none"/>' +
    '<circle cx="10" cy="22" r="3.2" fill="#1B1B1F"/><circle cx="22" cy="22" r="3.2" fill="#1B1B1F"/>' +
    '<circle cx="10" cy="22" r="1.1" fill="#FFF1DC" stroke="none"/><circle cx="22" cy="22" r="1.1" fill="#FFF1DC" stroke="none"/>',
  home:
    '<rect x="7.5" y="14" width="17" height="12.5" fill="#FFF1DC"/>' +
    '<path d="M4.5 15.5 16 5.5l11.5 10Z" fill="#E4574A"/>' +
    '<rect x="13.5" y="18.5" width="5" height="8" fill="#D99A2B"/>' +
    '<rect x="20" y="17.5" width="3" height="3" fill="#CFE8FF" stroke-width="1.6"/>',
  other:
    '<path d="M5 11 16 6l11 5-11 5Z" fill="#FFF6E6"/>' +
    '<path d="M5 11 16 16v10.5L5 21.5Z" fill="#FFF1DC"/>' +
    '<path d="M27 11 16 16v10.5l11-5Z" fill="#F4CF7A"/>' +
    '<path d="M10.5 8.5 21.5 13.5v3.5" fill="none" stroke="#D99A2B" stroke-width="2"/>',
  hobby:
    '<path d="M16 5C9.4 5 4.5 9.8 4.5 15.6c0 5.6 4.6 10.4 10.6 10.4 2 0 2.9-1 2.9-2.3 0-1.8-1.6-2.4-1.6-3.9 0-1.3 1-2.2 2.5-2.2h3c3.8 0 6.6-2.4 6.6-6C28.5 9.4 22.9 5 16 5Z" fill="#FFF1DC"/>' +
    '<circle cx="10.5" cy="15" r="2.1" fill="#E4574A"/>' +
    '<circle cx="13" cy="9.8" r="2.1" fill="#F4CF7A"/>' +
    '<circle cx="19" cy="9.3" r="2.1" fill="#34A06A"/>' +
    '<circle cx="23.6" cy="13" r="2.1" fill="#0A66D6"/>',
  pet:
    // A paw print
    '<ellipse cx="16" cy="21" rx="6.5" ry="5.5" fill="#FFF1DC"/>' +
    '<ellipse cx="8" cy="14" rx="2.6" ry="3.2" fill="#D99A2B"/>' +
    '<ellipse cx="12.6" cy="8.6" rx="2.6" ry="3.2" fill="#D99A2B"/>' +
    '<ellipse cx="19.4" cy="8.6" rx="2.6" ry="3.2" fill="#D99A2B"/>' +
    '<ellipse cx="24" cy="14" rx="2.6" ry="3.2" fill="#D99A2B"/>',
  electronics:
    // A laptop
    '<rect x="7" y="7" width="18" height="13" rx="2" fill="#FFF1DC"/>' +
    '<rect x="10" y="10" width="12" height="7" rx="1" fill="#CFE8FF" stroke-width="1.6"/>' +
    '<path d="M4 23h24l-2 3.5H6Z" fill="#F4CF7A"/>',
  medical:
    // A first-aid kit with a red cross
    '<rect x="11.5" y="5.5" width="9" height="5" rx="1.5" fill="none"/>' +
    '<rect x="4.5" y="9.5" width="23" height="17" rx="3" fill="#FFF1DC"/>' +
    '<path d="M14 13h4v3.5h3.5v4H18V24h-4v-3.5h-3.5v-4H14Z" fill="#E4574A" stroke-width="1.6"/>',
  business:
    // A shop with a striped awning
    '<rect x="6.5" y="13" width="19" height="13.5" fill="#FFF1DC"/>' +
    '<rect x="9.5" y="17.5" width="6" height="5" fill="#CFE8FF" stroke-width="1.6"/>' +
    '<rect x="18.5" y="17.5" width="4.5" height="9" fill="#D99A2B" stroke-width="1.6"/>' +
    '<path d="M7 5.5h18l3 6.5a3 3 0 0 1-6 0 3 3 0 0 1-6 0 3 3 0 0 1-6 0 3 3 0 0 1-6 0Z" fill="#E4574A"/>' +
    '<path d="M12 5.5 10 12a3 3 0 0 0 6 0V5.5ZM20 5.5 22 12a3 3 0 0 0 6 0l-3-6.5Z" fill="#FFF1DC"/>',
};

// A sticker picture (above) as an SVG. Every shape gets the dark outline
// unless it says otherwise.
function makeSticker(shapes, size) {
  // Our own fixed shapes, never anything people typed, so innerHTML is safe here.
  const svg = document.createElementNS("http://www.w3.org/2000/svg", "svg");
  svg.setAttribute("width", size);
  svg.setAttribute("height", size);
  svg.setAttribute("viewBox", "0 0 32 32");
  svg.setAttribute("stroke", "#1B1B1F");
  svg.setAttribute("stroke-width", "2.2");
  svg.setAttribute("stroke-linecap", "round");
  svg.setAttribute("stroke-linejoin", "round");
  svg.setAttribute("aria-hidden", "true");
  svg.setAttribute("focusable", "false");
  svg.innerHTML = shapes;
  return svg;
}

function makeIcon(paths, size) {
  // Our own fixed icon shapes, never anything people typed, so innerHTML is safe here.
  const svg = document.createElementNS("http://www.w3.org/2000/svg", "svg");
  svg.setAttribute("width", size);
  svg.setAttribute("height", size);
  svg.setAttribute("viewBox", "0 0 24 24");
  svg.setAttribute("fill", "none");
  svg.setAttribute("stroke", "currentColor");
  svg.setAttribute("stroke-width", "2.4");     /* chunky, like the logo */
  svg.setAttribute("stroke-linecap", "round");
  svg.setAttribute("stroke-linejoin", "round");
  svg.setAttribute("aria-hidden", "true");
  svg.setAttribute("focusable", "false");
  svg.innerHTML = paths;
  return svg;
}

// A coloured square with the asset type's icon. small: the 36px size.
// Records imported from a CARFAX report get this tile instead of their
// thing's: a clipboard with a tick. Screen readers hear "From a CARFAX report".
const CARFAX_STICKER =
  '<rect x="6.5" y="6" width="19" height="22" rx="2.5" fill="#FFF1DC"/>' +
  '<rect x="11.5" y="3.5" width="9" height="5" rx="1.5" fill="#D99A2B"/>' +
  '<path d="M10.5 14h11M10.5 18.5h7" fill="none" stroke-width="2"/>' +
  '<circle cx="21.5" cy="23" r="4" fill="#34A06A"/>' +
  '<path d="m19.8 23 1.2 1.2 2.2-2.4" fill="none" stroke="#FFFFFF" stroke-width="1.6"/>';

function makeCarfaxTile() {
  const tile = document.createElement("span");
  tile.className = "ui-tile ui-tile-carfax";
  tile.setAttribute("role", "img");
  tile.setAttribute("aria-label", "From a CARFAX report");
  tile.append(makeSticker(CARFAX_STICKER, 32));
  return tile;
}

// ---------- Service stickers ----------
// A record's tile shows what was done (a tooth, an oil can, a filament
// spool) instead of its thing's picture, when its words say so. The tile
// keeps its thing's colour, so History still shows which kind of thing.
// Same drawing style as TYPE_STICKERS: 32×32, dark outlines, warm fills.
const SERVICE_STICKERS = {
  oil:
    // An oil can with a drop at the spout
    '<rect x="8.5" y="8" width="6" height="4" rx="1" fill="#D99A2B"/>' +
    '<path d="M4.5 12h14l8.5-5v3.5l-6.5 7V26h-16Z" fill="#F4CF7A"/>' +
    '<path d="M26.5 16s-2.2 2.6-2.2 4.1a2.2 2.2 0 0 0 4.4 0c0-1.5-2.2-4.1-2.2-4.1Z" fill="#1B1B1F" stroke-width="1.4"/>',
  tires:
    '<circle cx="16" cy="16" r="11.5" fill="#1B1B1F"/>' +
    '<circle cx="16" cy="16" r="5.5" fill="#CFE8FF"/>' +
    '<circle cx="16" cy="16" r="1.6" fill="#1B1B1F" stroke="none"/>' +
    '<path d="M16 5.5v2.5M16 24v2.5M5.5 16H8M24 16h2.5" fill="none" stroke="#FFF1DC" stroke-width="1.6"/>',
  brakes:
    '<circle cx="14" cy="18" r="10" fill="#CFE8FF"/>' +
    '<circle cx="14" cy="18" r="3.5" fill="#FFF1DC"/>' +
    '<circle cx="14" cy="11" r="1" fill="#1B1B1F" stroke="none"/><circle cx="7" cy="18" r="1" fill="#1B1B1F" stroke="none"/>' +
    '<circle cx="14" cy="25" r="1" fill="#1B1B1F" stroke="none"/>' +
    '<path d="M19 5.5a13 13 0 0 1 8.5 9.5l-4.5 1a8.5 8.5 0 0 0-5.5-6.3Z" fill="#E4574A"/>',
  battery:
    '<rect x="8" y="6.5" width="4" height="3.5" fill="#E4574A"/>' +
    '<rect x="20" y="6.5" width="4" height="3.5" fill="#1B1B1F"/>' +
    '<rect x="4" y="10" width="24" height="16" rx="2.5" fill="#F4CF7A"/>' +
    '<path d="M8 18h5M10.5 15.5v5M19 18h5" fill="none"/>',
  wash:
    '<path d="M13 4s-7.5 8.5-7.5 14a7.5 7.5 0 0 0 15 0C20.5 12.5 13 4 13 4Z" fill="#CFE8FF"/>' +
    '<path d="M9.5 18.5a3.5 3.5 0 0 0 3 3.2" fill="none" stroke="#FFFFFF" stroke-width="2"/>' +
    '<circle cx="24" cy="9" r="3" fill="#FFF1DC"/><circle cx="25.5" cy="19" r="2.2" fill="#FFF1DC"/>',
  wrench:
    '<path d="M21.5 4a6.5 6.5 0 0 0-6.1 8.7L5.6 22.5a2.8 2.8 0 0 0 4 4l9.8-9.8A6.5 6.5 0 0 0 28 10.5l-3.8 3.8-3.6-.9-.9-3.6L23.5 6a6.5 6.5 0 0 0-2-2Z" fill="#CFE8FF"/>' +
    '<circle cx="8" cy="24" r="1" fill="#1B1B1F" stroke="none"/>',
  purchase:
    // A price tag
    '<path d="M4.5 15V6A1.5 1.5 0 0 1 6 4.5h9l12.5 12.5a1.5 1.5 0 0 1 0 2.1l-8.4 8.4a1.5 1.5 0 0 1-2.1 0Z" fill="#F4CF7A"/>' +
    '<circle cx="10" cy="10" r="2.2" fill="#FFF1DC"/>',
  subscription:
    // Two arrows going round
    '<circle cx="16" cy="16" r="11.5" fill="#FFF1DC"/>' +
    '<path d="M22.5 13a7 7 0 0 0-12.8-2M9.5 19a7 7 0 0 0 12.8 2" fill="none" stroke="#0A66D6" stroke-width="2.4"/>' +
    '<path d="m9 7.5.6 3.6 3.6-.6M23 24.5l-.6-3.6-3.6.6" fill="none" stroke="#0A66D6" stroke-width="2.4"/>',
  inspection:
    // A magnifying glass with a tick
    '<path d="m19.5 19.5 7 7" stroke-width="3.6"/>' +
    '<circle cx="13.5" cy="13.5" r="8.5" fill="#CFE8FF"/>' +
    '<path d="m9.8 13.5 2.6 2.6 4.6-5" fill="none" stroke="#34A06A" stroke-width="2.4"/>',
  tooth:
    '<path d="M10 5c-3.2 0-5.5 2.6-5.5 6.2 0 3 1.6 5 2.6 7.6C8 21.5 8.3 27 11 27c2.3 0 2.2-6.2 5-6.2s2.7 6.2 5 6.2c2.7 0 3-5.5 4-8.2 1-2.6 2.5-4.6 2.5-7.6C27.5 7.6 25.2 5 22 5c-2.6 0-3.6 1.6-6 1.6S12.6 5 10 5Z" fill="#FFFFFF"/>' +
    '<path d="M8.5 11a3 3 0 0 1 2.8-2.8" fill="none" stroke="#CFE8FF" stroke-width="2"/>',
  vaccine:
    // A syringe
    '<g transform="rotate(45 16 16)">' +
    '<rect x="12" y="15" width="8" height="7" fill="#E4574A" stroke="none"/>' +
    '<rect x="12" y="8" width="8" height="14" rx="1.5" fill="none"/>' +
    '<path d="M12 12h3.5M12 15.5h3.5" fill="none" stroke-width="1.6"/>' +
    '<path d="M9.5 8h13M16 8V3.5M13 3.5h6M16 22v6.5" fill="none"/></g>',
  pills:
    '<g transform="rotate(-45 16 16)">' +
    '<rect x="5" y="11" width="22" height="10" rx="5" fill="#FFFFFF"/>' +
    '<path d="M16 11h6a5 5 0 0 1 0 10h-6Z" fill="#E4574A"/>' +
    '<rect x="5" y="11" width="22" height="10" rx="5" fill="none"/></g>',
  eyes:
    // Glasses
    '<path d="M4 18 2.8 11.5M28 18l1.2-6.5M14 18c1-1.4 3-1.4 4 0" fill="none"/>' +
    '<circle cx="9" cy="18" r="5" fill="#CFE8FF"/><circle cx="23" cy="18" r="5" fill="#CFE8FF"/>',
  checkup:
    // A stethoscope
    '<path d="M8 5v6a6 6 0 0 0 12 0V5" fill="none" stroke-width="2.4"/>' +
    '<path d="M14 17v2.5a6 6 0 0 0 12 0V18" fill="none" stroke-width="2.4"/>' +
    '<circle cx="26" cy="15" r="3" fill="#E4574A"/>' +
    '<circle cx="8" cy="4.5" r="1.4" fill="#1B1B1F" stroke="none"/><circle cx="20" cy="4.5" r="1.4" fill="#1B1B1F" stroke="none"/>',
  grooming:
    // Scissors
    '<path d="M11.5 19.5 22 5M20.5 19.5 10 5" fill="none" stroke-width="2.4"/>' +
    '<circle cx="9" cy="23" r="4" fill="#E4574A"/><circle cx="23" cy="23" r="4" fill="#E4574A"/>',
  food:
    // A pet bowl with kibble
    '<circle cx="12" cy="11" r="2" fill="#D99A2B"/><circle cx="17" cy="9.5" r="2" fill="#D99A2B"/><circle cx="21" cy="12" r="2" fill="#D99A2B"/>' +
    '<path d="M4 15h24l-2.5 9.5a2 2 0 0 1-2 1.5h-15a2 2 0 0 1-2-1.5Z" fill="#E4574A"/>',
  filament:
    // A spool with a loose strand
    '<path d="M23 21c2.5 2 4 3.5 5 6" fill="none" stroke="#34A06A" stroke-width="2.4"/>' +
    '<circle cx="15" cy="15" r="11" fill="#FFF1DC"/>' +
    '<circle cx="15" cy="15" r="7.5" fill="#34A06A"/>' +
    '<circle cx="15" cy="15" r="2.8" fill="#FFF1DC"/>',
  printer:
    // A 3D printer: frame, print head, a print on the bed
    '<rect x="5" y="4.5" width="22" height="23" rx="2" fill="#FFF1DC"/>' +
    '<path d="M5 9h22M8 23.5h16" fill="none"/>' +
    '<rect x="13" y="9" width="6" height="5" fill="#D99A2B"/>' +
    '<path d="M16 14v2" fill="none"/>' +
    '<path d="M11.5 23.5v-3.5h9v3.5Z" fill="#34A06A"/>',
  plumbing:
    // A tap and a drop
    '<path d="M6 12h12a5 5 0 0 1 5 5v2h-4v-2a1 1 0 0 0-1-1H6Z" fill="#CFE8FF"/>' +
    '<path d="M11 12V8M8 8h6" fill="none"/>' +
    '<path d="M21 22.5s-2 2.4-2 3.8a2 2 0 0 0 4 0c0-1.4-2-3.8-2-3.8Z" fill="#0A66D6" stroke-width="1.6"/>',
  heating:
    // A flame
    '<path d="M16 4c1 4 6.5 6.5 6.5 13.5a6.5 6.5 0 0 1-13 0c0-3.2 1.6-4.8 2.7-6.4.4 2 1.5 3.2 2.6 3.2C14.3 10 15 7 16 4Z" fill="#E4574A"/>' +
    '<path d="M16 19.5c1 1.5 2.6 2.6 2.6 4.2a2.6 2.6 0 0 1-5.2 0c0-1.6 1.6-2.7 2.6-4.2Z" fill="#F4CF7A" stroke-width="1.6"/>',
  electrical:
    // A lightning bolt
    '<path d="M18 3 7 18h7l-2 11 11-15h-7Z" fill="#F4CF7A"/>',
  garden:
    // A leaf
    '<path d="M6 26C6 13 13 6 27 5c0 14-7 21-21 21Z" fill="#34A06A"/>' +
    '<path d="M6 26 18 14" fill="none" stroke="#FFF1DC" stroke-width="2"/>',
  // The next five are for small businesses (see BUSINESS_WORDS)
  advertising:
    // A megaphone
    '<path d="M9.5 19.5 11.5 27h4l-1.8-7Z" fill="#D99A2B"/>' +
    '<path d="M5 13h7l13-7v20l-13-7H5Z" fill="#FFF1DC"/>' +
    '<path d="M5 13h7v6H5Z" fill="#E4574A"/>',
  fees:
    // A document with a seal
    '<path d="M7 4.5h12l6 6v17H7Z" fill="#FFF1DC"/>' +
    '<path d="M19 4.5v6h6" fill="#F4CF7A"/>' +
    '<path d="M11 14h9M11 18h5" fill="none" stroke-width="1.8"/>' +
    '<circle cx="20" cy="22" r="3" fill="#E4574A" stroke-width="1.8"/>',
  software:
    // A browser window
    '<rect x="4.5" y="6.5" width="23" height="19" rx="2.5" fill="#CFE8FF"/>' +
    '<path d="M4.5 12V9A2.5 2.5 0 0 1 7 6.5h18A2.5 2.5 0 0 1 27.5 9v3Z" fill="#E4574A"/>' +
    '<path d="m13 16-3 3 3 3M19 16l3 3-3 3" fill="none"/>',
  travel:
    // A suitcase
    '<path d="M12 10V6h8v4" fill="none"/>' +
    '<rect x="4.5" y="10" width="23" height="16" rx="2.5" fill="#F4CF7A"/>' +
    '<path d="M10.5 10v16M21.5 10v16" fill="none" stroke="#D99A2B"/>',
  supplies:
    // A pencil
    '<path d="m6 26 2-7L21 6l5 5-13 13Z" fill="#F4CF7A"/>' +
    '<path d="m6 26 2-7 5 5Z" fill="#FFF1DC"/>' +
    '<path d="m18 9 3-3 5 5-3 3Z" fill="#E4574A"/>',
};

// Which words pick which sticker, tried in this order: the first match
// wins, so specific words ("dental", "filament") come before general ones
// ("service"). Each pattern only matches at the start of a word.
const SERVICE_WORDS = [
  ["tooth", /\b(dental|dentist|teeth|tooth|orthodon|hygienist)/],
  ["vaccine", /\b(flu shot|vaccin|immuni[sz]|booster|rabies|shots?\b)/],
  ["eyes", /\b(optometr|optician|eye exam|eyeglass|glasses|contact lens|ophthalm)/],
  ["filament", /\b(filament|pla\b|pla\+|petg|abs\b|tpu\b)/],
  ["printer", /\b(3d print|printer|build plate|nozzle|hotend)/],
  ["pills", /\b(prescription|pharmac|medication|medicine|supplement|vitamin|pills?\b)/],
  ["checkup", /\b(doctor|physician|clinic|check-?up|vet\b|vets\b|veterinar|physio|chiropract|massage|appointment)/],
  ["grooming", /\b(groom|haircut|nail trim)/],
  ["food", /\b(pet food|dog food|cat food|kibble|treats\b)/],
  ["oil", /\b(oil|lube\b)/],
  ["brakes", /\bbrake/],
  ["tires", /\b(tires?\b|tyres?\b|wheels?\b|alignment|rotat)/],
  ["battery", /\bbatter(y|ies)/],
  // Cleaning part of the home counts as looking after it, not as a wash
  ["heating", /^(?=.*\bclean).*\b(furnace|hvac|ducts?\b|boiler|chimney|air condition)/],
  ["plumbing", /^(?=.*\bclean).*\b(drain|septic|water heater)/],
  ["garden", /^(?=.*\bclean).*\b(gutter|eavestrough|yard)/],
  ["wash", /\b(wash|detail|clean)/],
  ["purchase", /\b(purchase|bought|finance|lease\b)/],
  ["subscription", /\b(subscription|renewal|membership|connected services)/],
  ["inspection", /\b(inspection|pre-delivery|safety check|emissions)/],
  ["plumbing", /\b(plumb|faucet|pipe|leak|drain|water heater|toilet)/],
  ["heating", /\b(furnace|hvac|heat|air condition|a\/c\b|boiler|chimney)/],
  ["electrical", /\b(electric|wiring|outlet|breaker)/],
  ["garden", /\b(lawn|garden|yard|snow|tree|landscap|gutter)/],
  ["wrench", /\b(service|repair|maintenance|install|replace|fix|tune|spark plug|fluid|coolant|undercoat|tint|parts?\b)/],
];

// Extra words for small businesses, tried before the ones above. They're
// separate because the same word can mean something else on another thing
// ("ink", "insurance", "parking"). First match wins here too.
const BUSINESS_WORDS = [
  ["advertising", /\b(advertis|ads?\b|marketing|promot|flyer|business cards?|signage|sponsor|branding)/],
  ["fees", /\b(account(ant|ing)|bookkeep|legal|lawyer|notary|bank|licen[cs]e|permit|registration|insurance|tax\b|taxes\b|gst|hst|qst)/],
  ["software", /\b(software|saas|apps?\b|subscription|adobe|figma|microsoft|google workspace|hosting|domain|website|cloud)/],
  ["travel", /\b(travel|flights?\b|airfare|hotel|taxi|uber|parking|train\b|gas\b|fuel|meals?\b|lunch|dinner|restaurant)/],
  ["supplies", /\b(office|stationery|paper|ink\b|toner|postage|stamps|shipping|courier|packaging|supplies)/],
];

// What each sticker's group is called on Insights' "By kind".
// Records that match no words are "Other".
const KIND_NAMES = {
  tooth: "Dental", vaccine: "Vaccines", eyes: "Eyes and glasses",
  filament: "Filament", printer: "3D printer parts", pills: "Prescriptions and medicine",
  checkup: "Appointments and checkups", grooming: "Grooming", food: "Pet food",
  oil: "Oil changes", brakes: "Brakes", tires: "Tires and wheels", battery: "Batteries",
  wash: "Washing and cleaning", purchase: "Purchases", subscription: "Subscriptions",
  inspection: "Inspections", plumbing: "Plumbing", heating: "Heating and cooling",
  electrical: "Electrical", garden: "Yard and garden", wrench: "Repairs and service",
  advertising: "Advertising", fees: "Fees and insurance",
  software: "Software and web", travel: "Travel and meals", supplies: "Supplies and shipping",
};

// Lower case, accents taken off ("Détail" → "detail").
function plainWords(text) {
  return (text || "").toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "");
}

function matchServiceWords(text, wordList) {
  const words = plainWords(text);
  const found = wordList.find(([, pattern]) => pattern.test(words));
  return found ? found[0] : null;
}

// The record's name decides first; if it says nothing useful ("Amazon
// order"), its line items do. null: no match, so the thing's own picture.
function serviceStickerFor(record) {
  const items = (record.record_line_items || []).map((item) => item.description).join(" · ");
  const asset = assetsById.get(record.asset_id);
  const wordList = asset && asset.type === "business" ? [...BUSINESS_WORDS, ...SERVICE_WORDS] : SERVICE_WORDS;
  return matchServiceWords(record.description, wordList) || matchServiceWords(items, wordList);
}

// The tile at the start of a record row.
function makeRecordTile(record, asset) {
  if (record.from_carfax) return makeCarfaxTile();
  const service = serviceStickerFor(record);
  if (!service) return makeTile(asset);
  const tile = document.createElement("span");
  tile.className = "ui-tile ui-tile-" + asset.type;
  tile.append(makeSticker(SERVICE_STICKERS[service], 32));
  return tile;
}

function makeTile(asset, small = false) {
  const tile = document.createElement("span");
  tile.className = "ui-tile ui-tile-" + asset.type + (small ? " ui-tile-small" : "");
  tile.append(makeSticker(TYPE_STICKERS[asset.type], small ? 28 : 32));
  return tile;
}

// One reminder row: tile, title, its thing, and a badge.
// The whole row links to the asset's page, where it can be marked done.
function buildReminderRow(entry) {
  const { reminder, timing } = entry;
  const asset = assetsById.get(reminder.asset_id);

  const li = document.createElement("li");
  const link = document.createElement("a");
  link.className = "ui-row";
  link.href = "#asset/" + asset.id;

  const text = document.createElement("span");
  text.className = "ui-row-text";
  const title = document.createElement("span");
  title.className = "ui-row-title";
  title.textContent = reminder.title;
  const subtitle = document.createElement("span");
  subtitle.className = "ui-row-subtitle";
  subtitle.textContent = assetTitle(asset) + " · " + reminderRepeatText(reminder).toLowerCase();
  text.append(title, subtitle);

  const badge = document.createElement("span");
  badge.className = dueBadgeClass(timing);
  badge.textContent = dueBadgeText(entry);

  link.append(makeTile(asset), text, badge);
  li.append(link);
  return li;
}

// A grouped list of reminder rows.
function buildReminderRows(entries) {
  const list = document.createElement("ul");
  list.className = "ui-list";
  list.append(...entries.map(buildReminderRow));
  return list;
}

// A white card holding a short message, for empty lists.
function makeEmptyCard(text) {
  const card = document.createElement("p");
  card.className = "ui-card ui-secondary";
  card.textContent = text;
  return card;
}

// One "Your things" card: tile, name and how many records it has.
function buildThingCard(asset) {
  const li = document.createElement("li");
  const link = document.createElement("a");
  link.className = "ui-thing-card";
  link.href = "#asset/" + asset.id;

  const text = document.createElement("span");
  text.className = "ui-row-text";
  const name = document.createElement("span");
  name.className = "ui-thing-name";
  name.textContent = assetTitle(asset);
  const count = document.createElement("span");
  count.className = "ui-small";
  const records = recordsFor(asset.id);
  count.textContent = records === null ? "History couldn't load" : plural(records.length, recordWord(asset));
  text.append(name, count);
  const privateTag = makePrivateTag(asset);
  if (privateTag) text.append(privateTag);

  link.append(makeTile(asset, true), text);
  li.append(link);
  return li;
}

// The signed-in person's first name, if their account has one (Google does).
let currentFirstName = "";

// "Hi Bee": the first word of the name you set in Grommet, else of your
// Google name; the date when there's no name at all.
function updateGreeting() {
  const firstName = myDisplayName.trim().split(" ")[0] || currentFirstName;
  const weekday = new Intl.DateTimeFormat("en-CA", { weekday: "long" }).format(new Date());
  document.getElementById("home-greeting").textContent =
    firstName ? "Hi " + firstName : weekday + ", " + todayISO();
}

// Draw the Home tab.
function renderHome() {
  updateGreeting();

  const entries = remindersFailed ? [] : remindersWithTiming();
  const due = entries.filter((entry) => entry.timing.isDueSoon);
  const late = due.filter((entry) => entry.timing.isOverdue);

  // The big heading sums up how things stand.
  let summary;
  if (allAssets.length === 0) summary = "Let's add your first thing";
  else if (late.length > 0) summary = plural(late.length, "thing") + (late.length === 1 ? " is" : " are") + " late";
  else if (due.length > 0) summary = plural(due.length, "thing") + (due.length === 1 ? " needs" : " need") + " you soon";
  else summary = "Your stuff is in good shape";
  document.getElementById("home-heading").textContent = summary;

  // The three numbers under the scan button. Hidden until there's a thing.
  const homeStats = document.getElementById("home-stats");
  homeStats.hidden = allAssets.length === 0;
  const year = todayISO().slice(0, 4);
  let spentThisYear = "—";
  if (!recordsFailed) {
    const thisYear = allRecords.filter((r) => assetsById.has(r.asset_id) && r.done_on.startsWith(year));
    spentThisYear = wholeDollarFormat.format(thisYear.filter(countsInTotals)
      .reduce((sum, r) => sum + (r.cost !== null ? Number(r.cost) : 0), 0));
  }
  const soonCount = remindersFailed ? "—" : numberFormat.format(due.length - late.length);
  const lateCount = remindersFailed ? "—" : numberFormat.format(late.length);
  homeStats.replaceChildren(...buildStatItems([
    { value: spentThisYear, label: "Spent", note: "In " + year,
      href: currentPlan && currentPlan.is_pro ? "#insights" : "#history" },
    { value: soonCount, label: "Due soon", note: "Next 30 days",
      href: "#reminders", focusId: "reminders-due-soon" },
    { value: lateCount, label: "Overdue", note: "Past due",
      href: "#reminders", focusId: "reminders-overdue", alert: late.length > 0 },
  ]));

  // Coming up: what's due soon or late.
  if (remindersFailed) dueSoon.replaceChildren(makeMeta("Reminders couldn't load. Try refreshing the page."));
  else if (due.length > 0) dueSoon.replaceChildren(buildReminderRows(due));
  else if (allReminders.length === 0) dueSoon.replaceChildren(makeEmptyCard("No reminders yet. Add seasonal starter tasks from Reminders, or add one from a thing's page."));
  else dueSoon.replaceChildren(makeEmptyCard("Nothing due in the next 30 days or 1,000 km."));

  // Your things
  const homeThings = document.getElementById("home-things");
  if (allAssets.length === 0) {
    homeThings.replaceChildren(makeEmptyCard("Nothing here yet. Add your car, furnace or anything else you look after."));
  } else {
    const grid = document.createElement("ul");
    grid.className = "ui-thing-grid";
    grid.append(...allAssets.map(buildThingCard));
    homeThings.replaceChildren(grid);
  }
}

// Draw the Reminders tab: overdue, due soon, then later.
function renderReminders() {
  const allRemindersEl = document.getElementById("all-reminders");
  if (remindersFailed) {
    allRemindersEl.replaceChildren(makeMeta("Reminders couldn't load. Try refreshing the page."));
    return;
  }

  const entries = remindersWithTiming();
  if (entries.length === 0) {
    allRemindersEl.replaceChildren(makeEmptyCard("No reminders yet. Start with the seasonal tasks below, or add one from a thing's page."));
    return;
  }

  const groups = [
    { title: "Overdue", id: "reminders-overdue", entries: entries.filter((e) => e.timing.isOverdue) },
    { title: "Due soon", id: "reminders-due-soon", entries: entries.filter((e) => e.timing.isDueSoon && !e.timing.isOverdue) },
    { title: "Later", id: "reminders-later", entries: entries.filter((e) => !e.timing.isDueSoon) },
  ];

  const sections = [];
  for (const group of groups) {
    if (group.entries.length === 0) continue;
    const section = document.createElement("section");
    const heading = document.createElement("h3");
    heading.className = "reminder-group-title";
    heading.id = group.id;
    heading.tabIndex = -1;   // so the Home cards can move focus here
    heading.textContent = group.title;
    section.append(heading, buildReminderRows(group.entries));
    sections.push(section);
  }
  allRemindersEl.replaceChildren(...sections);
}

// ---------- Insights (Pro only) ----------
// Where the money went, worked out in the browser from the records
// already loaded: by month, by thing, biggest costs, cost per km and
// by year. Records left out of totals and records with no cost don't count.
const insightsYearSelect = document.getElementById("insights-year");
let insightsYear = null;   // the year picked, e.g. "2026", or "all" for All years

// Words for the chosen period: "in 2026" or "in all years".
function insightsPeriod() {
  return insightsYear === "all" ? "all years" : insightsYear;
}

insightsYearSelect.addEventListener("change", () => {
  insightsYear = insightsYearSelect.value;
  renderInsights();
});

const MONTH_NAMES = ["January", "February", "March", "April", "May", "June",
  "July", "August", "September", "October", "November", "December"];

// Records that count toward spending, on things we know about.
function spendingRecords() {
  return allRecords.filter((r) => assetsById.has(r.asset_id) && r.cost !== null && countsInTotals(r));
}

function sumCosts(records) {
  return records.reduce((sum, r) => sum + Number(r.cost), 0);
}

function renderInsights() {
  const isPro = Boolean(currentPlan && currentPlan.is_pro);
  document.getElementById("insights-pro").hidden = isPro;
  const content = document.getElementById("insights-content");
  content.hidden = !isPro;
  if (!isPro) {
    document.getElementById("insights-error").hidden = true;
    return;
  }

  // Records didn't load: say so once, instead of a page of $0.
  document.getElementById("insights-error").hidden = !recordsFailed;
  content.hidden = recordsFailed;
  if (recordsFailed) return;

  const records = spendingRecords();

  // Years with spending, newest first, always including this year.
  const thisYear = todayISO().slice(0, 4);
  const years = [...new Set([thisYear, ...records.map((r) => r.done_on.slice(0, 4))])].sort().reverse();
  if (insightsYear !== "all" && !years.includes(insightsYear)) insightsYear = thisYear;
  insightsYearSelect.replaceChildren(
    new Option("All years", "all", false, insightsYear === "all"),
    ...years.map((year) => new Option(year, year, false, year === insightsYear)));

  // All years: everything, with a bar per year on top instead of per month
  // (so the "By year" list at the bottom would only repeat it).
  const allYears = insightsYear === "all";
  const yearRecords = allYears ? records : records.filter((r) => r.done_on.startsWith(insightsYear));
  document.getElementById("insights-months-heading").textContent = allYears ? "By year" : "By month";
  document.getElementById("insights-months").replaceChildren(...buildSpendingChart(yearRecords, allYears ? years.slice().reverse() : null));
  document.getElementById("insights-things").replaceChildren(buildSpendingByThing(yearRecords));
  document.getElementById("insights-kinds").replaceChildren(buildSpendingByKind(yearRecords));
  document.getElementById("insights-biggest").replaceChildren(buildBiggestCosts(yearRecords));

  document.getElementById("insights-private-note").hidden = !(hasPrivateThings() && householdMemberCount > 1);

  const vehicles = allAssets.filter((asset) => asset.type === "vehicle");
  document.getElementById("insights-km-section").hidden = vehicles.length === 0;
  document.getElementById("insights-km").replaceChildren(buildCostPerKm(vehicles));

  document.getElementById("insights-years-section").hidden = allYears;
  document.getElementById("insights-years").replaceChildren(buildSpendingByYear(records));
}

// A bar chart with the total above it: a bar for each month of the chosen
// year, or (years given, oldest first) a bar for each year.
// Screen readers get each bar as text ("March: $1,240"); a mouse or a
// tap shows the same as a small label over the bar.
function buildSpendingChart(periodRecords, years) {
  const bars = years
    ? years.map((year) => ({ short: year, long: year, amount: 0 }))
    : MONTH_NAMES.map((name) => ({ short: name.slice(0, 3), long: name, amount: 0 }));
  for (const r of periodRecords) {
    const i = years ? years.indexOf(r.done_on.slice(0, 4)) : Number(r.done_on.slice(5, 7)) - 1;
    bars[i].amount += Number(r.cost);
  }
  const total = bars.reduce((sum, bar) => sum + bar.amount, 0);
  const max = Math.max(...bars.map((bar) => bar.amount));

  const summary = document.createElement("p");
  summary.className = "insights-total";
  summary.textContent = wholeDollarFormat.format(total) + " spent in " + insightsPeriod();
  if (total === 0) return [summary, makeEmptyCard("Nothing spent in " + insightsPeriod() + " yet.")];

  const card = document.createElement("div");
  card.className = "ui-card month-chart-card";
  const chart = document.createElement("ol");
  chart.className = "month-chart";
  chart.style.gridTemplateColumns = "repeat(" + bars.length + ", minmax(0, 1fr))";
  chart.setAttribute("aria-label", years ? "Spending each year" : "Spending each month in " + insightsYear);
  bars.forEach(({ short, long, amount }) => {
    const li = document.createElement("li");
    li.className = "month-bar";
    li.dataset.tip = short + " · " + wholeDollarFormat.format(amount);

    const track = document.createElement("span");
    track.className = "month-bar-track";
    track.setAttribute("aria-hidden", "true");
    // The biggest month gets its amount written above it.
    if (amount === max) {
      const peak = document.createElement("span");
      peak.className = "month-bar-peak";
      peak.textContent = wholeDollarFormat.format(amount);
      track.append(peak);
    }
    const fill = document.createElement("span");
    fill.className = "month-bar-fill";
    // Tiny amounts still show as a sliver, so they don't look like $0.
    fill.style.height = amount > 0 ? Math.max(amount / max * 100, 3) + "%" : "0";
    track.append(fill);

    const label = document.createElement("span");
    label.className = "month-bar-label";
    label.setAttribute("aria-hidden", "true");
    label.textContent = short;

    const text = document.createElement("span");
    text.className = "visually-hidden";
    text.textContent = long + ": " + wholeDollarFormat.format(amount);

    li.append(track, label, text);
    chart.append(li);
  });
  // A tap on a phone shows that month's label (there's no hover there).
  chart.addEventListener("click", (event) => {
    const bar = event.target.closest(".month-bar");
    for (const li of chart.children) li.classList.toggle("is-shown", li === bar && !bar.classList.contains("is-shown"));
  });
  card.append(chart);
  return [summary, card];
}

// One row with a tile, name, small grey line and an amount on the right.
// href: where the row goes (a thing's page), or none for a plain row.
// share: 0–1 draws a thin bar under the name (its share of the year).
// recordId: open that record on the thing's page.
function buildAmountRow({ tile, title, subtitle, amount, href, share, recordId }) {
  const li = document.createElement("li");
  const row = document.createElement(href ? "a" : "div");
  row.className = "ui-row";
  if (href) row.href = href;
  if (recordId) row.addEventListener("click", () => { openRecordAfterRoute = recordId; });

  const text = document.createElement("span");
  text.className = "ui-row-text";
  const name = document.createElement("span");
  name.className = "ui-row-title";
  name.textContent = title;
  text.append(name);
  if (share !== undefined) {
    const bar = document.createElement("span");
    bar.className = "share-bar";
    bar.setAttribute("aria-hidden", "true");
    const fill = document.createElement("span");
    fill.style.width = Math.max(share * 100, 1) + "%";
    bar.append(fill);
    text.append(bar);
  }
  const sub = document.createElement("span");
  sub.className = "ui-row-subtitle";
  sub.textContent = subtitle;
  text.append(sub);

  const value = document.createElement("span");
  value.className = "insights-amount";
  value.textContent = amount;

  if (tile) row.append(tile);
  row.append(text, value);
  li.append(row);
  return li;
}

function makeAmountList(rows) {
  const list = document.createElement("ul");
  list.className = "ui-list";
  list.append(...rows);
  return list;
}

// Each thing's spending in the chosen year, biggest first.
function buildSpendingByThing(yearRecords) {
  const byAsset = new Map();
  for (const r of yearRecords) {
    if (!byAsset.has(r.asset_id)) byAsset.set(r.asset_id, []);
    byAsset.get(r.asset_id).push(r);
  }
  if (byAsset.size === 0) return makeEmptyCard("Nothing spent in " + insightsPeriod() + " yet.");
  const yearTotal = sumCosts(yearRecords);
  const rows = [...byAsset].map(([assetId, records]) => ({ asset: assetsById.get(assetId), records, total: sumCosts(records) }))
    .sort((a, b) => b.total - a.total)
    .map(({ asset, records, total }) => buildAmountRow({
      tile: makeTile(asset),
      title: assetTitle(asset),
      subtitle: plural(records.length, recordWord(asset)) + " · " +
        Math.round(yearTotal > 0 ? total / yearTotal * 100 : 0) + "% of " + (insightsYear === "all" ? "the total" : insightsYear),
      amount: wholeDollarFormat.format(total),
      href: "#asset/" + asset.id,
      share: yearTotal > 0 ? total / yearTotal : 0,
    }));
  return makeAmountList(rows);
}

// The chosen year's spending grouped by kind (dental, oil changes…),
// using the same words that pick each record's sticker. Biggest first.
function buildSpendingByKind(yearRecords) {
  if (yearRecords.length === 0) return makeEmptyCard("Nothing spent in " + insightsPeriod() + " yet.");
  const byKind = new Map();
  for (const r of yearRecords) {
    const kind = serviceStickerFor(r) || "other";
    if (!byKind.has(kind)) byKind.set(kind, []);
    byKind.get(kind).push(r);
  }
  const yearTotal = sumCosts(yearRecords);
  const rows = [...byKind].map(([kind, records]) => ({ kind, records, total: sumCosts(records) }))
    // Biggest first, but "Other" always last.
    .sort((a, b) => (a.kind === "other") - (b.kind === "other") || b.total - a.total)
    .map(({ kind, records, total }) => {
      // The tile takes the colour of the thing that spent most on this kind.
      const perAsset = new Map();
      for (const r of records) perAsset.set(r.asset_id, (perAsset.get(r.asset_id) || 0) + Number(r.cost));
      const names = [...perAsset].sort((a, b) => b[1] - a[1]).map(([id]) => assetTitle(assetsById.get(id)));
      const topAsset = assetsById.get([...perAsset].sort((a, b) => b[1] - a[1])[0][0]);
      let tile;
      if (kind === "other") {
        tile = makeTile(topAsset);
      } else {
        tile = document.createElement("span");
        tile.className = "ui-tile ui-tile-" + topAsset.type;
        tile.append(makeSticker(SERVICE_STICKERS[kind], 32));
      }
      return buildAmountRow({
        tile,
        title: KIND_NAMES[kind] || "Other",
        subtitle: plural(records.length, "record") + " · " +
          (names.length <= 2 ? names.join(" and ") : plural(names.length, "thing")),
        amount: wholeDollarFormat.format(total),
        share: yearTotal > 0 ? total / yearTotal : 0,
      });
    });
  return makeAmountList(rows);
}

// The 5 most expensive records in the chosen year.
function buildBiggestCosts(yearRecords) {
  if (yearRecords.length === 0) return makeEmptyCard("Nothing spent in " + insightsPeriod() + " yet.");
  const top = [...yearRecords].sort((a, b) => Number(b.cost) - Number(a.cost)).slice(0, 5);
  return makeAmountList(top.map((record) => {
    const asset = assetsById.get(record.asset_id);
    return buildAmountRow({
      tile: makeRecordTile(record, asset),
      title: record.description,
      subtitle: record.done_on + " · " + assetTitle(asset),
      amount: moneyFormat.format(record.cost),
      href: "#asset/" + asset.id,
      recordId: record.id,
    });
  }));
}

// Each vehicle, all time: what it cost ÷ the km driven since its first
// record with a cost. Older records without costs (e.g. a CARFAX history)
// don't count, or their km would make the cost per km look far too low.
function buildCostPerKm(vehicles) {
  const kmFormat = new Intl.NumberFormat("en-CA", { style: "currency", currency: "CAD", minimumFractionDigits: 2, maximumFractionDigits: 2 });
  return makeAmountList(vehicles.map((asset) => {
    const records = recordsFor(asset.id) || [];
    const costed = records.filter((r) => r.cost !== null && countsInTotals(r));
    // The first date with a cost (dates are YYYY-MM-DD, so they sort as text).
    const start = costed.map((r) => r.done_on).sort()[0];
    const readings = records.filter((r) => start && r.done_on >= start).map((r) => r.mileage_km)
      .concat(asset.mileage_km).filter((km) => km !== null);
    const kmDriven = readings.length > 1 ? Math.max(...readings) - Math.min(...readings) : 0;
    const spent = sumCosts(costed);
    const row = { tile: makeTile(asset), title: assetTitle(asset), href: "#asset/" + asset.id };
    if (kmDriven === 0) {
      return buildAmountRow({ ...row, subtitle: "Needs two records with km, from the first one with a cost", amount: "—" });
    }
    return buildAmountRow({ ...row,
      subtitle: wholeDollarFormat.format(spent) + " over " + numberFormat.format(kmDriven) + " km",
      amount: kmFormat.format(spent / kmDriven) + "/km",
    });
  }));
}

// Every year's total, newest first.
function buildSpendingByYear(records) {
  const byYear = new Map();
  for (const r of records) {
    const year = r.done_on.slice(0, 4);
    if (!byYear.has(year)) byYear.set(year, []);
    byYear.get(year).push(r);
  }
  if (byYear.size === 0) return makeEmptyCard("No spending yet. Records with a cost show up here.");
  return makeAmountList([...byYear].sort((a, b) => b[0].localeCompare(a[0])).map(([year, list]) =>
    buildAmountRow({ title: year, subtitle: plural(list.length, "record"), amount: wholeDollarFormat.format(sumCosts(list)) })));
}

// All of one asset's reminders, on its page.
function buildAssetReminders(asset) {
  if (remindersFailed) return makeMeta("Reminders couldn't load. Try refreshing the page.");
  const reminders = allReminders
    .filter((reminder) => reminder.asset_id === asset.id)
    .sort((a, b) => reminderTiming(a).sortKey - reminderTiming(b).sortKey);
  if (reminders.length === 0) return makeEmptyCard("No reminders yet.");

  const list = document.createElement("ul");
  list.className = "ui-list";
  list.append(...reminders.map(buildReminderItem));
  return list;
}

// ----- Add and edit reminder form -----
// The same pop-up adds and edits. Adding asks when it was last done;
// editing shows when it's next due, so you can change that directly.

// Which asset the reminder form is for, and which reminder (when editing).
let reminderAssetId = null;
let editingReminderId = null;

// Show or hide a field. Disabled boxes are skipped when checking and saving.
function setFieldShown(field, shown) {
  field.hidden = !shown;
  field.querySelector("input").disabled = !shown;
}

// ---------- Add reminder: start from the last time it was done ----------
// Typing "Oil change" looks through this thing's records (newest first)
// for the last one that matches, and fills in Last done and its mileage.
const reminderMatch = document.getElementById("reminder-match");
const reminderNextPreview = document.getElementById("reminder-next-preview");
const reminderTitleInput = document.getElementById("reminder-title");
const reminderLastDoneInput = document.getElementById("reminder-last-done");
const reminderLastKmInput = document.getElementById("reminder-last-km");
// Once you change Last done or its mileage yourself, we stop filling them in.
let lastDoneTouched = false;
let lastKmTouched = false;

// Words that say what kind of job it is, not what it was done to.
// "Oil change" should also find "Synthetic oil 5W-30".
const GENERIC_WORDS = ["change", "changed", "replace", "replaced", "replacement", "service",
  "check", "inspect", "inspection", "clean", "cleaning", "new", "the", "a", "and", "of"];

function findLastDone(assetId, title) {
  if (!title.trim()) return null;
  const records = allRecords.filter((record) => record.asset_id === assetId); // newest first
  // Look for the words that aren't generic ("oil"), or every word if
  // they're all generic. The first hit is the newest.
  const key = simplify(title).split(/\s+/).filter((word) => word && !GENERIC_WORDS.includes(word));
  const query = key.length > 0 ? key.join(" ") : title;
  return records.find((record) => matchesSearch(recordSearchTexts(record), query)) || null;
}

// Fill Last done (and km) from the matching record, and say what we used.
function fillFromLastRecord() {
  if (editingReminderId) return;
  const asset = assetsById.get(reminderAssetId);
  if (!asset) return;
  const isVehicle = asset.type === "vehicle";
  const title = reminderTitleInput.value;
  const record = findLastDone(asset.id, title);

  if (record) {
    if (!lastDoneTouched) reminderLastDoneInput.value = record.done_on;
    if (isVehicle && !lastKmTouched && record.mileage_km !== null) reminderLastKmInput.value = record.mileage_km;
    const km = isVehicle && record.mileage_km !== null ? " at " + numberFormat.format(record.mileage_km) + " km" : "";
    reminderMatch.textContent = "Found the last one: \u201C" + record.description + "\u201D on " + record.done_on + km + ".";
  } else {
    // Nothing on file: back to today and the car's current mileage.
    if (!lastDoneTouched) reminderLastDoneInput.value = todayISO();
    if (isVehicle && !lastKmTouched) reminderLastKmInput.value = asset.mileage_km ?? "";
    reminderMatch.textContent = title.trim() ? "No matching record yet, so Last done starts at today. Change it if you know." : "";
  }
  reminderMatch.hidden = !reminderMatch.textContent;
  showNextDuePreview();
}

// "Next due 2027-03-14 or at 92,200 km, whichever comes first"
function showNextDuePreview() {
  if (editingReminderId) return;
  const months = Number(document.getElementById("reminder-months").value) || null;
  const kmInput = document.getElementById("reminder-km");
  const everyKm = !kmInput.disabled ? Number(kmInput.value) || null : null;
  const lastDone = reminderLastDoneInput.value;
  const lastKm = reminderLastKmInput.value === "" ? null : Number(reminderLastKmInput.value);

  const parts = [];
  if (months && lastDone) parts.push(addMonths(lastDone, months));
  if (everyKm && lastKm !== null) parts.push("at " + numberFormat.format(lastKm + everyKm) + " km");
  reminderNextPreview.textContent = parts.length === 0 ? ""
    : "Next due " + parts.join(" or ") + (parts.length > 1 ? ", whichever comes first" : "");
  reminderNextPreview.hidden = !reminderNextPreview.textContent;
}

reminderTitleInput.addEventListener("input", fillFromLastRecord);
reminderLastDoneInput.addEventListener("input", () => { lastDoneTouched = true; showNextDuePreview(); });
reminderLastKmInput.addEventListener("input", () => { lastKmTouched = true; showNextDuePreview(); });
document.getElementById("reminder-months").addEventListener("input", showNextDuePreview);
document.getElementById("reminder-km").addEventListener("input", showNextDuePreview);

function openReminderForm(asset, reminder) {
  reminderAssetId = asset.id;
  editingReminderId = reminder ? reminder.id : null;
  reminderForm.reset();
  reminderFormError.textContent = "";
  assetsStatus.textContent = "";
  reminderDialogHeading.textContent =
    (reminder ? "Edit reminder for " : "Add reminder for ") + assetTitle(asset);

  const isVehicle = asset.type === "vehicle";
  setFieldShown(reminderKmField, isVehicle);
  setFieldShown(reminderLastDoneField, !reminder);
  setFieldShown(reminderLastKmField, !reminder && isVehicle);
  setFieldShown(reminderNextDueField, Boolean(reminder));
  setFieldShown(reminderNextKmField, Boolean(reminder) && isVehicle);

  if (reminder) {
    // Fill in what's saved now.
    document.getElementById("reminder-title").value = reminder.title;
    document.getElementById("reminder-months").value = reminder.every_months ?? "";
    document.getElementById("reminder-km").value = reminder.every_km ?? "";
    document.getElementById("reminder-next-due").value = reminder.next_due_on ?? "";
    document.getElementById("reminder-next-km").value = reminder.next_due_km ?? "";
  } else {
    reminderLastDoneInput.max = todayISO();
    lastDoneTouched = false;
    lastKmTouched = false;
    // Today and the car's current mileage, until a title finds a record.
    fillFromLastRecord();
  }
  reminderMatch.hidden = reminderMatch.hidden || Boolean(reminder);
  reminderNextPreview.hidden = reminderNextPreview.hidden || Boolean(reminder);

  reminderDialog.showModal();
}

addReminderBtn.addEventListener("click", () => {
  openReminderForm(assetsById.get(routeAssetId()));
});
document.getElementById("cancel-reminder-btn").addEventListener("click", () => reminderDialog.close());

// Read the form, check it, and work out when it's next due.
// Returns the row to save, or a message saying what's missing.
function readReminderForm() {
  const form = new FormData(reminderForm);
  const number = (name) => {
    const text = (form.get(name) || "").trim();
    return text === "" ? null : Number(text);
  };
  const everyMonths = number("every_months");
  const everyKm = number("every_km");
  const lastDoneKm = number("last_done_km");

  if (everyMonths === null && everyKm === null) {
    return { problem: "Fill in how often it repeats: months, kilometres or both." };
  }

  // Editing: the next due date and km come straight from the form.
  if (editingReminderId) {
    const nextDueOn = form.get("next_due_on") || null;
    const nextDueKm = number("next_due_km");
    if (everyMonths !== null && nextDueOn === null) {
      return { problem: "Enter the date it's next due." };
    }
    if (everyKm !== null && nextDueKm === null) {
      return { problem: "Enter the mileage it's next due at." };
    }
    return {
      row: {
        title: form.get("title").trim(),
        every_months: everyMonths,
        every_km: everyKm,
        // Only keep a due date or km if it still repeats that way.
        next_due_on: everyMonths !== null ? nextDueOn : null,
        next_due_km: everyKm !== null ? nextDueKm : null,
      },
    };
  }

  if (everyKm !== null && lastDoneKm === null) {
    return { problem: "Enter the mileage when it was last done, so we can tell when it's next due." };
  }

  return {
    row: {
      asset_id: reminderAssetId,
      title: form.get("title").trim(),
      every_months: everyMonths,
      every_km: everyKm,
      next_due_on: everyMonths !== null ? addMonths(form.get("last_done_on"), everyMonths) : null,
      next_due_km: everyKm !== null ? lastDoneKm + everyKm : null,
    },
  };
}

reminderForm.addEventListener("submit", async (event) => {
  event.preventDefault();
  trimTextBoxes(reminderForm);
  if (!reminderForm.checkValidity()) {
    reminderForm.reportValidity();
    return;
  }

  const { row, problem } = readReminderForm();
  if (problem) {
    reminderFormError.textContent = problem;
    return;
  }

  saveReminderBtn.disabled = true;
  reminderFormError.textContent = "";
  // household_id is filled in by the database, so we don't send it.
  const editedId = editingReminderId;
  const { error } = editedId
    ? await db.from("reminders").update(row).eq("id", editedId)
    : await db.from("reminders").insert(row);
  saveReminderBtn.disabled = false;

  if (error) {
    reminderFormError.textContent = "Couldn't save: " + error.message;
    return;
  }

  reminderDialog.close();
  await loadAssets();
  assetsStatus.classList.remove("error", "working");
  if (editedId) {
    assetsStatus.textContent = "Reminder saved.";
    focusInView(`[data-edit-reminder-id="${editedId}"]`); // back to its Edit button
  } else {
    assetsStatus.textContent = "Reminder added.";
    addReminderBtn.focus();
  }
});

// Mark a reminder done today: it moves on to its next due date and mileage.
//   by time: today + every X months
//   by km:   the vehicle's current mileage + every X km
//            (or, if we don't know its mileage, the old due mileage + X km)
async function markReminderDone(reminder) {
  const asset = assetsById.get(reminder.asset_id);
  const changes = {};
  if (reminder.every_months) {
    changes.next_due_on = addMonths(todayISO(), reminder.every_months);
  }
  if (reminder.every_km) {
    const from = asset.mileage_km !== null ? asset.mileage_km : reminder.next_due_km;
    changes.next_due_km = from + reminder.every_km;
  }

  const { error } = await db.from("reminders").update(changes).eq("id", reminder.id);
  if (error) {
    assetsStatus.classList.remove("working");
    assetsStatus.classList.add("error");
    assetsStatus.textContent = "Couldn't mark it done: " + error.message;
    return;
  }

  await loadAssets();
  assetsStatus.classList.remove("error", "working");
  const updated = remindersById.get(reminder.id);
  assetsStatus.textContent =
    "Marked done: " + reminder.title + ". " + (updated ? reminderDueText(updated) + "." : "");

  // On an asset page the reminder is still listed, so stay on its button.
  // On Due soon it has usually left the list, so go to the list's heading.
  const sameButton = `[data-done-reminder-id="${reminder.id}"]`;
  focusInView(sameButton);
}

// Delete a reminder after asking first.
async function deleteReminder(reminder) {
  if (!confirm('Delete the reminder "' + reminder.title + '"? This can\'t be undone.')) return;

  const { error } = await db.from("reminders").delete().eq("id", reminder.id);
  if (error) {
    assetsStatus.classList.remove("working");
    assetsStatus.classList.add("error");
    assetsStatus.textContent = "Couldn't delete: " + error.message;
    return;
  }

  await loadAssets();
  assetsStatus.classList.remove("error", "working");
  assetsStatus.textContent = "Reminder deleted.";
  addReminderBtn.focus(); // its Delete button is gone
}

// ----- Seasonal starter tasks -----
// Common Canadian tasks. "on" lists the dates (MM-DD) each one is due in a
// year; the first one coming up becomes its first due date.
const STARTER_TASKS = [
  { title: "Swap to winter tires", for: "vehicle", everyMonths: 12, on: ["10-15"] },
  { title: "Swap to summer tires", for: "vehicle", everyMonths: 12, on: ["04-15"] },
  { title: "Replace wiper blades", for: "vehicle", everyMonths: 12, on: ["10-01"] },
  { title: "Replace furnace filter", for: "home", everyMonths: 3, on: ["01-01", "04-01", "07-01", "10-01"] },
  { title: "Furnace tune-up", for: "home", everyMonths: 12, on: ["09-15"] },
  { title: "Air conditioner tune-up", for: "home", everyMonths: 12, on: ["05-01"] },
  { title: "Clean gutters", for: "home", everyMonths: 6, on: ["05-01", "11-01"] },
  { title: "Test smoke and CO alarms", for: "home", everyMonths: 6, on: ["03-15", "11-01"] },
  { title: "Replace smoke and CO alarm batteries", for: "home", everyMonths: 12, on: ["11-01"] },
  { title: "Winterize: shut off and drain outdoor taps and hoses", for: "home", everyMonths: 12, on: ["10-15"] },
  { title: "Turn outdoor taps back on and check for leaks", for: "home", everyMonths: 12, on: ["04-15"] },
  { title: "Test the sump pump before the spring thaw", for: "home", everyMonths: 12, on: ["03-01"] },
];

// The next of a task's dates, from today on (e.g. ["04-15"] → 2027-04-15).
function nextSeasonalDate(monthDays) {
  const today = todayISO();
  const year = Number(today.slice(0, 4));
  const dates = monthDays.map((md) => {
    const thisYear = year + "-" + md;
    return thisYear >= today ? thisYear : year + 1 + "-" + md;
  });
  return dates.sort()[0]; // YYYY-MM-DD strings sort in date order
}

const starterDialog = document.getElementById("starter-dialog");
const starterForm = document.getElementById("starter-form");
const starterList = document.getElementById("starter-list");
const starterFormError = document.getElementById("starter-form-error");
const starterTasksBtn = document.getElementById("starter-tasks-btn");
const saveStarterBtn = document.getElementById("save-starter-btn");

// One row per task: its name and schedule, and an asset dropdown.
// Vehicle tasks list vehicles; home tasks list everything else.
function openStarterTasks() {
  starterFormError.textContent = "";
  assetsStatus.textContent = "";
  starterList.replaceChildren();

  STARTER_TASKS.forEach((task, index) => {
    const li = document.createElement("li");
    li.className = "starter-task";

    const label = document.createElement("label");
    label.htmlFor = "starter-task-" + index;
    label.textContent = task.title;

    const schedule = makeMeta("Every " + monthsText(task.everyMonths) + " · next due " + nextSeasonalDate(task.on));
    schedule.id = "starter-task-" + index + "-schedule";

    const select = document.createElement("select");
    select.id = "starter-task-" + index;
    select.setAttribute("aria-describedby", schedule.id);
    select.append(new Option("Don't add", ""));
    for (const asset of allAssets) {
      const fits = task.for === "vehicle" ? asset.type === "vehicle" : asset.type === "home" || asset.type === "other";
      if (fits) select.append(new Option(assetTitle(asset), asset.id));
    }

    li.append(label, schedule, select);
    starterList.append(li);
  });

  starterDialog.showModal();
}

starterTasksBtn.addEventListener("click", openStarterTasks);
document.getElementById("cancel-starter-btn").addEventListener("click", () => starterDialog.close());

starterForm.addEventListener("submit", async (event) => {
  event.preventDefault();

  // One reminder for each task that has an asset picked,
  // skipping any the asset already has (e.g. tasks loaded twice).
  const rows = [];
  let alreadyThere = 0;
  STARTER_TASKS.forEach((task, index) => {
    const assetId = document.getElementById("starter-task-" + index).value;
    if (!assetId) return;
    const exists = allReminders.some((r) => r.asset_id === assetId && r.title === task.title);
    if (exists) {
      alreadyThere++;
      return;
    }
    rows.push({
      asset_id: assetId,
      title: task.title,
      every_months: task.everyMonths,
      next_due_on: nextSeasonalDate(task.on),
    });
  });

  if (rows.length === 0) {
    starterFormError.textContent = alreadyThere > 0
      ? "Those things already have these tasks. Pick others, or tap Cancel."
      : "Pick a thing for at least one task, or tap Cancel.";
    return;
  }

  saveStarterBtn.disabled = true;
  starterFormError.textContent = "";
  const { error } = await db.from("reminders").insert(rows);
  saveStarterBtn.disabled = false;

  if (error) {
    starterFormError.textContent = "Couldn't add the tasks: " + error.message;
    return;
  }

  starterDialog.close();
  await loadAssets();
  assetsStatus.classList.remove("error", "working");
  assetsStatus.textContent = plural(rows.length, "reminder") + " added." +
    (alreadyThere > 0 ? " Skipped " + alreadyThere + " the thing already had." : "");
  starterTasksBtn.focus();
});

// ---------- Receipts ----------

const receiptInput = document.getElementById("receipt-input");
const uploadReceiptBtn = document.getElementById("upload-receipt-btn");
const receiptStatus = document.getElementById("receipt-status");

const MAX_RECEIPT_BYTES = 10 * 1024 * 1024; // 10 MB, same limit as the bucket
const MAX_IMAGE_WIDTH = 1200;               // px

// Show a receipt message. isError = true makes it red.
// Scans can start on Home or on a thing's page. Progress shows under the
// button that was pressed; these remember which one.
const assetReceiptStatus = document.getElementById("asset-receipt-status");
const thingsReceiptStatus = document.getElementById("things-receipt-status");
// Things, History and Reminders keep their title at the top while you scroll.
// Once the page has moved, a thin line under the title shows where the list goes under it.
function markScrolled() {
  document.body.classList.toggle("scrolled", window.scrollY > 4);
}
window.addEventListener("scroll", markScrolled, { passive: true });
markScrolled();

const thingsScanBtn = document.getElementById("things-scan-btn");
let activeReceiptStatus = receiptStatus;
let scanIsBusy = false;
let scanAssetId = null; // the thing whose page the scan started on (null = Home)

// Scan progress goes to the toast at the top, so it's hard to miss:
// blue with a spinner while working ("Uploading…", "Reading it…"),
// green when done, red for errors.
function showReceiptStatus(text, isError = false) {
  // Several receipts at once: say which one, e.g. "Receipt 2 of 5: Uploading…"
  if (text && scanTotal > 1 && scanNumber > 0 && !scanFinished) text = "Receipt " + scanNumber + " of " + scanTotal + ": " + text;
  assetsStatus.classList.toggle("error", isError);
  assetsStatus.classList.toggle("working", !isError && text.includes("…"));
  assetsStatus.textContent = text;
}

// Open the photo/file picker, and remember where to show progress
// and which thing to pick on the confirm screen (none from Home).
function startScan(statusElement, assetId = null) {
  receiptStatus.textContent = "";
  assetReceiptStatus.textContent = "";
  thingsReceiptStatus.textContent = "";
  activeReceiptStatus = statusElement;
  scanAssetId = assetId;
  receiptInput.click();
}

// Turn every Scan a receipt button off while a scan is running, and on again after.
function setScanBusy(isBusy) {
  scanIsBusy = isBusy;
  uploadReceiptBtn.disabled = isBusy;
  thingsScanBtn.disabled = isBusy;
  for (const button of document.querySelectorAll("[data-scan-receipt]")) button.disabled = isBusy;
}

// Put focus back on the Scan a receipt button that started the scan.
function focusScanButton() {
  if (activeReceiptStatus === assetReceiptStatus) focusInView("[data-scan-receipt]");
  else if (activeReceiptStatus === thingsReceiptStatus) thingsScanBtn.focus();
  else uploadReceiptBtn.focus();
}

// e.g. 2,345,678 bytes → "2.2 MB"
function formatBytes(bytes) {
  if (bytes < 1024 * 1024) return Math.max(1, Math.round(bytes / 1024)) + " KB";
  return (bytes / (1024 * 1024)).toFixed(1) + " MB";
}

// Shrink a photo to at most 1,200 px wide and save it as a JPG.
// Redrawing the photo also drops hidden photo data (like GPS location).
async function resizeImage(file) {
  // createImageBitmap reads the photo and turns it the right way up.
  const bitmap = await createImageBitmap(file, { imageOrientation: "from-image" });

  const scale = Math.min(1, MAX_IMAGE_WIDTH / bitmap.width); // never enlarge
  const width = Math.round(bitmap.width * scale);
  const height = Math.round(bitmap.height * scale);

  // Draw it onto an invisible canvas at the new size.
  const canvas = document.createElement("canvas");
  canvas.width = width;
  canvas.height = height;
  const context = canvas.getContext("2d");
  context.fillStyle = "#ffffff"; // white behind any see-through parts
  context.fillRect(0, 0, width, height);
  context.drawImage(bitmap, 0, 0, width, height);
  bitmap.close();

  // Turn the canvas back into a file. 0.85 = good quality, small size.
  const blob = await new Promise((resolve) => canvas.toBlob(resolve, "image/jpeg", 0.85));
  if (!blob) throw new Error("Couldn't shrink the photo.");
  return { blob, width, height };
}

// The button opens the hidden file picker.
uploadReceiptBtn.addEventListener("click", () => startScan(receiptStatus));
// Things tab: no thing is picked for you, like Home
thingsScanBtn.addEventListener("click", () => startScan(thingsReceiptStatus));

// ---------- Several receipts at once ----------
// The picker allows several files. They wait in scanQueue and are scanned
// one at a time: shrink, upload, read, then the confirm screen. When that
// screen closes (saved or skipped), the next one starts. At the end a
// summary says how many were saved, skipped or couldn't be read.
let scanQueue = [];        // files still waiting, in the order picked
let scanTotal = 0;         // how many were picked
let scanNumber = 0;        // which one is on screen now (1, 2, 3…)
let scanSaved = 0;
let scanSkipped = 0;
let scanFailures = [];     // e.g. "IMG_2041.heic (This photo couldn't be read.)"
let scanFinished = false;  // true while the summary is shown, so it gets no "Receipt 3 of 3:" prefix
let waitingForConfirm = false;   // a scanned receipt's confirm screen is open
let receiptWasSkipped = false;   // set by receiptNotSaved
let removingReceipt = null;      // receiptNotSaved's work, finished before the next scan
const stopScansBtn = document.getElementById("stop-scans-btn");

// Runs when one or more files have been chosen.
receiptInput.addEventListener("change", () => {
  const files = [...receiptInput.files];
  receiptInput.value = ""; // so choosing the same files again still works
  if (files.length === 0) return;

  if (!currentHouseholdId) {
    showReceiptStatus("Grommet is still loading. Try again in a moment.", true);
    return;
  }
  if (allAssets.length === 0) {
    showReceiptStatus("Add a thing first, so the receipt has somewhere to go.", true);
    return;
  }

  // Several files: ask if they're pages of one receipt. One file: just scan it.
  if (files.length > 1) askAboutPages(files);
  else startQueue(files);
});

// Scan these files one after another, each as its own receipt.
function startQueue(files) {
  scanQueue = files;
  scanTotal = files.length;
  scanNumber = 0;
  scanSaved = 0;
  scanSkipped = 0;
  scanFailures = [];
  scanFinished = false;
  setScanBusy(true);
  scanNext();
}

// ---------- One receipt with several pages ----------
// The pages are joined into one PDF here in the browser. After that it's
// a normal receipt: one file, one scan, one record.
const pagesDialog = document.getElementById("pages-dialog");
let pickedFiles = []; // the files the pop-up is asking about

function askAboutPages(files) {
  pickedFiles = files;
  document.getElementById("pages-count").textContent = files.length;
  pagesDialog.showModal();
}

document.getElementById("cancel-pages-btn").addEventListener("click", () => pagesDialog.close());

document.getElementById("many-receipts-btn").addEventListener("click", () => {
  pagesDialog.close();
  startQueue(pickedFiles);
});

document.getElementById("one-receipt-btn").addEventListener("click", async () => {
  pagesDialog.close();
  setScanBusy(true);
  showReceiptStatus("Putting " + pickedFiles.length + " pages together…");
  try {
    startQueue([await joinPages(pickedFiles)]);
  } catch (error) {
    showReceiptStatus(error.message, true);
    setScanBusy(false);
    focusScanButton();
  }
});

// Joins photos and PDFs into one PDF file, in the order they were picked.
async function joinPages(files) {
  await loadPdfLibrary();
  const joined = await PDFLib.PDFDocument.create();

  for (const file of files) {
    try {
      if (file.type === "application/pdf") {
        // A PDF: copy all its pages
        const pdf = await PDFLib.PDFDocument.load(await file.arrayBuffer());
        const pages = await joined.copyPages(pdf, pdf.getPageIndices());
        for (const page of pages) joined.addPage(page);
      } else {
        // A photo: shrink it like any receipt photo, then give it its own page
        const { blob, width, height } = await resizeImage(file);
        const photo = await joined.embedJpg(await blob.arrayBuffer());
        joined.addPage([width, height]).drawImage(photo, { x: 0, y: 0, width, height });
      }
    } catch {
      throw new Error(file.name + " couldn't be read, so nothing was scanned. Try a JPG, PNG or PDF.");
    }
  }

  const bytes = await joined.save();
  if (bytes.length > MAX_RECEIPT_BYTES) {
    throw new Error("Together these pages are over 10 MB. Try photos instead of PDFs, or fewer pages.");
  }
  return new File([bytes], "receipt.pdf", { type: "application/pdf" });
}

// Loads pdf-lib, the library that writes PDFs, the first time it's needed.
// "integrity" makes the browser refuse the file if it was ever changed.
function loadPdfLibrary() {
  if (window.PDFLib) return Promise.resolve();
  return new Promise((resolve, reject) => {
    const script = document.createElement("script");
    script.src = "https://cdn.jsdelivr.net/npm/pdf-lib@1.17.1/dist/pdf-lib.min.js";
    script.integrity = "sha384-weMABwrltA6jWR8DDe9Jp5blk+tZQh7ugpCsF3JwSA53WZM9/14PjS5LAJNHNjAI";
    script.crossOrigin = "anonymous";
    script.onload = resolve;
    script.onerror = () => reject(new Error("Couldn't put the pages together. Check your connection and try again."));
    document.head.append(script);
  });
}

// Scan the next file in the queue, or finish if there are none left.
async function scanNext() {
  const file = scanQueue.shift();
  if (!file) return finishScans();
  scanNumber++;

  const problem = await scanOneReceipt(file);
  if (!problem) {
    waitingForConfirm = true; // the confirm screen is open; its "close" starts the next one
    return;
  }
  // This one couldn't be uploaded: say why, then go on to the next.
  showReceiptStatus(problem, true);
  scanFailures.push(file.name + " (" + problem.replace(/\.$/, "") + ")");
  if (scanTotal > 1) scanNext();
  else finishScans();
}

// After the confirm screen closes: count it, tidy up, then the next receipt.
recordDialog.addEventListener("close", async () => {
  if (!waitingForConfirm) return;
  waitingForConfirm = false;
  if (receiptWasSkipped) scanSkipped++;
  else scanSaved++;
  receiptWasSkipped = false;
  await removingReceipt; // a skipped receipt's file is removed first
  scanNext();
});

// "Stop scanning": skip this receipt and every one still waiting.
stopScansBtn.addEventListener("click", () => {
  scanSkipped += scanQueue.length;
  scanQueue = [];
  receiptNotSaved();
  recordDialog.close();
});

// All done. With several receipts, a summary, e.g.
// "5 receipts: 3 saved, 1 skipped, 1 couldn't be read (IMG_2.heic …)."
function finishScans() {
  setScanBusy(false);
  if (scanTotal > 1) {
    const parts = [];
    if (scanSaved > 0) parts.push(scanSaved + " saved");
    if (scanSkipped > 0) parts.push(scanSkipped + " skipped");
    if (scanFailures.length > 0) parts.push(scanFailures.length + " couldn't be read: " + scanFailures.join(", "));
    scanFinished = true;
    showReceiptStatus(scanTotal + " receipts: " + parts.join(", ") + ".", scanFailures.length > 0);
  }
  scanTotal = 0;
  scanNumber = 0;
  scanFinished = false;
  // Back to the button that started it, unless the person has moved on.
  // (offsetParent is null when focus is on nothing, or on something hidden,
  // like a button in the pop-up that just closed.)
  if (document.activeElement.offsetParent === null) focusScanButton();
}

// Shrink, upload and read one file, then open its confirm screen.
// Returns null when the confirm screen opened, or a message saying why not.
async function scanOneReceipt(file) {
  const isPdf = file.type === "application/pdf";
  const isImage = file.type.startsWith("image/");
  if (!isPdf && !isImage) return "That file type isn't supported. Choose a photo or a PDF.";

  // Photos get resized; PDFs are uploaded as they are.
  let upload = file;
  let contentType = file.type;
  let extension = "pdf";
  let sizeNote = formatBytes(file.size);

  if (isImage) {
    showReceiptStatus("Shrinking photo…");
    try {
      const resized = await resizeImage(file);
      upload = resized.blob;
      contentType = "image/jpeg";
      extension = "jpg";
      sizeNote =
        formatBytes(file.size) + " → " + formatBytes(upload.size) +
        ", " + resized.width + " px wide";

      // Say so when the photo wasn't a JPG to begin with,
      // e.g. "image/heic" → "HEIC converted to JPG, …"
      if (file.type !== "image/jpeg") {
        const format = file.type.replace("image/", "").split("+")[0].toUpperCase();
        sizeNote = format + " converted to JPG, " + sizeNote;
      }
    } catch (error) {
      return "This photo couldn't be read. Try a JPG or PNG.";
    }
  }

  if (upload.size > MAX_RECEIPT_BYTES) return "That file is over 10 MB. Try a smaller one.";

  // Save it as receipts/<household id>/<random id>.jpg (or .pdf).
  // The security rules only allow your own household's folder.
  const path = currentHouseholdId + "/" + crypto.randomUUID() + "." + extension;

  showReceiptStatus("Uploading…");
  const { error } = await db.storage
    .from("receipts")
    .upload(path, upload, { contentType, upsert: false });
  if (error) return "Couldn't upload: " + error.message;

  // Now ask the read-receipt Edge Function what's on it.
  showReceiptStatus("Receipt uploaded (" + sizeNote + "). Reading it… this usually takes under 30 seconds, but can take up to a minute and a half.");
  await readReceipt(path, sizeNote);
  return null;
}

// Ask the read-receipt Edge Function what's on the receipt,
// then open the confirm screen with its answer.
async function readReceipt(path, sizeNote) {
  // invoke() sends the signed-in user's token along automatically.
  const { data, error } = await db.functions.invoke("read-receipt", { body: { path } });

  if (error) {
    // The function's own error message, if it sent one.
    let message = error.message;
    let code = null;
    try {
      const body = await error.context.json();
      if (body && body.error) message = body.error;
      if (body && body.code) code = body.code;
    } catch {
      // keep the general message
    }
    // Still open the confirm screen, empty, so it can be typed in by hand.
    if (code === "scan_limit") {
      // Free plan, all scans used: the receipt is still attached.
      showReceiptStatus(message + " Fill in the details yourself; the receipt is still attached.", true);
      openReceiptConfirm(path, null, {
        title: "No scans left this month",
        lines: [message, "Type the details in yourself; the receipt is still attached."],
      });
    } else {
      showReceiptStatus("Uploaded (" + sizeNote + "), but couldn't read it: " + message + " Fill in the details yourself.", true);
      openReceiptConfirm(path, null, {
        title: "Couldn't read this receipt",
        lines: [message, "Type the details in yourself, or Cancel and try a clearer photo."],
      });
    }
    refreshPlan();
    return;
  }

  showReceiptStatus("Receipt read. Check the details and tap Save.");
  openReceiptConfirm(path, data.receipt, null, data.model);
  refreshPlan(); // one more scan used
}

// ---------- CARFAX import ----------
// From a vehicle's ⋯ menu: upload the report (PDF), the read-receipt
// function lists every service record in it, you untick any you don't
// want, and they're added in one go. Each record keeps the report as its
// receipt. It counts as one scan on the Free plan.
const carfaxInput = document.getElementById("carfax-input");
const carfaxDialog = document.getElementById("carfax-dialog");
const carfaxList = document.getElementById("carfax-list");
const carfaxFormError = document.getElementById("carfax-form-error");
const saveCarfaxBtn = document.getElementById("save-carfax-btn");
let carfaxAssetId = null;
let carfaxPath = null;     // the uploaded report, until it's saved or cancelled
let carfaxRecords = [];    // what the AI found

function startCarfaxImport(assetId) {
  if (scanIsBusy) return;
  carfaxAssetId = assetId;
  activeReceiptStatus = assetReceiptStatus;
  scanAssetId = assetId;
  assetReceiptStatus.textContent = "";
  carfaxInput.click();
}

carfaxInput.addEventListener("change", async () => {
  const file = carfaxInput.files[0];
  carfaxInput.value = "";
  if (!file) return;
  if (file.type !== "application/pdf") {
    showReceiptStatus("Choose the CARFAX report as a PDF.", true);
    return;
  }
  if (file.size > MAX_RECEIPT_BYTES) {
    showReceiptStatus("That file is over 10 MB. Try a smaller one.", true);
    return;
  }
  if (!currentHouseholdId) {
    showReceiptStatus("Grommet is still loading. Try again in a moment.", true);
    return;
  }

  setScanBusy(true);
  const path = currentHouseholdId + "/" + crypto.randomUUID() + ".pdf";
  showReceiptStatus("Uploading report…");
  const { error: uploadError } = await db.storage
    .from("receipts")
    .upload(path, file, { contentType: "application/pdf", upsert: false });
  if (uploadError) {
    setScanBusy(false);
    showReceiptStatus("Couldn't upload: " + uploadError.message, true);
    return;
  }

  showReceiptStatus("Report uploaded (" + formatBytes(file.size) + "). Reading it… long reports can take up to two minutes.");
  const { data, error } = await db.functions.invoke("read-receipt", { body: { path, kind: "carfax" } });
  setScanBusy(false);
  refreshPlan();

  if (error) {
    let message = error.message;
    try {
      const body = await error.context.json();
      if (body && body.error) message = body.error;
    } catch {
      // keep the general message
    }
    await db.storage.from("receipts").remove([path]);
    showReceiptStatus("Couldn't read the report: " + message, true);
    focusInView("[data-scan-receipt]");
    return;
  }

  // Only entries with a date can be saved. Reports list each visit in
  // more than one section; keep one per date and shop, with the most details.
  const byVisit = new Map();
  let withoutDate = 0;
  for (const record of (data.carfax && data.carfax.records) || []) {
    if (!record.title) continue;
    if (!isRealDate(record.date) || record.date > todayISO()) { withoutDate++; continue; }
    const key = record.date + "|" + simplify(record.shop || "");
    const kept = byVisit.get(key);
    const score = (r) => (r.details || "").length + (r.mileage_km !== null ? 1 : 0);
    if (!kept || score(record) > score(kept)) byVisit.set(key, record);
  }
  const found = [...byVisit.values()];
  if (found.length === 0) {
    await db.storage.from("receipts").remove([path]);
    showReceiptStatus("No service records were found in that report. Is it a CARFAX vehicle history report?", true);
    focusInView("[data-scan-receipt]");
    return;
  }

  showReceiptStatus("Report read. Check the records and tap Add.");
  openCarfaxChecklist(path, found, withoutDate);
});

// The checklist: newest first, each ticked unless you already have a
// record on that date.
function openCarfaxChecklist(path, records, withoutDate = 0) {
  carfaxPath = path;
  carfaxRecords = [...records].sort((a, b) => b.date.localeCompare(a.date));
  const asset = assetsById.get(carfaxAssetId);
  const haveDates = new Set(allRecords.filter((r) => r.asset_id === carfaxAssetId).map((r) => r.done_on));
  let alreadyHave = 0;

  carfaxList.replaceChildren(...carfaxRecords.map((record, i) => {
    const item = document.createElement("li");
    item.className = "starter-task carfax-row";
    const box = document.createElement("input");
    box.type = "checkbox";
    box.id = "carfax-" + i;
    box.value = String(i);
    box.checked = !haveDates.has(record.date);
    if (!box.checked) alreadyHave++;
    const label = document.createElement("label");
    label.htmlFor = box.id;
    label.append(record.title);
    const km = record.mileage_km !== null ? numberFormat.format(record.mileage_km) + " km" : null;
    const meta = [record.date, km, record.shop, record.location].filter(Boolean).join(" · ");
    label.append(makeMeta(meta, "record-meta"));
    if (record.details) label.append(makeMeta(record.details, "record-meta"));
    if (!box.checked) label.append(makeMeta("You already have a record on this date", "record-meta"));
    item.append(box, label);
    return item;
  }));

  document.getElementById("carfax-hint").textContent =
    "Found " + plural(carfaxRecords.length, "service record") + " for " + assetTitle(asset) + ". " +
    "Untick any you don't want." +
    (alreadyHave === 1 ? " 1 is on a date you already have a record for, so it starts unticked." : "") +
    (alreadyHave > 1 ? " " + alreadyHave + " are on dates you already have records for, so they start unticked." : "") +
    (withoutDate === 1 ? " 1 more had no usable date, so it's left out." : "") +
    (withoutDate > 1 ? " " + withoutDate + " more had no usable date, so they're left out." : "");
  carfaxFormError.textContent = "";
  updateCarfaxButton();
  carfaxDialog.showModal();
}

function checkedCarfaxRecords() {
  return [...carfaxList.querySelectorAll("input:checked")].map((box) => carfaxRecords[Number(box.value)]);
}

function updateCarfaxButton() {
  const count = checkedCarfaxRecords().length;
  saveCarfaxBtn.textContent = count === 0 ? "Add records" : "Add " + plural(count, "record");
}
carfaxList.addEventListener("change", updateCarfaxButton);

carfaxDialog.addEventListener("close", async () => {
  // Closed without saving: remove the uploaded report again.
  if (!carfaxPath) return;
  const path = carfaxPath;
  carfaxPath = null;
  showReceiptStatus("Nothing added. Removing the uploaded report…");
  const { data, error } = await db.storage.from("receipts").remove([path]);
  showReceiptStatus(error || !data || data.length === 0
    ? "Nothing added, but the uploaded report couldn't be removed."
    : "Nothing added. The uploaded report was removed.", Boolean(error));
  focusInView("[data-scan-receipt]");
});
document.getElementById("cancel-carfax-btn").addEventListener("click", () => carfaxDialog.close());

document.getElementById("carfax-form").addEventListener("submit", async (event) => {
  event.preventDefault();
  const chosen = checkedCarfaxRecords();
  if (chosen.length === 0) {
    carfaxFormError.textContent = "Tick at least one record, or tap Cancel.";
    return;
  }

  saveCarfaxBtn.disabled = true;
  carfaxFormError.textContent = "";
  // One insert for all of them: they're all added, or none are.
  const rows = chosen.map((record) => ({
    asset_id: carfaxAssetId,
    done_on: record.date,
    description: record.title.slice(0, 200),
    shop: record.shop,
    location: record.location || null,
    mileage_km: record.mileage_km,
    notes: record.details,
    receipt_path: carfaxPath,
    from_carfax: true, // shows the report icon on these records
  }));
  const { error } = await db.from("maintenance_records").insert(rows);
  saveCarfaxBtn.disabled = false;

  if (error) {
    carfaxFormError.textContent = "Couldn't add the records: " + error.message;
    return;
  }

  carfaxPath = null; // saved, so closing doesn't remove the report
  carfaxDialog.close();
  await loadAssets();
  showReceiptStatus(plural(rows.length, "record") + " added from your CARFAX report.");
  focusInView("[data-scan-receipt]");
});

// Clear old household messages, e.g. after signing out.
function resetHouseholdUI() {
  if (tourDialog.open) tourDialog.close();
  inviteResult.textContent = "";
  memberResult.textContent = "";
  memberList.replaceChildren();
  leaveBtn.hidden = true;
  resetInvitesBtn.hidden = true;
  proCheckedThisVisit = false; // check again for whoever signs in next
  joinResult.textContent = "";
  joinForm.reset();
  inviteRefused.textContent = "";
  historySearch.value = ""; // so the next person doesn't see what was typed
  thingsSearch.value = "";
  currentHouseholdId = null;
  showReceiptStatus("");
  assetsStatus.textContent = "";
  allAssets = [];
  allRecords = [];
  recordsFailed = false;
  allReminders = [];
  remindersFailed = false;
  assetsById.clear();
  recordsById.clear();
  remindersById.clear();
  dueSoon.replaceChildren();
  assetList.replaceChildren();
  householdTimeline.replaceChildren();
  assetsEmpty.hidden = true;
  document.getElementById("home-things").replaceChildren();
  homeView.hidden = false;
  thingsView.hidden = true;
  historyView.hidden = true;
  remindersView.hidden = true;
  insightsView.hidden = true;
  householdView.hidden = true;
  adminView.hidden = true;
  adminList.replaceChildren();
  feedbackNotice.hidden = true;
  signupNotice.hidden = true;
  assetView.hidden = true;
}

// ---------- Start up ----------
// Remembers who was signed in, so we can tell when it changes.
let currentUserId = undefined;

// Runs once on page load, and again whenever the sign-in state changes.
db.auth.onAuthStateChange((event, session) => {
  if (!session) isChoosingPassword = false; // the reset link didn't work
  if (isChoosingPassword) showNewPasswordForm(session);
  else handleSignInChange(session);
});

function handleSignInChange(session) {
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
  // Assets load after the household, because a brand-new user
  // needs their household created first.
  if (session) {
    loadUsedFeatures(session.user);
    setTimeout(async () => {
      await loadHousehold();
      loadAssets();
      showWelcomeIfNew(session.user);
    }, 0);
  }
}

// ---------- Install Grommet as an app ----------
// Chrome and Edge (Android, computers) offer their own install prompt: we
// save it and show it when Install is pressed. Safari on iPhone and iPad has
// no prompt, so Install shows the steps (Share → Add to Home Screen).
// Android browsers can hold their prompt back, or not have one (Firefox), so
// there Install shows steps too whenever there's no prompt to open.
// The card hides once Grommet is opened as an app, or after "Not now"
// (remembered on this device).
const installCard = document.getElementById("install-card");
const installBtn = document.getElementById("install-btn");
const installDialog = document.getElementById("install-dialog");
let installPrompt = null; // the browser's saved install prompt, if it gave one

const IS_ANDROID = /Android/.test(navigator.userAgent);
const IS_IOS = /iPhone|iPad|iPod/.test(navigator.userAgent) ||
  (!IS_ANDROID && navigator.platform === "MacIntel" && navigator.maxTouchPoints > 1); // iPads ask for the desktop site

// Each kind of phone has its own steps in the pop-up.
document.getElementById("install-help-ios").hidden = IS_ANDROID;
document.getElementById("install-help-android").hidden = !IS_ANDROID;

function isInstalledApp() {
  return window.matchMedia("(display-mode: standalone)").matches || navigator.standalone === true;
}

function updateInstallCard() {
  // Chrome's app and its tabs share this note, so the card stays away in both.
  if (isInstalledApp()) localStorage.setItem("grommet-installed", "yes");
  const alreadyInstalled = localStorage.getItem("grommet-installed") === "yes";
  const canInstall = installPrompt !== null || IS_IOS || (IS_ANDROID && !alreadyInstalled);
  const saidNotNow = localStorage.getItem("grommet-install-later") === "yes";
  installCard.hidden = isInstalledApp() || !canInstall || saidNotNow;
}

window.addEventListener("beforeinstallprompt", (event) => {
  event.preventDefault(); // keep the prompt for our own button
  installPrompt = event;
  localStorage.removeItem("grommet-installed"); // the browser only offers this when it isn't installed
  updateInstallCard();
});

window.addEventListener("appinstalled", () => {
  installPrompt = null;
  localStorage.setItem("grommet-installed", "yes");
  updateInstallCard();
  assetsStatus.classList.remove("error", "working");
  assetsStatus.textContent = "Grommet is installed. Open it from your home screen.";
});

installBtn.addEventListener("click", async () => {
  if (installPrompt) {
    installPrompt.prompt();
    await installPrompt.userChoice; // installed or dismissed; a prompt can only be used once
    installPrompt = null;
    updateInstallCard();
  } else {
    installDialog.showModal();
  }
});

document.getElementById("install-later-btn").addEventListener("click", () => {
  localStorage.setItem("grommet-install-later", "yes");
  installCard.hidden = true;
  document.getElementById("home-heading").focus();
});

document.getElementById("install-dialog-close").addEventListener("click", () => installDialog.close());
installDialog.addEventListener("close", () => installBtn.focus());

updateInstallCard();
