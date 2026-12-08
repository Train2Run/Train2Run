"use strict";

/* =========================================================
   All text in one place, in French and English
   ========================================================= */
const TEXT = {
  fr: {
    tagline: "Quelle tenue aujourd'hui ?",
    langLabel: "Langue",
    cityLabel: "Ville",
    searchButton: "Voir",
    coldLabel: "Ton ressenti",
    cold: "Frileux",
    notCold: "Pas frileux",
    sessionLabel: "Ta séance",
    sessions: { easy: "Facile", intense: "Intense", long: "Longue", race: "Compét" },
    recentLabel: "Villes récentes",
    useLocation: "Ma position",
    useLocationHint: "Utiliser ma position",
    myLocation: "Ta position",
    welcomeTitle: "Prêt à courir ?",
    welcomeText: "Pour savoir quoi mettre, utilise ta position. Tu peux aussi taper une ville ci-dessus.",
    welcomeTextNoGeo: "Pour savoir quoi mettre, tape une ville ci-dessus.",
    welcomeButton: "Utiliser ma position",
    loading: "Je regarde la météo…",
    locating: "Je cherche ta position…",
    feelsLike: (t) => `Ressenti ${t} °C`,
    // Under the big feels-like number: the real temperature
    realTemp: (t) => `Ressenti · réel ${t} °C`,
    humidity: "Humidité",
    wind: "Vent",
    rain: "Pluie aujourd'hui",
    outfitTitle: "Ta tenue pour courir",
    adjusted: (from, to, reasons) => `Ressenti ${from} °C → Ajusté à ${to} °C (${reasons})`,
    reasonCold: "frileux",
    reasonSession: { intense: "intense", long: "sortie longue", race: "compét" },
    fuelButton: "Ton carburant avec Fuel2Run",
    fuelText: "Ta tenue est prête… et ton carburant ? Fuel2Run, ton partenaire pour planifier glucides et hydratation jusqu'à l'arrivée.",
    tipsTitle: "Conseils",
    forecastTitle: "Prévisions sur 7 jours",
    today: "Aujourd'hui",
    low: "min",
    high: "max",
    // F14: slot received from Train2Run
    rainSlot: "Pluie à cette heure",
    slotLine: (when) => `Pour ta séance Train2Run : ${when}`,
    slotLater: (date) => `Ta séance Train2Run : prévision disponible à partir du ${date}. Voici la météo d'aujourd'hui.`,
    backToNow: "Revenir à maintenant",
    at: "à",
    // F16: hour by hour
    hoursLabel: "Heure de ta sortie",
    now: "Maint.",
    hourLabel: (h) => `${h} h`,
    rainHour: "Pluie à cette heure",
    // F17: outfit sections and products from Fusion
    sections: { top: "Haut", bottom: "Bas", extras: "Accessoires" },
    shopLoading: "Je cherche chez Fusion…",
    shopEmpty: "Rien en stock chez Fusion pour l'instant.",
    shopError: "La boutique Fusion ne répond pas pour le moment.",
    shopAll: "Voir toute la gamme chez Fusion",
    credit: "Météo : Open-Meteo.com",
    errors: {
      empty: "Tape le nom d'une ville pour commencer.",
      notFound: (city) => `On n'a pas trouvé « ${city} ». Vérifie l'orthographe ?`,
      offline: "Pas de connexion internet, on dirait. Vérifie ton Wi-Fi : la météo se recharge toute seule dès que ça revient.",
      service: "La météo ne répond pas pour le moment. Réessaie dans un instant.",
      geoDenied: "Tu n'as pas autorisé l'accès à ta position. Tu peux l'autoriser dans les réglages du navigateur, ou taper une ville.",
      geoUnavailable: "Impossible de trouver ta position pour le moment. Réessaie, ou tape une ville.",
      geoUnsupported: "Ton navigateur ne permet pas d'utiliser ta position. Tape une ville.",
    },
  },

  en: {
    tagline: "What should I wear today?",
    langLabel: "Language",
    cityLabel: "City",
    searchButton: "Go",
    coldLabel: "How you feel the cold",
    cold: "Run cold",
    notCold: "Run warm",
    sessionLabel: "Your session",
    sessions: { easy: "Easy", intense: "Intense", long: "Long", race: "Race" },
    recentLabel: "Recent cities",
    useLocation: "My location",
    useLocationHint: "Use my location",
    myLocation: "Your location",
    welcomeTitle: "Ready to run?",
    welcomeText: "To know what to wear, use your location. You can also type a city above.",
    welcomeTextNoGeo: "To know what to wear, type a city above.",
    welcomeButton: "Use my location",
    loading: "Checking the weather…",
    locating: "Finding your location…",
    feelsLike: (t) => `Feels like ${t} °C`,
    // Under the big feels-like number: the real temperature
    realTemp: (t) => `Feels like · actual ${t} °C`,
    humidity: "Humidity",
    wind: "Wind",
    rain: "Rain today",
    outfitTitle: "Your running outfit",
    adjusted: (from, to, reasons) => `Feels like ${from} °C → Adjusted to ${to} °C (${reasons})`,
    reasonCold: "runs cold",
    reasonSession: { intense: "intense", long: "long run", race: "race" },
    fuelButton: "Plan your fuel with Fuel2Run",
    fuelText: "Outfit sorted… what about fuel? Fuel2Run, your partner to plan carbs and hydration all the way to the finish.",
    tipsTitle: "Tips",
    forecastTitle: "7-day forecast",
    today: "Today",
    low: "low",
    high: "high",
    // F14: slot received from Train2Run
    rainSlot: "Rain at that time",
    slotLine: (when) => `For your Train2Run session: ${when}`,
    slotLater: (date) => `Your Train2Run session: forecast available from ${date}. Here is today's weather.`,
    backToNow: "Back to now",
    at: "at",
    // F16: hour by hour
    hoursLabel: "Your run time",
    now: "Now",
    hourLabel: (h) => `${h}:00`,
    rainHour: "Rain at that time",
    // F17: outfit sections and products from Fusion
    sections: { top: "Top", bottom: "Bottom", extras: "Accessories" },
    shopLoading: "Looking at Fusion…",
    shopEmpty: "Nothing in stock at Fusion right now.",
    shopError: "The Fusion shop isn't answering right now.",
    shopAll: "See the full range at Fusion",
    credit: "Weather: Open-Meteo.com",
    errors: {
      empty: "Type a city name to get started.",
      notFound: (city) => `We couldn't find "${city}". Check the spelling?`,
      offline: "Looks like you're offline. Check your Wi-Fi: the weather reloads by itself as soon as you're back.",
      service: "The weather service isn't answering right now. Try again in a moment.",
      geoDenied: "You didn't allow access to your location. You can allow it in your browser settings, or type a city.",
      geoUnavailable: "We couldn't find your location right now. Try again, or type a city.",
      geoUnsupported: "Your browser can't share your location. Type a city instead.",
    },
  },
};

