/* =========================================================
   outfit.js — Dress2Run outfit rules, shared with Train2Run.
   Dress2Run is the reference: change a rule here first, then
   copy this file, unchanged, to Train2Run (js/outfit.js).
   See the Dress2Run PRD, "Outfit rules" and "Tips rules".
   Plain script (no modules), so it works by double-click too.
   ========================================================= */
var Outfit = (function () {
  "use strict";

  /* ---------- Texts for clothing, tips and weather (FR / EN) ---------- */
  var TEXT = {
    fr: {
      groups: { head: "Tête", top: "Haut", hands: "Mains", bottom: "Bas", feet: "Pieds" },
      sections: { top: "Haut", bottom: "Bas", extras: "Accessoires" },
      items: {
        beanie: "Bonnet",
        neckWarmer: "Tour de cou",
        longSleeve: "T-shirt manches longues",
        extraLayers: "Couches supplémentaires",
        windbreaker: "Coupe-vent",
        gloves: "Gants",
        tights: "Collant",
        warmSocks: "Chaussettes chaudes",
        lightSocks: "Chaussettes légères",
        shortSleeve: "T-shirt manches courtes",
        shorts: "Short",
        headband: "Bandeau ou casquette",
        tankTop: "Débardeur ou brassière",
        armSleeves: "Manchons",
      },
      tips: {
        raceDrink: "Hydrate-toi bien la veille et le matin, puis aux ravitaillements",
        raceFood: "Repas léger et habituel 2 à 3 h avant le départ ; rien de nouveau le jour J",
        raceLayer: "Garde un vieux haut au départ, à jeter quand tu pars",
        longFood: "Prévois de quoi manger si tu cours plus d'1 h 30",
        longDrink: "Emporte de l'eau ou repère un point d'eau",
        heatDrink: "Bois avant de partir et emporte de l'eau",
        rain: "Une casquette garde la pluie hors de tes yeux",
        wind: "Vent fort : prends un coupe-vent, même s'il fait doux",
      },
      weather: {
        clear: "Ciel dégagé",
        mainlyClear: "Plutôt dégagé",
        partlyCloudy: "Partiellement nuageux",
        overcast: "Couvert",
        fog: "Brouillard",
        rimeFog: "Brouillard givrant",
        drizzleLight: "Bruine légère",
        drizzle: "Bruine",
        drizzleDense: "Bruine dense",
        freezingDrizzle: "Bruine verglaçante",
        rainLight: "Pluie faible",
        rain: "Pluie",
        rainHeavy: "Forte pluie",
        freezingRain: "Pluie verglaçante",
        snowLight: "Neige faible",
        snow: "Neige",
        snowHeavy: "Forte neige",
        snowGrains: "Grains de neige",
        showers: "Averses",
        showersHeavy: "Fortes averses",
        snowShowers: "Averses de neige",
        snowShowersHeavy: "Fortes averses de neige",
        thunder: "Orage",
        thunderHail: "Orage avec grêle",
        unknown: "Temps variable",
      },
    },
    en: {
      groups: { head: "Head", top: "Top", hands: "Hands", bottom: "Bottom", feet: "Feet" },
      sections: { top: "Top", bottom: "Bottom", extras: "Accessories" },
      items: {
        beanie: "Beanie",
        neckWarmer: "Neck warmer",
        longSleeve: "Long-sleeve T-shirt",
        extraLayers: "Extra layers",
        windbreaker: "Windbreaker",
        gloves: "Gloves",
        tights: "Tights",
        warmSocks: "Warm socks",
        lightSocks: "Light socks",
        shortSleeve: "Short-sleeve T-shirt",
        shorts: "Shorts",
        headband: "Headband or cap",
        tankTop: "Tank top or sports bra",
        armSleeves: "Arm sleeves",
      },
      tips: {
        raceDrink: "Drink well the day before and that morning, then at the aid stations",
        raceFood: "Light, familiar meal 2–3 h before the start; nothing new on race day",
        raceLayer: "Keep an old top at the start and drop it when you set off",
        longFood: "Take something to eat if you run more than 1 h 30",
        longDrink: "Carry water or plan a water stop",
        heatDrink: "Drink before you go and carry water",
        rain: "A cap keeps the rain out of your eyes",
        wind: "Strong wind: take a windbreaker even if it's mild",
      },
      weather: {
        clear: "Clear sky",
        mainlyClear: "Mainly clear",
        partlyCloudy: "Partly cloudy",
        overcast: "Overcast",
        fog: "Fog",
        rimeFog: "Freezing fog",
        drizzleLight: "Light drizzle",
        drizzle: "Drizzle",
        drizzleDense: "Heavy drizzle",
        freezingDrizzle: "Freezing drizzle",
        rainLight: "Light rain",
        rain: "Rain",
        rainHeavy: "Heavy rain",
        freezingRain: "Freezing rain",
        snowLight: "Light snow",
        snow: "Snow",
        snowHeavy: "Heavy snow",
        snowGrains: "Snow grains",
        showers: "Showers",
        showersHeavy: "Heavy showers",
        snowShowers: "Snow showers",
        snowShowersHeavy: "Heavy snow showers",
        thunder: "Thunderstorm",
        thunderHail: "Thunderstorm with hail",
        unknown: "Changeable weather",
      },
    },
  };

  /* ---------- Outfit rules ----------
     Bands use the "feels like" temperature, adjusted by the runner
     profile, rounded to the nearest whole degree. Each band's max is
     inclusive: ≤ -1, 0 to 4, 5 to 10, 11 to 17, 18 and above. */
  var BANDS = [
    {
      max: -1,
      items: {
        head: ["beanie", "neckWarmer"],
        top: ["longSleeve", "extraLayers", "windbreaker"],
        hands: ["gloves"],
        bottom: ["tights"],
        feet: ["warmSocks"],
      },
    },
    { max: 4, items: { top: ["longSleeve", "windbreaker"], bottom: ["tights"], feet: ["warmSocks"] } },
    { max: 10, items: { top: ["longSleeve"], bottom: ["tights"], feet: ["lightSocks"] } },
    { max: 17, items: { top: ["shortSleeve"], bottom: ["shorts"], feet: ["lightSocks"] } },
    { max: Infinity, items: { head: ["headband"], top: ["tankTop"], bottom: ["shorts"], feet: ["lightSocks"] } },
  ];

  var GROUP_ORDER = ["head", "top", "hands", "bottom", "feet"];

  // How both apps show an outfit: three sections. Socks go with the bottom;
  // head, hands and arm sleeves are accessories. An empty section is hidden.
  var SECTION_ORDER = ["top", "bottom", "extras"];

  // Runner profile adjustments (°C), added together
  var COLD_OFFSET = -3;
  var SESSION_OFFSET = { easy: 0, intense: 4, long: 2, race: 7 };
  var SESSIONS = Object.keys(SESSION_OFFSET);

  // Arm sleeves: added when the FEELS-LIKE temperature (as shown, before the
  // runner-profile adjustment) is below this and the top is short
  var ARM_SLEEVES_BELOW = 8;

  var MAX_TIPS = 3;

  // Train2Run session types → Dress2Run session types (SPR = easy run + strides, RACE = race day)
  var FROM_TRAIN = { E: "easy", SPR: "easy", L: "long", T: "intense", X: "intense", RP: "intense", race: "race", RACE: "race" };
  // …and back, for the link to Fuel2Run
  var TO_TYPE = { easy: "E", long: "L", intense: "T", race: "race" };

  // The hourly forecast covers today and the next 6 days
  var FORECAST_DAYS = 7;
  var HOURLY = "temperature_2m,apparent_temperature,relative_humidity_2m,precipitation_probability,wind_speed_10m,weather_code,is_day";

  /* ---------- Line icons (24×24, drawn with the text colour) ---------- */
  var ICONS = {
    drop: '<path d="M12 3s6 6.5 6 11a6 6 0 0 1-12 0c0-4.5 6-11 6-11z"/>',
    wind: '<path d="M3 8h10a3 3 0 1 0-3-3M3 12h15a3 3 0 1 1-3 3M3 16h7"/>',
    umbrella: '<path d="M3 12a9 9 0 0 1 18 0z"/><path d="M12 12v6.5a2 2 0 0 0 4 0"/>',
    meal: '<path d="M6 3v7a2 2 0 0 0 4 0V3M8 10v11M17 21V3c-2 1.5-3 4-3 7v3h3"/>',
    snack: '<path d="M12 7.5C10 6 5 6 5 11.5c0 4 3 9 5 9 1 0 1.3-.5 2-.5s1 .5 2 .5c2 0 5-5 5-9 0-5.5-5-5.5-7-4z"/><path d="M12 7.5c0-2 1-3.5 3-4.5"/>',
    beanie: '<path d="M5 16a7 7 0 0 1 14 0"/><rect x="4" y="16" width="16" height="4" rx="1"/><circle cx="12" cy="6.5" r="1.5"/>',
    neckWarmer: '<ellipse cx="12" cy="6" rx="6" ry="2"/><path d="M6 6v11c0 1.1 2.7 2 6 2s6-.9 6-2V6"/><path d="M6 11.5c0 1.1 2.7 2 6 2s6-.9 6-2"/>',
    longSleeve: '<path d="M9 3 4.5 5 2 18h3l2-8v11h10V10l2 8h3L19.5 5 15 3a3 3 0 0 1-6 0z"/>',
    shortSleeve: '<path d="M9 3 3 6l2 4.5 2-1V21h10V9.5l2 1L21 6l-6-3a3 3 0 0 1-6 0z"/>',
    tankTop: '<path d="M8 3v1.5a4 4 0 0 0 8 0V3h2v4c0 2 2 3 2 6v8H4v-8c0-3 2-4 2-6V3z"/>',
    extraLayers: '<path d="M12 3 3 8l9 5 9-5z"/><path d="m3 12.5 9 5 9-5M3 17l9 5 9-5"/>',
    windbreaker: '<path d="M9 3 4.5 5 2 18h3l2-7v10h10V11l2 7h3L19.5 5 15 3l-3 3z"/><path d="M12 6v15"/>',
    gloves: '<path d="M8 21v-4l-2.2-5.3a1.6 1.6 0 0 1 2.8-1.4L10 12V6a3 3 0 0 1 6 0v8c0 1.5-.4 2.5-1 3v4z"/><path d="M8 17h7"/>',
    tights: '<path d="M6 3h12l-1 18h-4l-1-11-1 11H7z"/><path d="M6.2 6h11.6"/>',
    shorts: '<path d="M5 4h14l1 12h-6.5L12 10l-1.5 6H4z"/><path d="M5 7h14"/>',
    socks: '<path d="M9 3h6v9l3.6 3.6a2.6 2.6 0 0 1-3.7 3.7L9 13.5z"/><path d="M9 6.5h6"/>',
    cap: '<path d="M3 15a8 8 0 0 1 16 0z"/><path d="M19 15h3M11 7V6"/>',
    armSleeves: '<path d="M7 3h6l2.5 18h-6z"/><path d="M7.5 7h6M9 17h6"/>',
  };

  // One icon in front of each piece of clothing (same in both languages)
  var ITEM_ICON = {
    beanie: "beanie", neckWarmer: "neckWarmer", longSleeve: "longSleeve", extraLayers: "extraLayers",
    windbreaker: "windbreaker", gloves: "gloves", tights: "tights", warmSocks: "socks", lightSocks: "socks",
    shortSleeve: "shortSleeve", shorts: "shorts", headband: "cap", tankTop: "tankTop", armSleeves: "armSleeves",
  };

  var TIP_ICON = {
    raceDrink: "drop", raceFood: "meal", raceLayer: "longSleeve", longFood: "snack",
    longDrink: "drop", heatDrink: "drop", rain: "umbrella", wind: "wind",
  };

  /* ---------- Weather codes (WMO) → text key + emoji ---------- */
  var WEATHER_CODES = {
    0: ["clear", "☀️"], 1: ["mainlyClear", "🌤️"], 2: ["partlyCloudy", "⛅"], 3: ["overcast", "☁️"],
    45: ["fog", "🌫️"], 48: ["rimeFog", "🌫️"],
    51: ["drizzleLight", "🌦️"], 53: ["drizzle", "🌦️"], 55: ["drizzleDense", "🌦️"],
    56: ["freezingDrizzle", "🧊"], 57: ["freezingDrizzle", "🧊"],
    61: ["rainLight", "🌧️"], 63: ["rain", "🌧️"], 65: ["rainHeavy", "🌧️"],
    66: ["freezingRain", "🧊"], 67: ["freezingRain", "🧊"],
    71: ["snowLight", "🌨️"], 73: ["snow", "❄️"], 75: ["snowHeavy", "❄️"], 77: ["snowGrains", "🌨️"],
    80: ["showers", "🌦️"], 81: ["showers", "🌧️"], 82: ["showersHeavy", "⛈️"],
    85: ["snowShowers", "🌨️"], 86: ["snowShowersHeavy", "🌨️"],
    95: ["thunder", "⛈️"], 96: ["thunderHail", "⛈️"], 99: ["thunderHail", "⛈️"],
  };

  /* ---------- Rules ---------- */
  function round(n) { return Math.round(n) + 0; } // "+ 0" avoids "-0"

  function offset(cold, session) {
    return (cold ? COLD_OFFSET : 0) + (SESSION_OFFSET[session] || 0);
  }

  function bandIndex(adjusted) {
    var rounded = Math.round(adjusted);
    for (var i = 0; i < BANDS.length; i++) if (rounded <= BANDS[i].max) return i;
    return BANDS.length - 1;
  }

  /* Rain: drizzle, rain, freezing rain, showers or thunderstorm, or a chance of rain from RAIN_FROM %. */
  var RAIN_FROM = 50;
  var RAIN_WINDBREAKER_MAX = 20; // feels-like °C: above it, no windbreaker for the rain
  var RACE_RAIN_WINDBREAKER_MAX = 3; // same, on race day
  var RAIN_CODES = [51, 53, 55, 56, 57, 61, 63, 65, 66, 67, 80, 81, 82, 95, 96, 99];

  /** True when it rains or rain is likely. w = { code, rain } (both optional). */
  function isRainy(w) {
    if (!w) return false;
    if (RAIN_CODES.indexOf(w.code) >= 0) return true;
    return typeof w.rain === "number" && w.rain >= RAIN_FROM;
  }

  /** The outfit for a feels-like temperature and a runner profile.
   *  w (optional) = { code, rain }: when it rains and it feels like 20 °C or less (3 °C or less on race day), a windbreaker is added.
   *  Returns { feels (rounded), adjusted, band, rainy, groups: { head: [...], ... } }. */
  function build(apparent, cold, session, w) {
    var feels = round(apparent);
    var adjusted = feels + offset(cold, session);
    var band = BANDS[bandIndex(adjusted)];
    var groups = {};
    GROUP_ORDER.forEach(function (key) { groups[key] = (band.items[key] || []).slice(); });
    var rainy = isRainy(w);
    var rainMax = session === "race" ? RACE_RAIN_WINDBREAKER_MAX : RAIN_WINDBREAKER_MAX;
    if (rainy && feels <= rainMax && groups.top.indexOf("windbreaker") < 0) groups.top.push("windbreaker");
    var shortTop = groups.top.indexOf("shortSleeve") >= 0 || groups.top.indexOf("tankTop") >= 0;
    if (shortTop && feels < ARM_SLEEVES_BELOW) groups.top.push("armSleeves");
    return { feels: feels, adjusted: adjusted, band: BANDS.indexOf(band), rainy: rainy, groups: groups };
  }

  /** The outfit's pieces in three sections: { top, bottom, extras }.
   *  Display only: the rules (build) don't change. */
  function sections(groups) {
    function isSleeves(item) { return item === "armSleeves"; }
    function notSleeves(item) { return item !== "armSleeves"; }
    return {
      top: groups.top.filter(notSleeves),
      bottom: groups.bottom.concat(groups.feet),
      extras: groups.head.concat(groups.hands, groups.top.filter(isSleeves)),
    };
  }

  /** Up to 3 tips, in order of priority. w = { apparent, rain, wind }. */
  function tips(groups, w, session) {
    var feels = round(w.apparent); // real feels-like, not adjusted
    var keys = [];
    if (session === "race") keys.push("raceDrink", "raceFood");
    if (session === "race" && feels < 10) keys.push("raceLayer");
    if (session === "long") keys.push("longFood");
    if (session === "long" && feels >= 15) keys.push("longDrink");
    if (session !== "race" && session !== "long" && feels >= 20) keys.push("heatDrink");
    if (isRainy(w)) keys.push("rain");
    if (w.wind >= 30 && groups.top.indexOf("windbreaker") < 0) keys.push("wind");
    return keys.slice(0, MAX_TIPS);
  }

  function describe(code, isDay, lang) {
    var entry = WEATHER_CODES[code] || ["unknown", "🌡️"];
    var text = TEXT[lang === "en" ? "en" : "fr"].weather[entry[0]];
    if (!isDay && (code === 0 || code === 1)) return [text, "🌙"]; // clear night: a moon
    return [text, entry[1]];
  }

  /* ---------- Forecast for a slot (date "YYYY-MM-DD", time "HH:MM") ---------- */
  function hourKey(date, time) {
    var p = String(time || "").split(":");
    var h = parseInt(p[0], 10), m = parseInt(p[1], 10) || 0;
    if (!(h >= 0 && h <= 23)) return null;
    if (m >= 30 && h < 23) h++;
    return date + "T" + (h < 10 ? "0" : "") + h + ":00";
  }

  /** The weather at a slot from an Open-Meteo answer with HOURLY, or null if not covered. */
  function atSlot(data, date, time) {
    var h = data && data.hourly;
    var key = hourKey(date, time);
    if (!h || !Array.isArray(h.time) || !key) return null;
    var i = h.time.indexOf(key);
    if (i < 0 || typeof h.apparent_temperature[i] !== "number" || typeof h.temperature_2m[i] !== "number") return null;
    return {
      temperature: h.temperature_2m[i],
      apparent: h.apparent_temperature[i],
      humidity: h.relative_humidity_2m ? h.relative_humidity_2m[i] : null,
      rain: h.precipitation_probability ? h.precipitation_probability[i] : null,
      wind: h.wind_speed_10m ? h.wind_speed_10m[i] : 0,
      code: h.weather_code ? h.weather_code[i] : null,
      isDay: h.is_day ? h.is_day[i] === 1 : true,
    };
  }

  /** First day ("YYYY-MM-DD") whose 7-day forecast covers this date. */
  function availableFrom(date) {
    var p = date.split("-").map(Number);
    var d = new Date(p[0], p[1] - 1, p[2] - (FORECAST_DAYS - 1));
    var mm = d.getMonth() + 1, dd = d.getDate();
    return d.getFullYear() + "-" + (mm < 10 ? "0" : "") + mm + "-" + (dd < 10 ? "0" : "") + dd;
  }

  return {
    TEXT: TEXT, BANDS: BANDS, GROUP_ORDER: GROUP_ORDER, SECTION_ORDER: SECTION_ORDER, COLD_OFFSET: COLD_OFFSET,
    SESSION_OFFSET: SESSION_OFFSET, SESSIONS: SESSIONS, ARM_SLEEVES_BELOW: ARM_SLEEVES_BELOW,
    MAX_TIPS: MAX_TIPS, FROM_TRAIN: FROM_TRAIN, TO_TYPE: TO_TYPE, FORECAST_DAYS: FORECAST_DAYS,
    HOURLY: HOURLY, ICONS: ICONS, ITEM_ICON: ITEM_ICON, TIP_ICON: TIP_ICON, WEATHER_CODES: WEATHER_CODES,
    RAIN_FROM: RAIN_FROM, RAIN_WINDBREAKER_MAX: RAIN_WINDBREAKER_MAX, RACE_RAIN_WINDBREAKER_MAX: RACE_RAIN_WINDBREAKER_MAX, RAIN_CODES: RAIN_CODES, isRainy: isRainy,
    round: round, offset: offset, bandIndex: bandIndex, build: build, sections: sections, tips: tips, describe: describe,
    hourKey: hourKey, atSlot: atSlot, availableFrom: availableFrom,
  };
})();

if (typeof module !== "undefined" && module.exports) module.exports = Outfit;
