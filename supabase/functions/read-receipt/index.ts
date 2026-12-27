// ==========================================================
// read-receipt: a Supabase Edge Function
//
// The app sends the path of an uploaded receipt, e.g.
//   { "path": "<household id>/<random id>.jpg" }
// This function:
//   1. checks who is signed in,
//   2. downloads the receipt AS THAT USER (so storage security
//      rules still apply: you can only read your household's files),
//   3. sends it to Gemini with the secret GEMINI_API_KEY,
//   4. saves Gemini's token counts to the usage_log table,
//   5. returns what Gemini read, as JSON:
//      { title, vendor, location, date, total, mileage_km,
//        line_items: [{ description, item_code, quantity, unit_price, cost }] }
//
// With { "path": "…/report.pdf", "kind": "carfax" } it reads a CarFax
// vehicle history report instead and returns every service record:
//      { records: [{ date, mileage_km, shop, location, title, details }] }
//
// The Gemini key is a Supabase secret. It never appears in this
// file or in the browser.
// ==========================================================

import { createClient, type SupabaseClient } from "jsr:@supabase/supabase-js@2";
import { encodeBase64 } from "jsr:@std/encoding@1/base64";

// Which Gemini model to use. Change it without touching code by
// setting a GEMINI_MODEL secret.
const MODEL = Deno.env.get("GEMINI_MODEL") ?? "gemini-3.8-flash";

// The model for the second try, e.g. a lighter one that's less likely
// to be busy at the same time (we use gemini-3.5-flash-lite). Set with a GEMINI_FALLBACK_MODEL secret;
// without it, the second try uses the same model.
const FALLBACK_MODEL = Deno.env.get("GEMINI_FALLBACK_MODEL") ?? MODEL;

// Stop waiting for Gemini after this long. Two tries plus the pause
// stay well under Supabase's 150-second limit for a function.
// CarFax reports are many pages long, so they get longer.
const TRY_TIME_LIMIT_MS = 40_000;
const CARFAX_TRY_TIME_LIMIT_MS = 70_000;

// Lets the browser call this function from another address
// (localhost while testing, GitHub Pages later).
const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
};

// Send a JSON answer back to the app.
function reply(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { ...corsHeaders, "Content-Type": "application/json" },
  });
}

// What we ask Gemini to read from the receipt.
const PROMPT = `You are reading a receipt for a Canadian household's maintenance log.
Return only what is printed on the receipt. If something isn't shown, use null.
The file may have several pages. They are all one receipt: list each item once,
even if it shows on two photos, and take the total from the final amount paid.
- title: a short name for what was done, in plain words a homeowner would use,
  at most 40 characters, in sentence case. No part numbers, codes or fees.
  Examples: "Oil change", "Full service, brakes and battery", "Furnace filter".
- vendor: the business name.
- location: the business's city and province or state, written like
  "Boisbriand, QC" (two-letter province or state code). null if not shown.
- date: the purchase or service date as YYYY-MM-DD. On an invoice, use the
  invoice date. It may be printed like "07MAR24" (day, month, year: 2024-03-07).
  Look on every page before using null.
- total: the final amount paid in dollars, including tax, as a number (e.g. 89.99).
- gst_hst: the GST or HST charged, in dollars, from its own printed line
  (also printed as TPS or TVH). null if no such line is printed.
- qst: the QST charged (also printed as TVQ). null if not printed.
- pst: the provincial sales tax charged (PST, RST or TVP, not QST). null if not printed.
  Never work a tax out from the prices. Don't use tax registration numbers
  or percentages as amounts. If a tax is printed on several lines, add them up.
- mileage_km: the vehicle odometer reading if shown, as a whole number of kilometres.
  If it is shown in miles, convert to kilometres. Otherwise null.
- line_items: each item or service bought, and each extra fee charged:
  eco or environmental handling fees (EHF), shop supplies, shipping, disposal.
  Include a fee even when it's printed beside the taxes or totals, but only once.
  Don't include subtotal, tax, discount, total or payment lines.
  - description: the product or service name only, as printed, without any
    part number, SKU, UPC, barcode or other code. For labour, name the job that
    was done, not the problem, cause or customer's complaint printed near it.
    On repair invoices the job is often a heading above the labour line.
    Example: heading "H BRAKE SERVICE", then "99 WORN PADS", then labour
    120.00 → description "BRAKE SERVICE", item_code null.
  - item_code: the part number, SKU, UPC or barcode printed with that item,
    exactly as printed. null if there isn't one.
  - quantity: how many were bought, as a number (can be a decimal, e.g. 4.5 litres).
    Use 1 if no quantity is shown.
  - unit_price: the price for one, as a number, if shown. Otherwise null.
  - cost: the line's total (quantity × unit price, after any line discount),
    as a number.
  Example: "15208AA21A ELEM CP-OIL FLTR" → description "ELEM CP-OIL FLTR",
  item_code "15208AA21A".`;