// Clothing, tips and weather texts come from the shared outfit.js (Outfit.TEXT)
for (const lang of Object.keys(TEXT)) Object.assign(TEXT[lang], Outfit.TEXT[lang]);

/* =========================================================
   Outfit rules: see outfit.js (shared with Train2Run) and
   the PRD "Outfit rules". Only interface icons live here.
   ========================================================= */
const ICONS = Object.assign({
  // Interface
  pin: '<path d="M12 21s-7-6.2-7-11.5a7 7 0 0 1 14 0C19 14.8 12 21 12 21z"/><circle cx="12" cy="9.5" r="2.5"/>',
  clock: '<circle cx="12" cy="12" r="9"/><path d="M12 7v5l3 2"/>',
  cold: '<path d="M12 3v18M4.2 7.5l15.6 9M4.2 16.5l15.6-9"/><path d="M9.5 4.5 12 6.5l2.5-2M9.5 19.5l2.5-2 2.5 2"/>',
  warm: '<circle cx="12" cy="12" r="4"/><path d="M12 2.5v2M12 19.5v2M4.6 4.6l1.4 1.4M18 18l1.4 1.4M2.5 12h2M19.5 12h2M4.6 19.4 6 18M18 6l1.4-1.4"/>',
  easy: '<path d="M4 18a8 8 0 1 1 16 0"/><path d="M12 18 8.5 13"/><path d="M4 18h16"/>',
  intense: '<path d="M12 21.5c3.9 0 7-2.8 7-6.8 0-4.2-3.1-6.6-4.3-10.2-1.4 1.8-1.9 3.4-1.9 5-1-.9-2-2.4-2-4.5C8.3 7.5 5 10.6 5 14.7c0 4 3.1 6.8 7 6.8z"/>',
  long: '<circle cx="6" cy="19" r="2"/><circle cx="18" cy="5" r="2"/><path d="M8 19h8.5a3.5 3.5 0 0 0 0-7h-9a3.5 3.5 0 0 1 0-7H16"/>',
  race: '<circle cx="12" cy="15" r="6"/><path d="M8.6 10.1 6 3h4l2 5 2-5h4l-2.6 7.1"/>',
  bulb: '<path d="M9 18h6M10 21h4"/><path d="M12 3a6 6 0 0 0-3.6 10.8c.7.6 1.1 1.3 1.1 2.2h5c0-.9.4-1.6 1.1-2.2A6 6 0 0 0 12 3z"/>',
  bolt: '<path d="M13 2 4 14h7l-1 8 9-12h-7z"/>',
  external: '<path d="M7 17 17 7M9 7h8v8"/>',
  chevron: '<path d="m9 6 6 6-6 6"/>',
}, Outfit.ICONS); // + clothing (F12) and tip icons

/* =========================================================
   F17: products from the Fusion shop (fusionworld.com, Shopify).
   Each piece of clothing → one or more ranges ("collections").
   keep / skip: optional filters on the product name. Gloves: no range.
   ========================================================= */
const SHOP = {
  base: "https://fusionworld.com",
  perPiece: 4,
  items: {
    beanie: { ranges: ["beanies"], keep: /beanie/i },
    headband: { ranges: ["beanies"], keep: /headband|cap/i },
    neckWarmer: { ranges: ["neck-gaiters"] },
    longSleeve: { ranges: ["running-long-sleeve-shirts"] },
    shortSleeve: { ranges: ["running-t-shirts"] },
    tankTop: { ranges: ["running-singlets", "sports-bras"] },
    extraLayers: { ranges: ["running-baselayers"], skip: /\bbra\b/i },
    windbreaker: { ranges: ["running-jackets"] },
    armSleeves: { ranges: ["arm-leg-warmers"], keep: /\barm\b/i },
    tights: { ranges: ["running-tights"], skip: /short|3\/4/i }, // long tights only
    shorts: { ranges: ["running-shorts"] },
    warmSocks: { ranges: ["running-socks"] },
    lightSocks: { ranges: ["running-socks"] },
  },
};
// Products for other sports, never shown
const SHOP_SKIP = /cycling|bike|swim/i;

const SESSION_ICON = { easy: "easy", intense: "intense", long: "long", race: "race" };
const SESSIONS = Outfit.SESSIONS;

function describeWeather(code, isDay) {
  return Outfit.describe(code, isDay, state.lang);
}

/* =========================================================
   Saved settings (browser localStorage)
   ========================================================= */
const STORAGE = {
  lang: "dress2run.lang",
  recent: "dress2run.recent",
  cold: "dress2run.cold",
  session: "dress2run.session",
  oldIntense: "dress2run.intense", // before the 4 session types
};
const MAX_RECENT = 5;

function load(key, fallback) {
  try {
    const value = localStorage.getItem(key);
    return value === null ? fallback : JSON.parse(value);
  } catch {
    return fallback;
  }
}

function save(key, value) {
  try {
    localStorage.setItem(key, JSON.stringify(value));
  } catch {
    // Storage unavailable: the app still works, it just won't remember
  }
}

