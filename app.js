// ==========================================================
// Grommet app logic
// Plain JavaScript, no framework. Features get added here
// one at a time.
//
// Reminder: never put secret keys in this file. Everyone can
// see it. Only the Supabase "anon" (public) key belongs here.
// ==========================================================

// Show the current year in the footer.
document.getElementById("year").textContent = new Date().getFullYear();
