// ============================================================
//  পোস্ট যাচাই (validation) — ব্রাউজার ও টেস্ট দুই জায়গাতেই চলে
//  একই নিয়ম firestore.rules-এও আছে, তাই কেউ ফর্ম এড়িয়ে
//  সরাসরি ডেটাবেসে ভুল/খারাপ ডেটা ঢোকাতে পারবে না।
// ============================================================
(function (global) {
  "use strict";

  var CATEGORIES = ["family", "bachelor", "mess_boys", "mess_girls"];
  var CATEGORY_LABELS = {
    family: "ফ্যামিলি বাসা",
    bachelor: "ব্যাচেলর বাসা",
    mess_boys: "ছেলেদের মেস/হোস্টেল সিট",
    mess_girls: "মেয়েদের মেস/হোস্টেল সিট"
  };
  var STATUSES = ["pending", "approved", "rejected"];
  var FACILITY_KEYS = ["gas", "pani", "wifi", "attachedBath", "food"];
  var FACILITY_LABELS = {
    gas: "গ্যাস",
    pani: "পানি",
    wifi: "Wi-Fi",
    attachedBath: "অ্যাটাচ বাথরুম",
    food: "খাবার আছে"
  };

  var LIMITS = {
    title: 80,
    area: 40,
    address: 160,
    description: 1000,
    contactName: 60,
    photoChars: 180000, // ছবির data URL-এর সর্বোচ্চ দৈর্ঘ্য
    rentMax: 1000000,
    foodCostMax: 100000,
    roomsMax: 50
  };

  var PHONE_RE = /^01[3-9][0-9]{8}$/;

  function isMess(category) {
    return category === "mess_boys" || category === "mess_girls";
  }

  function cleanPhone(raw) {
    if (typeof raw !== "string") return "";
    var p = raw.replace(/[\s-]/g, "");
    if (p.indexOf("+880") === 0) p = "0" + p.slice(4);
    else if (p.indexOf("880") === 0 && p.length === 13) p = "0" + p.slice(3);
    return p;
  }

  // ইনপুট যাচাই করে { ok, errors:[...], value:{...} } ফেরত দেয়।
  // opts.admin = true হলে status/featured/hidden-ও নেওয়া হয়।
  function validateListing(input, opts) {
    opts = opts || {};
    var errors = [];
    var v = {};

    function str(field, label, max, required) {
      var raw = input[field];
      var s = typeof raw === "string" ? raw.trim() : "";
      if (required && !s) errors.push(label + " দিতে হবে।");
      if (s.length > max) errors.push(label + " অনেক বড় (সর্বোচ্চ " + max + " অক্ষর)।");
      v[field] = s;
    }
    function num(field, label, max, required) {
      var raw = input[field];
      var n = raw === "" || raw === null || raw === undefined ? NaN : Number(raw);
      if (isNaN(n)) {
        if (required) errors.push(label + " দিতে হবে।");
        v[field] = 0;
        return;
      }
      if (!Number.isInteger(n) || n < 0 || n > max) {
        errors.push(label + " ঠিকমতো দিন (০ থেকে " + max + "-এর মধ্যে পূর্ণ সংখ্যা)।");
      }
      v[field] = n;
    }

    str("title", "শিরোনাম", LIMITS.title, true);
    if (CATEGORIES.indexOf(input.category) === -1) {
      errors.push("ধরন বেছে নিন।");
      v.category = "family";
    } else {
      v.category = input.category;
    }
    str("area", "এলাকা", LIMITS.area, true);
    str("address", "ঠিকানা", LIMITS.address, false);
    num("rent", "ভাড়া", LIMITS.rentMax, true);
    if (v.rent === 0 && !errors.length) errors.push("ভাড়া ০ হতে পারে না।");
    num("rooms", isMess(v.category) ? "সিট সংখ্যা" : "রুম সংখ্যা", LIMITS.roomsMax, true);
    if (v.rooms === 0 && !errors.length) errors.push("রুম/সিট সংখ্যা কমপক্ষে ১ হতে হবে।");
    num("foodCost", "খাবারের খরচ", LIMITS.foodCostMax, false);
    if (!isMess(v.category)) v.foodCost = 0;
    str("description", "বিবরণ", LIMITS.description, false);
    str("contactName", "যোগাযোগের নাম", LIMITS.contactName, true);

    var phone = cleanPhone(input.phone);
    if (!PHONE_RE.test(phone)) {
      errors.push("সঠিক মোবাইল নম্বর দিন (যেমন 01712345678)।");
    }
    v.phone = phone;

    var fac = {};
    var inFac = input.facilities || {};
    FACILITY_KEYS.forEach(function (k) { fac[k] = inFac[k] === true; });
    if (!isMess(v.category)) fac.food = false;
    v.facilities = fac;

    var photo = typeof input.photo === "string" ? input.photo : "";
    if (photo) {
      if (photo.indexOf("data:image/jpeg;base64,") !== 0) {
        errors.push("ছবি ঠিকমতো আসেনি, আবার চেষ্টা করুন।");
      } else if (photo.length > LIMITS.photoChars) {
        errors.push("ছবি অনেক বড়, ছোট ছবি দিন।");
      }
    }
    v.photo = photo;

    if (opts.admin) {
      v.status = STATUSES.indexOf(input.status) !== -1 ? input.status : "pending";
      v.featured = input.featured === true;
      v.hidden = input.hidden === true;
    } else {
      // সাধারণ মানুষের পোস্ট সবসময় pending, কখনো featured/hidden নয়
      v.status = "pending";
      v.featured = false;
      v.hidden = false;
    }

    return { ok: errors.length === 0, errors: errors, value: v };
  }

  function validateSettings(input) {
    var errors = [];
    var v = {};
    v.appName = typeof input.appName === "string" ? input.appName.trim() : "";
    if (!v.appName || v.appName.length > 60) errors.push("অ্যাপের নাম দিন (সর্বোচ্চ ৬০ অক্ষর)।");
    v.contactPhone = cleanPhone(input.contactPhone || "");
    if (v.contactPhone && !PHONE_RE.test(v.contactPhone)) {
      errors.push("যোগাযোগের নম্বর ঠিকমতো দিন।");
    }
    v.notice = typeof input.notice === "string" ? input.notice.trim() : "";
    if (v.notice.length > 300) errors.push("নোটিশ অনেক বড় (সর্বোচ্চ ৩০০ অক্ষর)।");
    var areas = Array.isArray(input.areas) ? input.areas : [];
    areas = areas.map(function (a) { return String(a).trim(); })
                 .filter(function (a) { return a.length > 0; })
                 .slice(0, 30);
    if (areas.some(function (a) { return a.length > 40; })) {
      errors.push("এলাকার নাম সর্বোচ্চ ৪০ অক্ষর হতে পারে।");
    }
    v.areas = areas;
    return { ok: errors.length === 0, errors: errors, value: v };
  }

  var api = {
    CATEGORIES: CATEGORIES,
    CATEGORY_LABELS: CATEGORY_LABELS,
    STATUSES: STATUSES,
    FACILITY_KEYS: FACILITY_KEYS,
    FACILITY_LABELS: FACILITY_LABELS,
    LIMITS: LIMITS,
    PHONE_RE: PHONE_RE,
    isMess: isMess,
    cleanPhone: cleanPhone,
    validateListing: validateListing,
    validateSettings: validateSettings
  };

  if (typeof module !== "undefined" && module.exports) module.exports = api;
  global.NBMValidate = api;
})(typeof window !== "undefined" ? window : globalThis);