function loadRecent() {
  const saved = load(STORAGE.recent, []);
  if (!Array.isArray(saved)) return [];
  // Keep only well-formed entries
  return saved
    .filter((p) => p && typeof p.name === "string" &&
      typeof p.latitude === "number" && typeof p.longitude === "number")
    .slice(0, MAX_RECENT);
}

function loadSession() {
  const saved = load(STORAGE.session, null);
  if (SESSIONS.includes(saved)) return saved;
  // Someone who had "Intense" on before keeps it
  return load(STORAGE.oldIntense, false) === true ? "intense" : "easy";
}

/* =========================================================
   App state
   ========================================================= */
// First-open defaults: French, "Pas frileux", "Facile", no city (welcome card)

const state = {
  lang: load(STORAGE.lang, "fr") === "en" ? "en" : "fr",
  cold: load(STORAGE.cold, false) === true,
  session: loadSession(),
  recent: loadRecent(),
  place: null,
  weather: null,
  message: null, // { kind, detail }
  slot: null, // F14: { date, time } received from Train2Run, for this visit only
  carry: null, // F13: { dur, km, … } of that session, passed on to Fuel2Run
  hour: null, // F16: "HH:00" today chosen in the hour strip (null = now), not saved
  openItem: null, // F17: the clothing card showing its products
};

const t = () => TEXT[state.lang];

/* =========================================================
   Open-Meteo API (free, no key)
   ========================================================= */
const GEO_URL = "https://geocoding-api.open-meteo.com/v1/search";
const FORECAST_URL = "https://api.open-meteo.com/v1/forecast";
const TIMEOUT_MS = 10000;

class FriendlyError extends Error {
  constructor(kind, detail) {
    super(kind);
    this.kind = kind;
    this.detail = detail;
  }
}

async function getJson(url) {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), TIMEOUT_MS);
  let response;
  try {
    response = await fetch(url, { signal: controller.signal });
  } catch {
    // The request never got an answer: no internet (even with Wi-Fi "on"),
    // DNS failure, or a connection so slow it timed out.
    throw new FriendlyError("offline");
  } finally {
    clearTimeout(timer);
  }
  if (!response.ok) throw new FriendlyError("service");
  try {
    return await response.json();
  } catch {
    throw new FriendlyError("service");
  }
}

async function findCity(name) {
  const params = new URLSearchParams({ name, count: "1", language: state.lang, format: "json" });
  const data = await getJson(`${GEO_URL}?${params}`);
  const r = data && Array.isArray(data.results) ? data.results[0] : null;
  if (!r || typeof r.latitude !== "number" || typeof r.longitude !== "number") {
    throw new FriendlyError("notFound", name);
  }
  return {
    name: r.name,
    admin1: r.admin1 || "",
    country: r.country || "",
    latitude: r.latitude,
    longitude: r.longitude,
  };
}

async function getWeather(place) {
  const params = new URLSearchParams({
    latitude: place.latitude,
    longitude: place.longitude,
    current: "temperature_2m,apparent_temperature,relative_humidity_2m,wind_speed_10m,weather_code,is_day",
    daily: "weather_code,temperature_2m_max,temperature_2m_min,precipitation_probability_max",
    hourly: Outfit.HOURLY, // F14: weather at a Train2Run session's time
    timezone: "auto",
    forecast_days: "7",
  });
  const data = await getJson(`${FORECAST_URL}?${params}`);
  if (!isCompleteWeather(data)) throw new FriendlyError("service");
  return data;
}

// Check every value the display needs, so a partial answer can't break the page
function isCompleteWeather(data) {
  const c = data && data.current;
  const d = data && data.daily;
  if (!c || !d) return false;
  const numbers = [c.temperature_2m, c.apparent_temperature, c.relative_humidity_2m, c.wind_speed_10m];
  if (!numbers.every((n) => typeof n === "number")) return false;
  const days = ["time", "weather_code", "temperature_2m_max", "temperature_2m_min"];
  return days.every((key) => Array.isArray(d[key]) && d[key].length > 0);
}

/* =========================================================
   The weather the outfit is chosen for: now, or the slot of a
   Train2Run session (F14) when the forecast covers it
   ========================================================= */
function view() {
  const w = state.weather;
  const atSlot = state.slot ? Outfit.atSlot(w, state.slot.date, state.slot.time) : null;
  if (atSlot) return { ...atSlot, isSlot: true, isAt: true };
  // F16: an hour of today chosen in the hour strip
  const atHour = state.hour ? Outfit.atSlot(w, today(), state.hour) : null;
  if (atHour) return { ...atHour, isSlot: false, isAt: true };
  const c = w.current;
  const rainList = w.daily.precipitation_probability_max;
  return {
    temperature: c.temperature_2m,
    apparent: c.apparent_temperature,
    humidity: c.relative_humidity_2m,
    wind: c.wind_speed_10m,
    code: c.weather_code,
    isDay: c.is_day,
    rain: Array.isArray(rainList) ? rainList[0] : null,
    isSlot: false,
    isAt: false,
  };
}

// Today's date at the place shown ("YYYY-MM-DD", local to that place)
function today() {
  return state.weather.daily.time[0];
}

/* =========================================================
   F14: slot received from Train2Run, F13: link to Fuel2Run
   ========================================================= */
// Reads "#src=train&date=…&time=…&type=…&city=…&lang=…"; invalid values are skipped
function readLink() {
  const hash = location.hash.slice(1);
  if (!hash) return null;
  const p = new URLSearchParams(hash);
  const link = {};
  const date = p.get("date");
  if (/^\d{4}-\d{2}-\d{2}$/.test(date || "") && !isNaN(new Date(date).getTime())) link.date = date;
  const time = p.get("time");
  link.time = /^([01]\d|2[0-3]):[0-5]\d$/.test(time || "") ? time : "12:00";
  const type = Outfit.FROM_TRAIN[p.get("type")];
  if (type) link.session = type;
  const city = (p.get("city") || "").trim();
  if (city && city.length <= 80) link.city = city;
  else if (p.get("here") === "1") link.here = true;
  if (p.get("lang") === "fr" || p.get("lang") === "en") link.lang = p.get("lang");
  // Session details for Fuel2Run: only passed on, Fuel2Run checks them against its own limits
  link.carry = {};
  for (const key of CARRY_KEYS) {
    const value = Number((p.get(key) || "").replace(",", "."));
    if (Number.isFinite(value) && value > 0 && value < 1000) link.carry[key] = String(value);
  }
  // Remove it from the address, so a reload applies nothing again
  history.replaceState(null, "", location.pathname + location.search);
  return link;
}