// The exact shape of the answer. Gemini must reply in this format.
const RECEIPT_SCHEMA = {
  type: "OBJECT",
  properties: {
    title: { type: "STRING", nullable: true },
    vendor: { type: "STRING", nullable: true },
    location: { type: "STRING", nullable: true },
    date: { type: "STRING", nullable: true, description: "YYYY-MM-DD" },
    total: { type: "NUMBER", nullable: true },
    gst_hst: { type: "NUMBER", nullable: true },
    qst: { type: "NUMBER", nullable: true },
    pst: { type: "NUMBER", nullable: true },
    mileage_km: { type: "INTEGER", nullable: true },
    line_items: {
      type: "ARRAY",
      items: {
        type: "OBJECT",
        properties: {
          description: { type: "STRING" },
          item_code: { type: "STRING", nullable: true },
          quantity: { type: "NUMBER", nullable: true },
          unit_price: { type: "NUMBER", nullable: true },
          cost: { type: "NUMBER", nullable: true },
        },
        required: ["description", "item_code", "quantity", "unit_price", "cost"],
      },
    },
  },
  required: ["title", "vendor", "location", "date", "total", "gst_hst", "qst", "pst", "mileage_km", "line_items"],
};

// What we ask Gemini to read from a CarFax report.
const CARFAX_PROMPT = `You are reading a CARFAX vehicle history report for a Canadian household's maintenance log.
List every service, maintenance, repair or inspection that was done to the vehicle,
oldest first. One entry per visit (date and place).
The same visit often appears in more than one section of the report (for example
"Service Records" and "Detailed History"): list it only once, with all its details.
Leave out anything that isn't work done on the vehicle: registrations, ownership
changes, title or lien records, accident or damage reports, insurance claims,
listings for sale, auctions, odometer readings on their own, recalls that were
only announced, and CARFAX's own notes.
For each entry:
- date: the date as YYYY-MM-DD.
- mileage_km: the odometer reading as a whole number of kilometres. If it is in
  miles, convert to kilometres. null if not shown.
- shop: the name of the business or source that did the work, as printed,
  without its address. null if not shown.
- location: that business's city and province or state, written like
  "Boisbriand, QC" (two-letter code). null if not shown.
- title: a short name for what was done, in plain words a car owner would use,
  at most 40 characters, in sentence case. Examples: "Oil change",
  "Oil change and brake pads", "Safety inspection". If the report only says
  the vehicle was serviced, with no details, use "Service visit".
- details: every item of work listed for that visit, joined with "; ",
  as printed but tidied (no codes). null if there is nothing beyond the title.
Return only what is printed. Don't invent entries.`;

const CARFAX_SCHEMA = {
  type: "OBJECT",
  properties: {
    records: {
      type: "ARRAY",
      items: {
        type: "OBJECT",
        properties: {
          date: { type: "STRING", nullable: true, description: "YYYY-MM-DD" },
          mileage_km: { type: "INTEGER", nullable: true },
          shop: { type: "STRING", nullable: true },
          location: { type: "STRING", nullable: true },
          title: { type: "STRING" },
          details: { type: "STRING", nullable: true },
        },
        required: ["date", "mileage_km", "shop", "location", "title", "details"],
      },
    },
  },
  required: ["records"],
};

