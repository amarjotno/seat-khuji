// ============================================================
//  নওগাঁ বাসা ও মেস — মূল লজিক (ডেমো মোড + Firebase মোড)
//  firebase-config.js-এ আসল config বসালে Firebase চালু হবে,
//  না বসালে ডেমো মোড: ডেটা শুধু এই ব্রাউজারের localStorage-এ।
// ============================================================
(function () {
  "use strict";
  var V = window.NBMValidate;

  var cfg = window.FIREBASE_CONFIG || {};
  var isDemo = !cfg.apiKey || cfg.apiKey.indexOf("PASTE") === 0;

  var DEFAULT_SETTINGS = {
    appName: "Seat Khuji",
    contactPhone: "",
    notice: "",
    areas: ["সদর", "কলেজ পাড়া", "বালুডাঙ্গা", "পার-নওগাঁ", "চকদেব", "আরজি নওগাঁ", "হাঁপানিয়া", "কীর্তিপুর"]
  };

  // ---------- ছোট সাহায্যকারী ----------
  function esc(s) {
    return String(s == null ? "" : s)
      .replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;").replace(/'/g, "&#39;");
  }
  var BN_DIGITS = ["০", "১", "২", "৩", "৪", "৫", "৬", "৭", "৮", "৯"];
  function bnNum(n) {
    return String(n).replace(/[0-9]/g, function (d) { return BN_DIGITS[+d]; });
  }
  function bnMoney(n) {
    // ১২,৫০০ এর মতো কমাসহ বাংলা সংখ্যা
    var s = Number(n || 0).toLocaleString("en-IN");
    return bnNum(s);
  }
  function safePhoto(photo) {
    if (typeof photo !== "string") return "";
    if (photo.indexOf("data:image/jpeg;base64,") === 0) return photo;
    if (photo.indexOf("data:image/svg+xml") === 0 && isDemo) return photo; // শুধু ডেমো নমুনা ছবি
    return "";
  }
  function uid() {
    return "id" + Date.now().toString(36) + Math.random().toString(36).slice(2, 9);
  }

  // ছবি ছোট করে JPEG data URL বানানো (সর্বোচ্চ ৮০০px, মান কমিয়ে সাইজ ঠিক রাখা)
  function compressPhoto(file) {
    return new Promise(function (resolve, reject) {
      if (!file || !/^image\//.test(file.type)) return reject(new Error("ছবির ফাইল দিন।"));
      if (file.size > 15 * 1024 * 1024) return reject(new Error("ছবি অনেক বড় (সর্বোচ্চ ১৫ MB)।"));
      var url = URL.createObjectURL(file);
      var img = new Image();
      img.onload = function () {
        URL.revokeObjectURL(url);
        var maxSide = 800;
        var scale = Math.min(1, maxSide / Math.max(img.width, img.height));
        var canvas = document.createElement("canvas");
        canvas.width = Math.max(1, Math.round(img.width * scale));
        canvas.height = Math.max(1, Math.round(img.height * scale));
        var ctx = canvas.getContext("2d");
        ctx.fillStyle = "#ffffff";
        ctx.fillRect(0, 0, canvas.width, canvas.height);
        ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
        var quality = 0.72;
        var out = canvas.toDataURL("image/jpeg", quality);
        while (out.length > V.LIMITS.photoChars - 5000 && quality > 0.3) {
          quality -= 0.12;
          out = canvas.toDataURL("image/jpeg", quality);
        }
        if (out.length > V.LIMITS.photoChars) return reject(new Error("ছবি ছোট করা যাচ্ছে না, অন্য ছবি দিন।"));
        resolve(out);
      };
      img.onerror = function () { URL.revokeObjectURL(url); reject(new Error("ছবি পড়া যাচ্ছে না।")); };
      img.src = url;
    });
  }

  // ============================================================
  //  ডেমো স্টোর (localStorage)
  // ============================================================
  var LS_LISTINGS = "nbm_demo_listings_v1";
  var LS_SETTINGS = "nbm_demo_settings_v1";
  var LS_ADMIN = "nbm_demo_admin_v1";
  var DEMO_EMAIL = "demo@demo.com";
  var DEMO_PASSWORD = "demo1234";

  function samplePhoto(text, c1, c2) {
    var svg = "<svg xmlns='http://www.w3.org/2000/svg' width='800' height='450'>" +
      "<defs><linearGradient id='g' x1='0' y1='0' x2='1' y2='1'>" +
      "<stop offset='0' stop-color='" + c1 + "'/><stop offset='1' stop-color='" + c2 + "'/>" +
      "</linearGradient></defs><rect width='800' height='450' fill='url(#g)'/>" +
      "<text x='400' y='215' font-size='54' font-family='sans-serif' font-weight='bold' fill='#ffffff' text-anchor='middle'>" + text + "</text>" +
      "<text x='400' y='275' font-size='34' font-family='sans-serif' fill='#ffffff' text-anchor='middle'>নমুনা ছবি</text></svg>";
    return "data:image/svg+xml;charset=utf-8," + encodeURIComponent(svg);
  }

  function seedDemo() {
    if (localStorage.getItem(LS_LISTINGS)) return;
    var now = Date.now();
    var base = { featured: false, hidden: false, foodCost: 0, address: "", description: "", photo: "" };
    function L(o) { var r = Object.assign({}, base, o); r.createdAt = now - (o._age || 0); r.updatedAt = r.createdAt; delete r._age; return r; }
    var samples = [
      L({ id: uid(), _age: 1000 * 60 * 60 * 5, status: "approved", featured: true,
        title: "নমুনা: ৩ রুমের ফ্যামিলি বাসা", category: "family", area: "সদর",
        address: "নমুনা ঠিকানা, সদর", rent: 12000, rooms: 3,
        facilities: { gas: true, pani: true, wifi: true, attachedBath: true, food: false },
        description: "এটা নমুনা পোস্ট। আসল পোস্ট এলে এমন দেখাবে।",
        contactName: "নমুনা মালিক", phone: "01700000001", photo: samplePhoto("ফ্যামিলি বাসা", "#0e7490", "#0b7a55") }),
      L({ id: uid(), _age: 1000 * 60 * 60 * 26, status: "approved",
        title: "নমুনা: ব্যাচেলর ২ রুম বাসা", category: "bachelor", area: "কলেজ পাড়া",
        address: "নমুনা ঠিকানা", rent: 6000, rooms: 2,
        facilities: { gas: false, pani: true, wifi: true, attachedBath: false, food: false },
        description: "চাকরিজীবী ব্যাচেলরদের জন্য নমুনা পোস্ট।",
        contactName: "নমুনা মালিক", phone: "01700000002", photo: samplePhoto("ব্যাচেলর বাসা", "#7c3aed", "#2563eb") }),
      L({ id: uid(), _age: 1000 * 60 * 60 * 50, status: "approved", featured: true,
        title: "নমুনা: ছেলেদের মেসে ২ সিট খালি", category: "mess_boys", area: "কলেজ পাড়া",
        address: "নমুনা ঠিকানা", rent: 1800, rooms: 2, foodCost: 3000,
        facilities: { gas: true, pani: true, wifi: true, attachedBath: false, food: true },
        description: "খাবারসহ মেস। এটা নমুনা পোস্ট।",
        contactName: "নমুনা ম্যানেজার", phone: "01700000003", photo: samplePhoto("ছেলেদের মেস", "#2563eb", "#0e7490") }),
      L({ id: uid(), _age: 1000 * 60 * 60 * 80, status: "approved",
        title: "নমুনা: মেয়েদের হোস্টেলে সিট", category: "mess_girls", area: "বালুডাঙ্গা",
        address: "গোপন ঠিকানা — সবার সামনে দেখানো হবে না", rent: 2200, rooms: 1, foodCost: 3200,
        facilities: { gas: true, pani: true, wifi: true, attachedBath: true, food: true },
        description: "মেয়েদের হোস্টেলের নমুনা পোস্ট। ঠিকানা লুকানো থাকে, শুধু এলাকা দেখায়।",
        contactName: "নমুনা ম্যানেজার", phone: "01700000004", photo: samplePhoto("মেয়েদের হোস্টেল", "#db2777", "#f97316") }),
      L({ id: uid(), _age: 1000 * 60 * 30, status: "pending",
        title: "নমুনা: অনুমোদনের অপেক্ষায় থাকা পোস্ট", category: "family", area: "পার-নওগাঁ",
        address: "নমুনা ঠিকানা", rent: 9000, rooms: 2,
        facilities: { gas: true, pani: true, wifi: false, attachedBath: true, food: false },
        description: "অ্যাডমিন অনুমোদন না দিলে এই পোস্ট সবার সামনে আসবে না। অ্যাডমিন প্যানেলে গিয়ে দেখুন।",
        contactName: "নমুনা মালিক", phone: "01700000005", photo: "" })
    ];
    localStorage.setItem(LS_LISTINGS, JSON.stringify(samples));
    if (!localStorage.getItem(LS_SETTINGS)) {
      localStorage.setItem(LS_SETTINGS, JSON.stringify(Object.assign({}, DEFAULT_SETTINGS, {
        notice: "ডেমো মোড চলছে — এগুলো নমুনা পোস্ট।"
      })));
    }
  }

  function demoRead() {
    seedDemo();
    try { return JSON.parse(localStorage.getItem(LS_LISTINGS)) || []; }
    catch (e) { return []; }
  }
  function demoWrite(list) { localStorage.setItem(LS_LISTINGS, JSON.stringify(list)); }

  var DemoStore = {
    getSettings: function () {
      seedDemo();
      try {
        return Promise.resolve(Object.assign({}, DEFAULT_SETTINGS,
          JSON.parse(localStorage.getItem(LS_SETTINGS)) || {}));
      } catch (e) { return Promise.resolve(Object.assign({}, DEFAULT_SETTINGS)); }
    },
    saveSettings: function (s) {
      localStorage.setItem(LS_SETTINGS, JSON.stringify(s));
      return Promise.resolve();
    },
    listApproved: function () {
      return Promise.resolve(demoRead().filter(function (l) {
        return l.status === "approved" && !l.hidden;
      }));
    },
    listAll: function () { return Promise.resolve(demoRead()); },
    submit: function (value) {
      var list = demoRead();
      var item = Object.assign({}, value, { id: uid(), createdAt: Date.now(), updatedAt: Date.now() });
      list.push(item); demoWrite(list);
      return Promise.resolve(item.id);
    },
    save: function (id, value) {
      var list = demoRead();
      if (id) {
        var i = list.findIndex(function (l) { return l.id === id; });
        if (i === -1) return Promise.reject(new Error("পোস্ট পাওয়া যাচ্ছে না।"));
        list[i] = Object.assign({}, list[i], value, { updatedAt: Date.now() });
      } else {
        id = uid();
        list.push(Object.assign({}, value, { id: id, createdAt: Date.now(), updatedAt: Date.now() }));
      }
      demoWrite(list);
      return Promise.resolve(id);
    },
    remove: function (id) {
      demoWrite(demoRead().filter(function (l) { return l.id !== id; }));
      return Promise.resolve();
    },
    clearDemo: function () {
      localStorage.removeItem(LS_LISTINGS);
      localStorage.removeItem(LS_SETTINGS);
      seedDemo();
      return Promise.resolve();
    },
    // ডেমো লগইন
    onAuth: function (cb) {
      cb(sessionStorage.getItem(LS_ADMIN) === "1" ? { email: DEMO_EMAIL, demo: true } : null);
    },
    login: function (email, password) {
      if (email.trim().toLowerCase() === DEMO_EMAIL && password === DEMO_PASSWORD) {
        sessionStorage.setItem(LS_ADMIN, "1");
        return Promise.resolve({ email: DEMO_EMAIL, demo: true });
      }
      return Promise.reject(new Error("ডেমো মোডে ইমেইল demo@demo.com আর পাসওয়ার্ড demo1234 দিন।"));
    },
    logout: function () { sessionStorage.removeItem(LS_ADMIN); return Promise.resolve(); },
    isAdmin: function () { return Promise.resolve(sessionStorage.getItem(LS_ADMIN) === "1"); }
  };

  // ============================================================
  //  Firebase স্টোর (আসল মোড)
  // ============================================================
  var fb = null;
  function initFirebase() {
    if (fb) return fb;
    if (typeof firebase === "undefined") throw new Error("Firebase লোড হয়নি, ইন্টারনেট দেখুন।");
    firebase.initializeApp(cfg);
    fb = { db: firebase.firestore(), auth: firebase.auth() };
    return fb;
  }
  function docToListing(doc) {
    var d = doc.data();
    d.id = doc.id;
    d.createdAt = d.createdAt && d.createdAt.toMillis ? d.createdAt.toMillis() : 0;
    d.updatedAt = d.updatedAt && d.updatedAt.toMillis ? d.updatedAt.toMillis() : 0;
    return d;
  }

  var FirebaseStore = {
    getSettings: function () {
      return initFirebase().db.collection("settings").doc("site").get().then(function (doc) {
        return Object.assign({}, DEFAULT_SETTINGS, doc.exists ? doc.data() : {});
      });
    },
    saveSettings: function (s) {
      return initFirebase().db.collection("settings").doc("site").set(s);
    },
    listApproved: function () {
      return initFirebase().db.collection("listings")
        .where("status", "==", "approved").where("hidden", "==", false)
        .limit(300).get()
        .then(function (snap) { return snap.docs.map(docToListing); });
    },
    listAll: function () {
      return initFirebase().db.collection("listings")
        .orderBy("createdAt", "desc").limit(500).get()
        .then(function (snap) { return snap.docs.map(docToListing); });
    },
    submit: function (value) {
      var now = firebase.firestore.FieldValue.serverTimestamp();
      return initFirebase().db.collection("listings")
        .add(Object.assign({}, value, { createdAt: now, updatedAt: now }))
        .then(function (ref) { return ref.id; });
    },
    save: function (id, value) {
      var db = initFirebase().db;
      var now = firebase.firestore.FieldValue.serverTimestamp();
      if (id) {
        return db.collection("listings").doc(id)
          .update(Object.assign({}, value, { updatedAt: now }))
          .then(function () { return id; });
      }
      return db.collection("listings")
        .add(Object.assign({}, value, { createdAt: now, updatedAt: now }))
        .then(function (ref) { return ref.id; });
    },
    remove: function (id) {
      return initFirebase().db.collection("listings").doc(id).delete();
    },
    clearDemo: function () { return Promise.reject(new Error("আসল মোডে ডেমো ডেটা নেই।")); },
    onAuth: function (cb) {
      initFirebase().auth.onAuthStateChanged(function (user) {
        cb(user ? { email: user.email, uid: user.uid } : null);
      });
    },
    login: function (email, password) {
      return initFirebase().auth.signInWithEmailAndPassword(email.trim(), password)
        .then(function (cred) { return { email: cred.user.email, uid: cred.user.uid }; })
        .catch(function () { throw new Error("ইমেইল বা পাসওয়ার্ড ভুল।"); });
    },
    logout: function () { return initFirebase().auth.signOut(); },
    isAdmin: function (user) {
      if (!user || !user.uid) return Promise.resolve(false);
      return initFirebase().db.collection("admins").doc(user.uid).get()
        .then(function (doc) { return doc.exists; })
        .catch(function () { return false; });
    }
  };

  window.NBM = {
    isDemo: isDemo,
    store: isDemo ? DemoStore : FirebaseStore,
    DEFAULT_SETTINGS: DEFAULT_SETTINGS,
    esc: esc,
    bnNum: bnNum,
    bnMoney: bnMoney,
    safePhoto: safePhoto,
    compressPhoto: compressPhoto,
    DEMO_EMAIL: DEMO_EMAIL
  };
})();