const CARRY_KEYS = ["dur", "km", "dplus", "weight", "age", "vo2", "hrMax"];

function fuelHref() {
  const base = "https://fuel2run.github.io/Fuel2Run/";
  if (!state.weather) return base;
  const v = view();
  const p = new URLSearchParams({ src: "dress", type: Outfit.TO_TYPE[state.session], lang: state.lang });
  if (typeof v.temperature === "number") p.set("temp", String(round(v.temperature)));
  if (v.isSlot) { p.set("date", state.slot.date); p.set("time", state.slot.time); }
  // The Train2Run session is still on screen: pass on its duration, distance and profile
  if (state.slot && state.carry) for (const [key, value] of Object.entries(state.carry)) p.set(key, value);
  return `${base}#${p}`;
}

function slotLabel() {
  const [y, m, d] = state.slot.date.split("-").map(Number);
  const day = new Intl.DateTimeFormat(state.lang, { weekday: "long", day: "numeric", month: "short" })
    .format(new Date(y, m - 1, d));
  const [h, min] = state.slot.time.split(":").map(Number);
  const time = state.lang === "fr" ? `${h} h${min ? ` ${String(min).padStart(2, "0")}` : ""}` : `${h}:${String(min).padStart(2, "0")}`;
  return `${capitalize(day)} · ${time}`;
}

function formatDate(iso) {
  const [y, m, d] = iso.split("-").map(Number);
  return new Intl.DateTimeFormat(state.lang, { weekday: "long", day: "numeric", month: "long" })
    .format(new Date(y, m - 1, d));
}

function renderSlot() {
  const box = $("slot");
  if (!state.slot || !state.weather) { box.hidden = true; return; }
  const tx = t();
  const covered = view().isSlot;
  const text = covered ? tx.slotLine(slotLabel()) : tx.slotLater(formatDate(Outfit.availableFrom(state.slot.date)));
  const back = make("button", "link-button", tx.backToNow);
  back.type = "button";
  back.addEventListener("click", () => {
    state.slot = null;
    state.session = loadSession(); // back to my saved switch
    renderToggles();
    renderResults();
  });
  box.replaceChildren(make("span", "", text), back);
  box.hidden = false;
}

/* =========================================================
   Display helpers
   ========================================================= */
const $ = (id) => document.getElementById(id);

function round(n) {
  return Math.round(n) + 0; // "+ 0" avoids showing "-0"
}

function make(tag, className, text) {
  const node = document.createElement(tag);
  if (className) node.className = className;
  if (text !== undefined) node.textContent = text;
  return node;
}

// A line icon, hidden from screen readers (they read the text next to it)
function icon(name, className = "icon") {
  const span = make("span", className);
  span.setAttribute("aria-hidden", "true");
  span.innerHTML = `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round">${ICONS[name] || ""}</svg>`;
  return span;
}

// Icon + text inside an element (buttons, titles)
function setLabel(node, iconName, text) {
  node.replaceChildren(icon(iconName), make("span", "", text));
}

function placeName(place) {
  if (place.isMyLocation) return t().myLocation;
  return [place.name, place.admin1, place.country]
    .filter((part, i, all) => part && all.indexOf(part) === i)
    .join(", ");
}

function capitalize(text) {
  return text.charAt(0).toUpperCase() + text.slice(1);
}

/* =========================================================
   Rendering
   ========================================================= */
function renderStaticText() {
  const tx = t();
  document.documentElement.lang = state.lang;
  $("lang-group").setAttribute("aria-label", tx.langLabel);
  $("city-label").textContent = tx.cityLabel;
  $("city-input").placeholder = tx.tagline; // the tagline lives in the search field
  $("search-button").textContent = tx.searchButton;
  $("cold-label").textContent = tx.coldLabel;
  setLabel($("btn-cold"), "cold", tx.cold);
  setLabel($("btn-not-cold"), "warm", tx.notCold);
  $("session-label").textContent = tx.sessionLabel;
  for (const session of SESSIONS) setLabel($(`btn-${session}`), SESSION_ICON[session], tx.sessions[session]);
  setLabel($("tips-title"), "bulb", tx.tipsTitle);
  // Fuel2Run link: bolt, name, and an arrow saying it opens another site
  setLabel($("fuel-link"), "bolt", tx.fuelButton);
  $("fuel-link").append(icon("external"));
  $("fuel-text").textContent = tx.fuelText;
  $("recent-label").textContent = tx.recentLabel;
  const canLocate = "geolocation" in navigator;
  $("welcome-title").textContent = tx.welcomeTitle;
  $("welcome-text").textContent = canLocate ? tx.welcomeText : tx.welcomeTextNoGeo;
  setLabel($("welcome-location"), "pin", tx.welcomeButton);
  $("welcome-location").hidden = !canLocate;
  setLabel($("btn-location"), "pin", tx.useLocation);
  $("btn-location").title = tx.useLocationHint;
  $("label-humidity").textContent = tx.humidity;
  $("label-wind").textContent = tx.wind;
  $("label-rain").textContent = tx.rain;
  $("stat-humidity").title = tx.humidity;
  $("stat-wind").title = tx.wind;
  $("stat-rain").title = tx.rain;
  $("outfit-title").textContent = tx.outfitTitle;
  $("forecast-title").textContent = tx.forecastTitle;
  $("credit").textContent = tx.credit;
}