// Returns a message if this household has used all its free scans
// this month, or null if the scan can go ahead.
async function scanLimitReached(supabase: SupabaseClient, path: string): Promise<string | null> {
  const { data: plans, error } = await supabase.rpc("my_plan");
  if (error || !plans || !plans[0]) {
    console.log("Couldn't check the plan, letting the scan through:", error?.message);
    return null;
  }
  const plan = plans[0];
  if (plan.is_pro || plan.scans_this_month < plan.scan_limit) return null;

  // Reading the same receipt again (e.g. after a timeout) is free.
  const { data: earlier } = await supabase
    .from("usage_log")
    .select("id")
    .eq("function_name", "read-receipt")
    .eq("receipt_path", path)
    .limit(1);
  if (earlier && earlier.length > 0) return null;

  return `You've used all ${plan.scan_limit} free scans this month, so this receipt wasn't read. ` +
    "Scans reset on the 1st.";
}

Deno.serve(async (req) => {
  // The browser asks "may I call you?" first. Always say yes.
  if (req.method === "OPTIONS") return new Response("ok", { headers: corsHeaders });
  if (req.method !== "POST") return reply({ error: "Use POST." }, 405);

  const apiKey = Deno.env.get("GEMINI_API_KEY");
  if (!apiKey) return reply({ error: "The GEMINI_API_KEY secret isn't set." }, 500);

  // ---------- 1. Who is signed in? ----------
  const authHeader = req.headers.get("Authorization");
  if (!authHeader) return reply({ error: "You need to be signed in." }, 401);

  // This client acts as the signed-in user, so every database and
  // storage request follows that user's security rules.
  const supabase = createClient(
    Deno.env.get("SUPABASE_URL")!,
    Deno.env.get("SUPABASE_ANON_KEY")!,
    { global: { headers: { Authorization: authHeader } } },
  );

  const token = authHeader.replace("Bearer ", "");
  const { data: userData, error: userError } = await supabase.auth.getUser(token);
  if (userError || !userData.user) return reply({ error: "You need to be signed in." }, 401);

  // ---------- 2. Which receipt ----------
  let path: unknown;
  let kind: unknown;
  try {
    ({ path, kind } = await req.json());
  } catch {
    // handled just below
  }
  if (typeof path !== "string" || path === "") {
    return reply({ error: "Send the receipt's path, e.g. { \"path\": \"…/receipt.jpg\" }." }, 400);
  }
  const isCarfax = kind === "carfax";
  if (isCarfax && !path.endsWith(".pdf")) {
    return reply({ error: "A CARFAX report needs to be a PDF." }, 400);
  }

  // ---------- 3. Free plan: at most 10 scans a month (sql/017) ----------
  // Pro households have no limit. A receipt already read this month
  // doesn't count again. If the check itself fails we let the scan
  // through, so a hiccup never blocks someone.
  const limitMessage = await scanLimitReached(supabase, path);
  if (limitMessage) return reply({ error: limitMessage, code: "scan_limit" }, 403);

  const { data: file, error: downloadError } = await supabase.storage.from("receipts").download(path);
  if (downloadError || !file) {
    return reply({ error: "Receipt not found, or it isn't in your household." }, 404);
  }

  const mimeType = path.endsWith(".pdf") ? "application/pdf" : "image/jpeg";
  const fileBase64 = encodeBase64(new Uint8Array(await file.arrayBuffer()));

  // ---------- 4–6. Ask Gemini, log usage, send back the answer ----------
  // If the first try fails for a reason that might fix itself (Gemini
  // busy or too slow, a network hiccup, a garbled answer), wait a moment
  // and try once more with the fallback model. A second failure goes
  // back to the app as an error, and the app opens the form to fill in by hand.
  let lastError = "";
  for (let attempt = 1; attempt <= 2; attempt++) {
    if (attempt === 2) {
      console.log("Trying Gemini again after:", lastError);
      await new Promise((resolve) => setTimeout(resolve, 2000));
    }
    const model = attempt === 1 ? MODEL : FALLBACK_MODEL;
    const result = await askGemini(model, apiKey, mimeType, fileBase64, supabase, path, isCarfax);
    if (result.receipt) {
      return isCarfax
        ? reply({ carfax: result.receipt, model: result.model })
        : reply({ receipt: result.receipt, model: result.model });
    }
    lastError = result.error;
    if (!result.worthRetrying) break;
  }
  return reply({ error: lastError }, 502);
});

