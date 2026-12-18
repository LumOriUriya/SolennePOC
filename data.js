// "LumOU DB" (Supabase). The anon key is public by design; RLS lets anon read products and insert reservations only.
window.DB = {
  url: "https://hjlxuihsfsmnypzvrpwr.supabase.co",
  key: "eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6ImhqbHh1aWhzZnNtbnlwenZycHdyIiwicm9sZSI6ImFub24iLCJpYXQiOjE3OTYzMTUwMjMsImV4cCI6MjExMTg5MTAyM30.Y1mDdNGX3MtqXDED7kO2zLrP9juIHU2zxB2YaG1a4V4",
  schema: "solenne",
};

// Fictional demo brand. Contact email stays a placeholder until a client gives one; placeholders are never shown.
window.BRAND = {
  id: "solenne",
  name: "SOLENNE",
  product: "Solenne Nº1",
  email: "hello@example.com",
  lang: "he",
};

// Fallback when solenne.products is not reachable (before setup.sql runs, or offline).
window.PRODUCTS = [
  { size_ml: 30, price: 420, available: true, name: { he: "Solenne Nº1, 30 מ״ל", en: "Solenne Nº1, 30 ml", ru: "Solenne Nº1, 30 мл", ar: "Solenne Nº1، 30 مل" } },
  { size_ml: 50, price: 590, available: true, name: { he: "Solenne Nº1, 50 מ״ל", en: "Solenne Nº1, 50 ml", ru: "Solenne Nº1, 50 мл", ar: "Solenne Nº1، 50 مل" } },
  { size_ml: 100, price: 840, available: true, name: { he: "Solenne Nº1, 100 מ״ל", en: "Solenne Nº1, 100 ml", ru: "Solenne Nº1, 100 мл", ar: "Solenne Nº1، 100 مل" } },
];