function renderToggles() {
  for (const button of document.querySelectorAll("[data-lang]")) {
    button.setAttribute("aria-pressed", String(button.dataset.lang === state.lang));
  }
  for (const button of document.querySelectorAll("[data-setting]")) {
    const current = state[button.dataset.setting];
    button.setAttribute("aria-pressed", String(String(current) === button.dataset.value));
  }
}

function renderRecent() {
  const list = $("recent-list");
  list.replaceChildren();
  state.recent.forEach((place, index) => {
    const chip = make("button", "chip", place.name);
    chip.type = "button";
    chip.title = placeName(place);
    chip.dataset.index = String(index);
    list.appendChild(chip);
  });
  $("recent-icon").hidden = state.recent.length === 0;
  $("recent").hidden = state.recent.length === 0 && $("btn-location").hidden;
}

function renderMessage() {
  const box = $("message");
  const msg = state.message;
  if (!msg) {
    box.hidden = true;
    return;
  }
  const tx = t();
  let text;
  const isProgress = msg.kind === "loading" || msg.kind === "locating";
  if (isProgress) {
    text = tx[msg.kind];
  } else {
    const entry = tx.errors[msg.kind] || tx.errors.service;
    text = typeof entry === "function" ? entry(msg.detail) : entry;
  }
  box.textContent = text;
  box.classList.toggle("error", !isProgress);
  box.hidden = false;
}

function renderWeather() {
  const tx = t();
  const v = view();
  const [description, emoji] = describeWeather(v.code, v.isDay);
  const rain = v.rain;

  if (state.place.isMyLocation) setLabel($("city-name"), "pin", placeName(state.place));
  else $("city-name").textContent = placeName(state.place);
  $("weather-emoji").textContent = emoji;
  // Big: the feels-like temperature (what the outfit is chosen on); small: the real one
  $("temp").textContent = `${round(v.apparent)} °C`;
  $("temp").setAttribute("aria-label", tx.feelsLike(round(v.apparent)));
  $("description").textContent = description;
  $("feels-like").textContent = tx.realTemp(round(v.temperature));
  $("humidity").textContent = typeof v.humidity === "number" ? `${round(v.humidity)} %` : "—";
  $("wind").textContent = `${round(v.wind)} km/h`;
  $("rain").textContent = rain === null || rain === undefined ? "—" : `${round(rain)} %`;
  const rainLabel = v.isSlot ? tx.rainSlot : v.isAt ? tx.rainHour : tx.rain;
  $("label-rain").textContent = rainLabel;
  $("stat-rain").title = rainLabel;
  $("weather").hidden = false;
}

/* F16: today's hours, from now to 23:00, with the feels-like temperature.
   Tapping an hour = "I run at that time". Hidden while a Train2Run
   session is shown (F14): that session is for another moment. */
function renderHours() {
  const box = $("hours");
  const w = state.weather;
  const h = w && w.hourly;
  if (!w || state.slot || !h || !Array.isArray(h.time) || !Array.isArray(h.apparent_temperature)) {
    box.hidden = true;
    return;
  }
  const tx = t();
  const day = today();
  const nowHour = parseInt(String(w.current.time || "").slice(11, 13), 10);
  const buttons = [];
  const add = (value, label, code, isDay, apparent) => {
    const [description, emoji] = describeWeather(code, isDay);
    const feels = round(apparent);
    const button = make("button", "hour");
    button.type = "button";
    button.dataset.hour = value;
    button.setAttribute("aria-pressed", String((state.hour || "") === value));
    button.setAttribute("aria-label", `${label}, ${description}, ${tx.feelsLike(feels)}`);
    const pic = make("span", "hour-emoji", emoji);
    pic.setAttribute("aria-hidden", "true");
    button.append(make("span", "hour-time", label), pic, make("span", "hour-feels", `${feels}°`));
    buttons.push(button);
  };
  add("", tx.now, w.current.weather_code, w.current.is_day, w.current.apparent_temperature);
  h.time.forEach((time, i) => {
    const hour = parseInt(String(time).slice(11, 13), 10);
    if (String(time).slice(0, 10) !== day || !(hour > nowHour)) return; // later today only
    if (typeof h.apparent_temperature[i] !== "number") return;
    add(String(time).slice(11, 16), tx.hourLabel(hour), h.weather_code ? h.weather_code[i] : null,
      h.is_day ? h.is_day[i] === 1 : true, h.apparent_temperature[i]);
  });
  $("hours-list").replaceChildren(...buttons);
  $("hours-label").textContent = tx.hoursLabel;
  box.hidden = false;
}

function chooseHour(value) {
  state.hour = value || null;
  for (const button of $("hours-list").querySelectorAll("[data-hour]")) {
    button.setAttribute("aria-pressed", String(button.dataset.hour === (value || "")));
  }
  renderWeather();
  renderOutfit();
}

// Keep the pill on one line: shrink its text a little if it's too wide,
// so switching the profile never pushes the clothing lines down.
function fitPill() {
  const pill = $("outfit-band");
  pill.style.fontSize = "";
  let size = parseFloat(getComputedStyle(pill).fontSize);
  if (!pill.clientWidth) return; // card not visible yet
  while (pill.scrollWidth > pill.clientWidth && size > 9) {
    size -= 0.5;
    pill.style.fontSize = `${size}px`;
  }
}