// One try at reading the receipt with Gemini. Returns either
// { receipt, model } or { error, worthRetrying }.
async function askGemini(
  model: string,
  apiKey: string,
  mimeType: string,
  fileBase64: string,
  supabase: SupabaseClient,
  path: string,
  isCarfax = false,
): Promise<{ receipt?: unknown; model?: string; error: string; worthRetrying: boolean }> {
  const busy = isCarfax
    ? "The AI couldn't read this report. Try again in a moment."
    : "The AI couldn't read this receipt. Try again in a moment.";
  const prompt = isCarfax ? CARFAX_PROMPT : PROMPT;
  const schema = isCarfax ? CARFAX_SCHEMA : RECEIPT_SCHEMA;
  const timeLimit = isCarfax ? CARFAX_TRY_TIME_LIMIT_MS : TRY_TIME_LIMIT_MS;

  let geminiResponse: Response;
  let gemini;
  try {
    geminiResponse = await fetch(
      `https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent`,
      {
        method: "POST",
        // Give up if Gemini takes too long (it can hang when it's busy).
        signal: AbortSignal.timeout(timeLimit),
        headers: { "Content-Type": "application/json", "x-goog-api-key": apiKey },
        body: JSON.stringify({
          contents: [{
            parts: [
              { text: prompt },
              { inline_data: { mime_type: mimeType, data: fileBase64 } },
            ],
          }],
          generationConfig: model === MODEL
            ? {
              temperature: 0, // same receipt → same answer
              responseMimeType: "application/json",
              responseSchema: schema,
              // Reading a receipt is simple, so ask for as little "thinking"
              // as possible. It's what made reading slow (1–2 minutes).
              thinkingConfig: { thinkingLevel: "low" },
            }
            : {
              // The fallback model (e.g. gemini-3.5-flash-lite) refuses
              // temperature and "low" thinking, so it gets just the answer
              // format. Its own default is already minimal thinking.
              responseMimeType: "application/json",
              responseSchema: schema,
            },
        }),
      },
    );
    gemini = await geminiResponse.json().catch(() => null);
  } catch (err) {
    // Too slow, or couldn't reach Gemini at all (network problem).
    const tooSlow = err instanceof DOMException && err.name === "TimeoutError";
    console.error(tooSlow ? `Gemini (${model}) took over ${timeLimit / 1000} s` : "Couldn't reach Gemini:", String(err));
    return { error: busy, worthRetrying: true };
  }

  // Log the token counts whenever Gemini reports usage, even if the
  // answer turns out to be unusable, because the call still costs money.
  const usage = gemini?.usageMetadata;
  if (usage) {
    const { error: logError } = await supabase.from("usage_log").insert({
      function_name: "read-receipt",
      model: gemini.modelVersion ?? model,
      prompt_tokens: usage.promptTokenCount ?? 0,
      output_tokens: usage.candidatesTokenCount ?? 0,
      thinking_tokens: usage.thoughtsTokenCount ?? 0,
      total_tokens: usage.totalTokenCount ?? 0,
      receipt_path: path,
    });
    if (logError) console.error("Couldn't save usage:", logError.message);
  }

  if (!geminiResponse.ok) {
    console.error(`Gemini (${model}) error:`, geminiResponse.status, JSON.stringify(gemini?.error ?? gemini));
    // 429 = too many requests, 5xx = Gemini's own trouble: worth another try.
    // Anything else (e.g. 400, a bad request) would just fail again.
    const status = geminiResponse.status;
    return { error: busy, worthRetrying: status === 429 || status >= 500 };
  }

  const text = (gemini?.candidates?.[0]?.content?.parts ?? [])
    .map((part: { text?: string }) => part.text ?? "")
    .join("");

  try {
    return { receipt: JSON.parse(text), model: gemini.modelVersion ?? model, error: "", worthRetrying: false };
  } catch {
    console.error("Gemini didn't return JSON:", text.slice(0, 500));
    return { error: "The AI's answer couldn't be read. Try again.", worthRetrying: true };
  }
}