function renderOutfit() {
  const tx = t();
  const v = view();
  const result = Outfit.build(v.apparent, state.cold, state.session);
  const feels = result.feels;
  const adjusted = result.adjusted;
  const outfit = result.groups;

  // One green pill: the feels-like temperature, plus the adjusted one when a switch is on
  const pill = $("outfit-band");
  if (state.cold || state.session !== "easy") {
    const reasons = [];
    if (state.cold) reasons.push(tx.reasonCold);
    if (state.session !== "easy") reasons.push(tx.reasonSession[state.session]);
    pill.textContent = tx.adjusted(feels, adjusted, reasons.join(" + "));
  } else {
    pill.textContent = tx.feelsLike(feels);
  }
  // F16: an hour chosen in the strip starts the pill, e.g. "18 h · Ressenti 4 °C"
  if (v.isAt && !v.isSlot) {
    pill.textContent = `${tx.hourLabel(parseInt(state.hour, 10))} · ${pill.textContent}`;
  }

  // F17: three sections. Top and Bottom (socks included) as cards,
  // Accessories (head, hands, arm sleeves) as chips on one line.
  const sections = outfitSections(outfit);
  const all = [...sections.top, ...sections.bottom, ...sections.extras];
  if (!all.includes(state.openItem)) state.openItem = null;
  const blocks = [];
  for (const key of ["top", "bottom"]) {
    if (sections[key].length === 0) continue; // an empty section is hidden
    blocks.push(sectionBlock(tx.sections[key], sections[key].map(pieceCard)));
  }
  if (sections.extras.length > 0) {
    const chips = make("div", "extras");
    chips.append(...sections.extras.map(pieceChip));
    const block = sectionBlock(tx.sections.extras, [chips]);
    // The products of an open accessory go under the whole line of chips
    if (sections.extras.includes(state.openItem)) {
      const box = make("div", "extras-products");
      box.appendChild(productsPanel(state.openItem));
      block.appendChild(box);
    }
    blocks.push(block);
  }
  $("outfit-groups").replaceChildren(...blocks);
  $("outfit").hidden = false;
  $("fuel").hidden = false; // the Fuel2Run link comes with the outfit
  $("fuel-link").href = fuelHref(); // F13: passes the temperature and session type
  fitPill(); // must run once the card is visible, to measure it
  renderTips(outfit, v);
}

/* =========================================================
   F17: clothing cards and Fusion products
   ========================================================= */
// The outfit's pieces in three sections; the rules (outfit.js) don't change
function outfitSections(groups) {
  const top = groups.top.filter((item) => item !== "armSleeves");
  return {
    top,
    bottom: [...groups.bottom, ...groups.feet], // socks belong to every outfit: with the bottom
    extras: [...groups.head, ...groups.hands, ...groups.top.filter((item) => item === "armSleeves")],
  };
}

function sectionBlock(title, children) {
  const block = make("div", "outfit-section");
  block.append(make("h3", "section-title", title), ...children);
  return block;
}

// Makes a card or chip open its products (when Fusion sells that piece).
// Cards get an arrow; chips don't (no room on a phone line): their
// green outline shows which one is open.
function makeOpener(node, item, withArrow = true) {
  const open = state.openItem === item;
  node.type = "button";
  node.dataset.item = item;
  node.setAttribute("aria-expanded", String(open));
  node.setAttribute("aria-controls", `products-${item}`);
  if (withArrow) node.appendChild(icon("chevron", "icon piece-arrow"));
}

// A card: icon, name, and (when Fusion sells it) an arrow that opens 4 products
function pieceCard(item) {
  const tx = t();
  const shop = SHOP.items[item];
  const card = make("div", "piece");
  const head = make(shop ? "button" : "div", "piece-head");
  head.append(icon(Outfit.ITEM_ICON[item], "icon item-icon"), make("span", "piece-name", tx.items[item]));
  card.appendChild(head);
  if (!shop) return card; // nothing at Fusion
  makeOpener(head, item);
  if (state.openItem === item) card.appendChild(productsPanel(item));
  return card;
}

// An accessory chip: same, smaller; its products open under the whole line
function pieceChip(item) {
  const tx = t();
  const shop = SHOP.items[item];
  const chip = make(shop ? "button" : "span", "piece-chip");
  chip.append(icon(Outfit.ITEM_ICON[item], "icon item-icon"), make("span", "", tx.items[item]));
  if (shop) makeOpener(chip, item, false); // gloves: plain, nothing at Fusion
  return chip;
}

function rangeUrl(range) {
  return `${SHOP.base}/collections/${range}`;
}

function productsPanel(item) {
  const tx = t();
  const shop = SHOP.items[item];
  const panel = make("div", "products");
  panel.id = `products-${item}`;
  const status = make("p", "products-status", tx.shopLoading);
  status.setAttribute("role", "status");
  const grid = make("div", "products-grid");
  const all = make("a", "products-all");
  all.href = rangeUrl(shop.ranges[0]);
  all.target = "_blank";
  all.rel = "noopener";
  all.append(make("span", "", tx.shopAll), icon("external"));
  panel.append(status, grid, all);

  loadProducts(item).then((products) => {
    if (products.length === 0) {
      status.textContent = tx.shopEmpty;
      return;
    }
    status.remove();
    grid.replaceChildren(...products.map(productCard));
  }).catch(() => {
    // The shop can't be reached: the link to the range stays
    status.textContent = tx.shopError;
  });
  return panel;
}

function productCard(p) {
  const link = make("a", "product");
  link.href = p.url;
  link.target = "_blank";
  link.rel = "noopener";
  if (p.image) {
    const img = make("img", "product-img");
    img.src = p.image;
    img.alt = ""; // the name is just below
    img.loading = "lazy";
    link.appendChild(img);
  } else {
    link.appendChild(make("span", "product-img"));
  }
  link.appendChild(make("span", "product-name", p.name));
  if (p.price !== null) link.appendChild(make("span", "product-price", formatPrice(p.price)));
  return link;
}

function formatPrice(n) {
  return new Intl.NumberFormat(state.lang === "fr" ? "fr-FR" : "en-IE", {
    style: "currency",
    currency: "EUR",
    minimumFractionDigits: Number.isInteger(n) ? 0 : 2,
  }).format(n);
}

// Products are loaded once per piece, only when its card is first opened
const productCache = new Map();

function loadProducts(item) {
  if (!productCache.has(item)) {
    const shop = SHOP.items[item];
    const answers = shop.ranges.map((range) => getJson(`${SHOP.base}/collections/${range}/products.json?limit=30`));
    const promise = Promise.all(answers)
      .then((data) => pickProducts(data, shop))
      .catch((error) => {
        productCache.delete(item); // try again next time
        throw error;
      });
    productCache.set(item, promise);
  }
  return productCache.get(item);
}

// In stock only, one per model (not the men's and the women's version side by side),
// taking turns between ranges (e.g. singlets and sports bras)
function pickProducts(answers, { keep, skip }) {
  const lists = answers.map((answer) =>
    (answer && Array.isArray(answer.products) ? answer.products : []).filter((p) =>
      p && typeof p.title === "string" && typeof p.handle === "string" &&
      Array.isArray(p.variants) && p.variants.some((variant) => variant && variant.available) &&
      !SHOP_SKIP.test(p.title) && !SHOP_SKIP.test(p.handle) &&
      (!keep || keep.test(p.title)) && (!skip || !skip.test(p.title))));
  const picked = [];
  const models = new Set();
  const longest = Math.max(0, ...lists.map((list) => list.length));
  for (let i = 0; i < longest && picked.length < SHOP.perPiece; i++) {
    for (const list of lists) {
      const p = list[i];
      if (!p || picked.length >= SHOP.perPiece) continue;
      const name = p.title.replace(/^(mens|womens|men's|women's|unisex)\s+/i, "").trim();
      if (models.has(name.toLowerCase())) continue;
      models.add(name.toLowerCase());
      const prices = p.variants.filter((variant) => variant && variant.available)
        .map((variant) => parseFloat(variant.price)).filter(Number.isFinite);
      const src = p.images && p.images[0] && typeof p.images[0].src === "string" ? p.images[0].src : "";
      picked.push({
        name,
        url: `${SHOP.base}/products/${encodeURIComponent(p.handle)}`,
        price: prices.length ? Math.min(...prices) : null,
        image: src.startsWith("https://") ? `${src}${src.includes("?") ? "&" : "?"}width=300` : null,
      });
    }
  }
  return picked;
}

// F10: up to 3 short tips, in order of priority (see PRD "Tips rules", outfit.js)
function renderTips(outfit, v) {
  const tx = t();
  const keys = Outfit.tips(outfit, v, state.session);
  const list = $("tips-list");
  list.replaceChildren(...keys.map((key) => {
    const li = make("li");
    li.append(icon(Outfit.TIP_ICON[key]), make("span", "", tx.tips[key]));
    return li;
  }));
  $("tips").hidden = keys.length === 0;
}
function renderForecast() {
  const tx = t();
  const d = state.weather.daily;
  const lows = d.temperature_2m_min.map(round);
  const highs = d.temperature_2m_max.map(round);
  const weekLow = Math.min(...lows);
  const weekHigh = Math.max(...highs);
  const span = Math.max(weekHigh - weekLow, 1);
  const dayFormat = new Intl.DateTimeFormat(state.lang, { weekday: "long" });

  const list = $("forecast-days");
  list.replaceChildren();
  d.time.forEach((isoDate, i) => {
    const [y, m, day] = isoDate.split("-").map(Number);
    const label = i === 0 ? tx.today : capitalize(dayFormat.format(new Date(y, m - 1, day)));
    const [description, emoji] = describeWeather(d.weather_code[i], true);

    const row = make("li", "day");
    row.appendChild(make("span", "day-name", label));

    const icon = make("span", "day-emoji", emoji);
    icon.title = description;
    icon.setAttribute("aria-label", description);
    row.appendChild(icon);

    const low = make("span", "day-low", `${lows[i]}°`);
    low.setAttribute("aria-label", `${tx.low} ${lows[i]} °C`);
    row.appendChild(low);

    // Bar showing the day's range within the week's range
    const track = make("span", "day-bar");
    track.setAttribute("aria-hidden", "true");
    const fill = make("span", "day-bar-fill");
    fill.style.left = `${((lows[i] - weekLow) / span) * 100}%`;
    fill.style.width = `${Math.max(((highs[i] - lows[i]) / span) * 100, 4)}%`;
    track.appendChild(fill);
    row.appendChild(track);

    const high = make("span", "day-high", `${highs[i]}°`);
    high.setAttribute("aria-label", `${tx.high} ${highs[i]} °C`);
    row.appendChild(high);

    list.appendChild(row);
  });
  $("forecast").hidden = false;
}

function renderResults() {
  // Welcome card: only when no city is shown and nothing is loading
  const busy = state.message && (state.message.kind === "loading" || state.message.kind === "locating");
  $("welcome").hidden = Boolean(state.weather) || Boolean(busy);

  renderSlot();
  renderHours();
  if (!state.weather) {
    $("weather").hidden = true;
    $("outfit").hidden = true;
    $("fuel").hidden = true;
    $("tips").hidden = true;
    $("forecast").hidden = true;
    return;
  }
  renderWeather();
  renderOutfit();
  renderForecast();
}

function renderAll() {
  renderStaticText();
  renderToggles();
  renderRecent();
  renderMessage();
  renderResults();
}

/* =========================================================
   Recent cities
   ========================================================= */
function addRecent(place) {
  const sameAs = (p) =>
    p.latitude.toFixed(2) === place.latitude.toFixed(2) &&
    p.longitude.toFixed(2) === place.longitude.toFixed(2);
  state.recent = [place, ...state.recent.filter((p) => !sameAs(p))].slice(0, MAX_RECENT);
  save(STORAGE.recent, state.recent);
  renderRecent();
}

/* =========================================================
   Search flow
   ========================================================= */
let latestSearch = 0; // ignore answers from older searches

function setMessage(kind, detail) {
  state.message = kind ? { kind, detail } : null;
  renderMessage();
  renderResults(); // the welcome card depends on the message (hidden while loading)
}

let retryLastSearch = null; // used to reload by itself when internet comes back

// note: a message kept on screen with the results (e.g. why my position was not used)
async function showPlace(placePromise, searchId, note = null) {
  try {
    const place = await placePromise;
    const weather = await getWeather(place);
    if (searchId !== latestSearch) return;

    state.place = place;
    state.weather = weather;
    state.hour = null; // F16: each new search starts at "now"
    state.openItem = null;
    setMessage(note);
    if (!place.isMyLocation) addRecent(place); // my position is never saved
    renderResults();
  } catch (error) {
    if (searchId !== latestSearch) return;
    state.place = null;
    state.weather = null;
    renderResults();
    const kind = error instanceof FriendlyError ? error.kind : "service";
    setMessage(kind, error.detail);
  }
}

function searchByName(rawName) {
  const name = rawName.trim();
  if (!name) {
    latestSearch++;
    state.weather = null;
    renderResults();
    setMessage("empty");
    return;
  }
  const searchId = ++latestSearch;
  retryLastSearch = () => searchByName(name);
  setMessage("loading");
  showPlace(findCity(name), searchId);
}

function searchRecent(place, note = null) {
  $("city-input").value = place.name;
  retryLastSearch = () => searchRecent(place);
  const searchId = ++latestSearch;
  setMessage("loading");
  showPlace(Promise.resolve(place), searchId, note);
}

// F9: weather where I am, using the browser's location permission
const GEO_ERRORS = { 1: "geoDenied", 2: "geoUnavailable", 3: "geoUnavailable" };

// fallback: a place to show instead when my position cannot be used (link from Train2Run), with the reason kept on screen
function searchMyLocation(fallback = null) {
  if (!("geolocation" in navigator)) {
    if (fallback) searchRecent(fallback, "geoUnsupported");
    else setMessage("geoUnsupported");
    return;
  }
  const searchId = ++latestSearch;
  retryLastSearch = () => searchMyLocation(fallback);
  setMessage("locating");

  navigator.geolocation.getCurrentPosition(
    (position) => {
      if (searchId !== latestSearch) return;
      $("city-input").value = "";
      setMessage("loading");
      showPlace(Promise.resolve({
        isMyLocation: true,
        name: "",
        latitude: position.coords.latitude,
        longitude: position.coords.longitude,
      }), searchId);
    },
    (error) => {
      if (searchId !== latestSearch) return;
      const kind = GEO_ERRORS[error.code] || "geoUnavailable";
      // Show my last city instead, if any; otherwise keep the screen and just explain what happened
      if (fallback) searchRecent(fallback, kind);
      else setMessage(kind);
    },
    { timeout: 15000, maximumAge: 5 * 60 * 1000 }
  );
}

/* =========================================================
   Start
   ========================================================= */
function init() {
  $("search-form").addEventListener("submit", (event) => {
    event.preventDefault();
    searchByName($("city-input").value);
  });

  // F7: language switch
  $("lang-group").addEventListener("click", (event) => {
    const button = event.target.closest("[data-lang]");
    if (!button || button.dataset.lang === state.lang) return;
    state.lang = button.dataset.lang;
    save(STORAGE.lang, state.lang);
    renderAll();
  });

  // F8: runner profile switches (outfit updates instantly)
  for (const button of document.querySelectorAll("[data-setting]")) {
    button.addEventListener("click", () => {
      const setting = button.dataset.setting;
      const value = button.dataset.value;
      // "cold" is true/false; "session" is easy / intense / long / race
      state[setting] = setting === "cold" ? value === "true" : value;
      save(STORAGE[setting], state[setting]);
      renderToggles();
      if (state.weather) renderOutfit();
    });
  }

  // F9: use my location (hidden if the browser can't do it)
  $("btn-location").hidden = !("geolocation" in navigator);
  $("btn-location").addEventListener("click", () => searchMyLocation());
  $("welcome-location").addEventListener("click", () => searchMyLocation());

  // F16: choose the hour of my run
  $("hours-list").addEventListener("click", (event) => {
    const button = event.target.closest("[data-hour]");
    if (button) chooseHour(button.dataset.hour);
  });

  // F17: open or close a clothing card's products (one at a time)
  $("outfit-groups").addEventListener("click", (event) => {
    const head = event.target.closest("button[data-item]");
    if (!head) return;
    state.openItem = state.openItem === head.dataset.item ? null : head.dataset.item;
    renderOutfit();
  });

  // F6: recent cities
  $("recent-list").addEventListener("click", (event) => {
    const chip = event.target.closest("[data-index]");
    if (chip) searchRecent(state.recent[Number(chip.dataset.index)]);
  });

  // Internet is back: retry the search that failed because we were offline
  window.addEventListener("online", () => {
    if (state.message && state.message.kind === "offline" && retryLastSearch) retryLastSearch();
  });

  // Re-fit the outfit pill when the window size changes
  window.addEventListener("resize", () => {
    if (state.weather) fitPill();
  });

  // Safety net: any unexpected error shows a friendly message
  // instead of leaving the page stuck
  const showFriendlyFailure = (event) => {
    console.error(event.error || event.reason || event);
    state.message = { kind: "service" };
    try { renderMessage(); } catch { /* nothing more we can do */ }
  };
  window.addEventListener("error", showFriendlyFailure);
  window.addEventListener("unhandledrejection", showFriendlyFailure);

  // Fixed icons written in the page (stats, recent cities)
  for (const node of document.querySelectorAll("[data-icon]")) {
    node.replaceWith(icon(node.dataset.icon, node.className));
  }

  // F14: a Train2Run session in the link (date, time, type, city, language),
  // for this visit only: nothing here changes my saved settings
  const link = readLink();
  if (link) {
    if (link.lang) state.lang = link.lang;
    if (link.session) state.session = link.session;
    if (link.date) state.slot = { date: link.date, time: link.time };
    state.carry = link.carry;
  }

  renderAll();

  if (link && link.city) {
    $("city-input").value = link.city;
    searchByName(link.city);
    return;
  }
  const lastPlace = state.recent[0];
  // "Prepare my outfit" from Train2Run with no city chosen there: my position,
  // asked because I clicked for it (else my last city, with the reason shown)
  if (link && link.here) {
    searchMyLocation(lastPlace || null);
    return;
  }
  // Reopen on the last city searched; the first time, the welcome card
  // suggests "use my location" (the app never asks for it by itself)
  if (lastPlace) searchRecent(lastPlace);
}

init();
