
import { initializeApp } from "https://www.gstatic.com/firebasejs/13.1.0/firebase-app.js";

import {
  getAuth,
  GoogleAuthProvider,
  signInWithPopup,
  signInWithRedirect,
  getRedirectResult,
  onAuthStateChanged,
  signOut,
  updateProfile
} from "https://www.gstatic.com/firebasejs/13.1.0/firebase-auth.js";

// =====================================================
// AGEVERSE — COMPLETE JAVASCRIPT
// Version: 4.2 | 2026
// Firebase Auth | Firestore | Age Calculator
// Profile | Theme | Notifications | PWA
// =====================================================


// =====================================================
// 1. FIREBASE CONFIGURATION
// =====================================================

const firebaseConfig = {
  apiKey: "AIzaSyD1p7QysavkEfkTxRzQTltKl43uODz6Cug",
  authDomain: "age-calculator-ea3d5.firebaseapp.com",
  projectId: "age-calculator-ea3d5",
  storageBucket: "age-calculator-ea3d5.firebasestorage.app",
  messagingSenderId: "843544998360",
  appId: "1:843544998360:web:c47bbb954e9dc8b92d82ad",
  measurementId: "G-T778Z9LWBF"
};

const app = initializeApp(firebaseConfig);
const auth = getAuth(app);

const googleProvider = new GoogleAuthProvider();

googleProvider.setCustomParameters({
  prompt: "select_account"
});


// =====================================================
// 2. FIRESTORE LAZY LOADING
// =====================================================

let firestorePromise = null;

function getFirestoreTools() {
  if (!firestorePromise) {
    firestorePromise = import(
      "https://www.gstatic.com/firebasejs/13.1.0/firebase-firestore.js"
    )
      .then(module => ({
        db: module.getFirestore(app),
        doc: module.doc,
        getDoc: module.getDoc,
        setDoc: module.setDoc,
        serverTimestamp: module.serverTimestamp
      }))
      .catch(error => {
        firestorePromise = null;
        throw error;
      });
  }

  return firestorePromise;
}


// =====================================================
// 3. GLOBAL VARIABLES
// =====================================================

const $ = id => document.getElementById(id);

let currentUser = null;
let currentName = "";

let ageTimer = null;
let birthdayTimer = null;

let selectedBirthDate = null;
let pendingBirthDateValue = "";

let loginInProgress = false;
let notificationInProgress = false;

let serviceWorkerRegistration = null;

const STORAGE_KEYS = {
  theme: "ageverse-theme",
  photo: "ageVerseProfilePhoto",
  dob: "ageverse-birth-date",
  notification: "ageverse-birthday-notification",
  lastNotification: "ageverse-last-birthday-notification"
};


// =====================================================
// 4. STORAGE HELPERS
// =====================================================

function storageGet(key) {
  try {
    return localStorage.getItem(key);
  } catch (error) {
    console.warn("Storage read error:", error);
    return null;
  }
}

function storageSet(key, value) {
  try {
    localStorage.setItem(key, value);
    return true;
  } catch (error) {
    console.warn("Storage save error:", error);
    return false;
  }
}

function storageRemove(key) {
  try {
    localStorage.removeItem(key);
  } catch (error) {
    console.warn("Storage remove error:", error);
  }
}

function getUserStorageKey(key) {
  return currentUser ? `${key}:${currentUser.uid}` : null;
}


// =====================================================
// 5. COMMON HELPERS
// =====================================================

function setText(id, value) {
  const element = $(id);

  if (element) {
    element.textContent = String(value);
  }
}

function showError(id, message) {
  setText(id, message);
}

function setButtonLoading(button, loading) {
  if (button) {
    button.disabled = loading;
  }
}

function stopAgeTimer() {
  if (ageTimer) {
    clearInterval(ageTimer);
    ageTimer = null;
  }
}

function stopBirthdayTimer() {
  if (birthdayTimer) {
    clearInterval(birthdayTimer);
    birthdayTimer = null;
  }
}

function clearAgeResults() {
  stopAgeTimer();
  stopBirthdayTimer();

  selectedBirthDate = null;

  $("results")?.classList.add("hidden");
}


// =====================================================
// 6. PAGE NAVIGATION
// =====================================================

function showPage(page) {
  const pages = {
    login: "loginPage",
    name: "namePage",
    app: "appPage"
  };

  Object.values(pages).forEach(id => {
    $(id)?.classList.add("hidden");
  });

  const target = pages[page];

  if (target) {
    $(target)?.classList.remove("hidden");
  }
}

function showSection(section) {
  if (section === "profile" && !currentUser) {
    return;
  }

  $("homeSection")?.classList.add("hidden");
  $("profileSection")?.classList.add("hidden");

  document.querySelectorAll(".nav-btn[data-page]").forEach(button => {
    button.classList.remove("active");
  });

  if (section === "home") {
    $("homeSection")?.classList.remove("hidden");

    document.querySelector(
      '[data-page="home"]'
    )?.classList.add("active");
  }

  if (section === "profile") {
    $("profileSection")?.classList.remove("hidden");

    document.querySelector(
      '[data-page="profile"]'
    )?.classList.add("active");

    loadProfile();
  }

  window.scrollTo({
    top: 0,
    behavior: "smooth"
  });
}


// =====================================================
// 7. SIDEBAR
// =====================================================

const sidebarToggle = $("sidebarToggle");
const appPage = $("appPage");

function updateSidebarState() {
  if (!sidebarToggle || !appPage) return;

  const collapsed = appPage.classList.contains(
    "sidebar-collapsed"
  );

  sidebarToggle.setAttribute(
    "aria-expanded",
    String(!collapsed)
  );
}

sidebarToggle?.addEventListener("click", () => {
  if (!appPage) return;

  const collapsed = appPage.classList.toggle(
    "sidebar-collapsed"
  );

  document.body.classList.toggle(
    "sidebar-is-collapsed",
    collapsed
  );

  updateSidebarState();
});

updateSidebarState();


// =====================================================
// 8. GOOGLE LOGIN — POPUP + REDIRECT FALLBACK
// =====================================================

function getLoginErrorMessage(error) {
  const messages = {
    "auth/popup-closed-by-user":
      "Login window was closed. Please try again.",

    "auth/popup-blocked":
      "Popup was blocked. Trying redirect login may help.",

    "auth/cancelled-popup-request":
      "A login request is already running.",

    "auth/unauthorized-domain":
      "This website domain is not authorized in Firebase.",

    "auth/operation-not-allowed":
      "Google sign-in is not enabled in Firebase Console.",

    "auth/network-request-failed":
      "Network error. Please check your internet connection.",

    "auth/too-many-requests":
      "Too many attempts. Please try again later.",

    "auth/operation-not-supported-in-this-environment":
      "Popup login is not supported in this browser.",

    "auth/invalid-api-key":
      "Firebase API key is invalid. Check Firebase configuration.",

    "auth/app-not-authorized":
      "This app is not authorized to use Firebase Authentication."
  };

  return messages[error.code] ||
    error.message ||
    "Google login failed. Please try again.";
}

async function startGoogleLogin() {
  if (auth.currentUser || loginInProgress) {
    return;
  }

  loginInProgress = true;

  const buttons = [
    $("googleLogin"),
    $("topGoogleLogin")
  ];

  buttons.forEach(button => {
    setButtonLoading(button, true);
  });

  showError("loginError", "");
  showError("calcError", "");

  try {
    // First try popup login.
    await signInWithPopup(auth, googleProvider);
  }

  catch (error) {
    console.error("Google Popup Login Error:", error);

    // Use redirect only for popup-related failures.
    const redirectErrors = [
      "auth/popup-blocked",
      "auth/operation-not-supported-in-this-environment"
    ];

    if (redirectErrors.includes(error.code)) {
      try {
        showError(
          "loginError",
          "Opening Google sign-in page..."
        );

        await signInWithRedirect(auth, googleProvider);
        return;
      }

      catch (redirectError) {
        console.error("Redirect Login Error:", redirectError);

        showError(
          "loginError",
          getLoginErrorMessage(redirectError)
        );
      }
    } else {
      showError(
        "loginError",
        getLoginErrorMessage(error)
      );

      showError(
        "calcError",
        getLoginErrorMessage(error)
      );
    }
  }

  finally {
    // Keep buttons disabled while redirecting.
    if (!auth.currentUser) {
      loginInProgress = false;

      buttons.forEach(button => {
        setButtonLoading(button, false);
      });
    }
  }
}

$("googleLogin")?.addEventListener(
  "click",
  startGoogleLogin
);

$("topGoogleLogin")?.addEventListener(
  "click",
  startGoogleLogin
);


// =====================================================
// 9. REDIRECT RESULT
// =====================================================

async function handleRedirectResult() {
  try {
    await getRedirectResult(auth);
  }

  catch (error) {
    console.error("Google Redirect Result Error:", error);

    showError(
      "loginError",
      getLoginErrorMessage(error)
    );
  }
}


// =====================================================
// 10. AUTHENTICATION STATE
// =====================================================

onAuthStateChanged(auth, async user => {
  currentUser = user;

  const profileNav = document.querySelector(
    '.nav-btn[data-page="profile"]'
  );

  // USER LOGGED OUT

  if (!user) {
    currentName = "";

    clearAgeResults();

    pendingBirthDateValue = "";

    if ($("dob")) {
      $("dob").value = "";
    }

    showError("calcError", "");

    showPage("app");
    showSection("home");

    setText("greeting", "Welcome to Ageverse");

    $("topGoogleLogin")?.classList.remove("hidden");
    $("topProfile")?.classList.add("hidden");

    profileNav?.classList.add("hidden");

    $("loader")?.classList.add("hidden");

    updateNotificationStatus();

    loginInProgress = false;

    return;
  }

  // USER LOGGED IN

  $("topGoogleLogin")?.classList.add("hidden");
  $("topProfile")?.classList.remove("hidden");

  profileNav?.classList.remove("hidden");

  try {
    const {
      db,
      doc,
      getDoc
    } = await getFirestoreTools();

    if (auth.currentUser?.uid !== user.uid) return;

    const userRef = doc(db, "users", user.uid);
    const userSnap = await getDoc(userRef);

    if (auth.currentUser?.uid !== user.uid) return;

    if (
      userSnap.exists() &&
      userSnap.data().name
    ) {
      currentName = userSnap.data().name;

      openDashboard();
    } else {
      if ($("setupName")) {
        $("setupName").value = user.displayName || "";
      }

      showPage("name");
    }
  }

  catch (error) {
    console.error("Firestore Profile Load Error:", error);

    if (auth.currentUser?.uid !== user.uid) return;

    // Authentication succeeded even if Firestore fails.
    // Allow the user to continue instead of treating it
    // as a Google login failure.

    currentName = user.displayName || "User";

    openDashboard();

    showError(
      "profileMessage",
      "Profile data could not be loaded. Check your Firestore security rules."
    );
  }

  finally {
    if (auth.currentUser?.uid === user.uid) {
      $("loader")?.classList.add("hidden");
    }

    loginInProgress = false;
  }
});


// =====================================================
// 11. SAVE USER NAME
// =====================================================

$("saveName")?.addEventListener("click", async () => {
  if (!currentUser) {
    showError("nameError", "Please sign in first.");
    return;
  }

  const name = $("setupName")?.value.trim() || "";

  if (name.length < 2) {
    showError(
      "nameError",
      "Please enter at least 2 characters."
    );
    return;
  }

  const button = $("saveName");

  showError("nameError", "");
  setButtonLoading(button, true);

  if (button) {
    button.textContent = "Saving...";
  }

  try {
    const {
      db,
      doc,
      setDoc,
      serverTimestamp
    } = await getFirestoreTools();

    const user = auth.currentUser;

    if (!user) {
      throw new Error("User is not authenticated.");
    }

    await setDoc(
      doc(db, "users", user.uid),
      {
        name,
        email: user.email || "",
        photoURL: user.photoURL || "",
        updatedAt: serverTimestamp()
      },
      { merge: true }
    );

    if (auth.currentUser?.uid !== user.uid) return;

    await updateProfile(user, {
      displayName: name
    });

    if (auth.currentUser?.uid !== user.uid) return;

    currentName = name;

    openDashboard();
  }

  catch (error) {
    console.error("Save Name Error:", error);

    showError(
      "nameError",
      error.code === "permission-denied"
        ? "Firestore permission denied. Please check your Firestore rules."
        : "Unable to save your name. Please try again."
    );
  }

  finally {
    setButtonLoading(button, false);

    if (button) {
      button.innerHTML = 'Continue <span>→</span>';
    }
  }
});


// =====================================================
// 12. PROFILE PHOTO
// =====================================================

function getSavedPhoto() {
  const key = getUserStorageKey(STORAGE_KEYS.photo);

  return key ? storageGet(key) || "" : "";
}

function updateProfilePhoto() {
  const photo =
    getSavedPhoto() ||
    currentUser?.photoURL ||
    "https://www.gravatar.com/avatar/?d=mp";

  const image = $("profilePhoto");

  if (image) {
    image.src = photo;
  }

  const avatar = $("topProfile");

  if (avatar && currentUser) {
    avatar.textContent =
      (currentName || currentUser.displayName || "U")
        .charAt(0)
        .toUpperCase();
  }
}


// =====================================================
// 13. OPEN DASHBOARD
// =====================================================

function openDashboard() {
  if (!currentUser) return;

  showPage("app");

  $("topGoogleLogin")?.classList.add("hidden");
  $("topProfile")?.classList.remove("hidden");

  document.querySelector(
    '.nav-btn[data-page="profile"]'
  )?.classList.remove("hidden");

  setText("greeting", "Welcome, " + currentName);
  setText("profileName", currentName);
  setText("profileEmail", currentUser.email || "");

  if ($("editNameInput")) {
    $("editNameInput").value = currentName;
  }

  updateProfilePhoto();

  showSection("home");

  // Restore account-specific DOB.

  const dobKey = getUserStorageKey(STORAGE_KEYS.dob);
  const savedDOB = dobKey ? storageGet(dobKey) : null;

  if (savedDOB) {
    const birth = getValidBirthDate(savedDOB);

    if (birth) {
      if ($("dob")) {
        $("dob").value = savedDOB;
      }

      runAgeCalculation(birth, false);
    } else if (dobKey) {
      storageRemove(dobKey);
    }
  }

  processPendingBirthDate();

  updateNotificationStatus();

  startBirthdayChecking();
}


// =====================================================
// 14. PROFILE LOAD
// =====================================================

async function loadProfile() {
  if (!currentUser) return;

  const user = currentUser;

  try {
    const {
      db,
      doc,
      getDoc
    } = await getFirestoreTools();

    const snap = await getDoc(
      doc(db, "users", user.uid)
    );

    if (auth.currentUser?.uid !== user.uid) return;

    if (snap.exists()) {
      currentName = snap.data().name || currentName;
    }

    setText("profileName", currentName);
    setText("profileEmail", user.email || "");
    setText("greeting", "Welcome, " + currentName);

    if ($("editNameInput")) {
      $("editNameInput").value = currentName;
    }

    updateProfilePhoto();
  }

  catch (error) {
    console.error("Profile Load Error:", error);

    showError(
      "profileMessage",
      "Unable to load profile information. Check Firestore rules."
    );
  }
}


// =====================================================
// 15. UPDATE PROFILE
// =====================================================

$("updateProfile")?.addEventListener("click", async () => {
  if (!currentUser) return;

  const name = $("editNameInput")?.value.trim() || "";

  if (name.length < 2) {
    showError("profileMessage", "Enter a valid name.");
    return;
  }

  const user = currentUser;
  const button = $("updateProfile");
  const message = $("profileMessage");

  setButtonLoading(button, true);

  if (message) {
    message.style.color = "";
    message.textContent = "Saving...";
  }

  try {
    const {
      db,
      doc,
      setDoc,
      serverTimestamp
    } = await getFirestoreTools();

    await setDoc(
      doc(db, "users", user.uid),
      {
        name,
        email: user.email || "",
        updatedAt: serverTimestamp()
      },
      { merge: true }
    );

    if (auth.currentUser?.uid !== user.uid) return;

    await updateProfile(user, {
      displayName: name
    });

    if (auth.currentUser?.uid !== user.uid) return;

    currentName = name;

    setText("profileName", name);
    setText("greeting", "Welcome, " + name);

    updateProfilePhoto();

    if (message) {
      message.style.color = "#22c55e";
      message.textContent = "Profile updated successfully!";

      setTimeout(() => {
        if (
          message.textContent ===
          "Profile updated successfully!"
        ) {
          message.textContent = "";
          message.style.color = "";
        }
      }, 3000);
    }
  }

  catch (error) {
    console.error("Profile Update Error:", error);

    if (message) {
      message.style.color = "#e65c6a";
      message.textContent =
        error.code === "permission-denied"
          ? "Firestore permission denied."
          : "Unable to update profile. Please try again.";
    }
  }

  finally {
    setButtonLoading(button, false);
  }
});


// =====================================================
// 16. DATE HELPERS
// =====================================================

function utcDate(year, month, day) {
  const date = new Date(0);

  date.setUTCHours(0, 0, 0, 0);
  date.setUTCFullYear(year, month, day);

  return date;
}

function getTodayUTC() {
  const now = new Date();

  return utcDate(
    now.getFullYear(),
    now.getMonth(),
    now.getDate()
  );
}

function isLeapYear(year) {
  return (
    year % 4 === 0 &&
    (year % 100 !== 0 || year % 400 === 0)
  );
}

function birthdayInYear(birth, year) {
  const month = birth.getUTCMonth();
  const day = birth.getUTCDate();

  // Treat February 29 as February 28 in non-leap years.

  if (
    month === 1 &&
    day === 29 &&
    !isLeapYear(year)
  ) {
    return utcDate(year, 1, 28);
  }

  return utcDate(year, month, day);
}

function getValidBirthDate(value) {
  if (!value) return null;

  const parts = value.split("-");

  if (parts.length !== 3) return null;

  const [year, month, day] = parts.map(Number);

  if (
    !Number.isInteger(year) ||
    !Number.isInteger(month) ||
    !Number.isInteger(day)
  ) {
    return null;
  }

  const birth = utcDate(year, month - 1, day);
  const today = getTodayUTC();

  if (
    birth.getUTCFullYear() !== year ||
    birth.getUTCMonth() !== month - 1 ||
    birth.getUTCDate() !== day ||
    birth > today
  ) {
    return null;
  }

  return birth;
}


// =====================================================
// 17. AGE CALCULATION
// =====================================================

function calculateAge(birth, today) {
  let years =
    today.getUTCFullYear() -
    birth.getUTCFullYear();

  let anniversary = birthdayInYear(
    birth,
    today.getUTCFullYear()
  );

  if (anniversary > today) {
    years--;

    anniversary = birthdayInYear(
      birth,
      today.getUTCFullYear() - 1
    );
  }

  let months = 0;
  let cursor = anniversary;

  while (months < 11) {
    const nextMonth = utcDate(
      cursor.getUTCFullYear(),
      cursor.getUTCMonth() + 1,
      1
    );

    const lastDay = utcDate(
      nextMonth.getUTCFullYear(),
      nextMonth.getUTCMonth() + 1,
      0
    ).getUTCDate();

    const next = utcDate(
      nextMonth.getUTCFullYear(),
      nextMonth.getUTCMonth(),
      Math.min(anniversary.getUTCDate(), lastDay)
    );

    if (next > today) break;

    cursor = next;
    months++;
  }

  const days = Math.floor(
    (today.getTime() - cursor.getTime()) / 86400000
  );

  return {
    years,
    months,
    days
  };
}


// =====================================================
// 18. NEXT BIRTHDAY
// =====================================================

function getBirthdayInfo(birth, today) {
  let year = today.getUTCFullYear();

  let next = birthdayInYear(birth, year);

  if (next < today) {
    year++;
    next = birthdayInYear(birth, year);
  }

  const diff = Math.round(
    (next.getTime() - today.getTime()) / 86400000
  );

  return { next, diff };
}


// =====================================================
// 19. FORMATTING
// =====================================================

function formatNumber(number) {
  return Number(number).toLocaleString("en-IN");
}

function formatDate(date) {
  return date.toLocaleDateString("en-IN", {
    day: "numeric",
    month: "long",
    year: "numeric",
    timeZone: "UTC"
  });
}


// =====================================================
// 20. UPDATE AGE REPORT
// =====================================================

function updateAgeReport() {
  if (!selectedBirthDate) return;

  const today = getTodayUTC();

  const age = calculateAge(
    selectedBirthDate,
    today
  );

  const totalMonths =
    age.years * 12 + age.months;

  const birthLocal = new Date(
    selectedBirthDate.getUTCFullYear(),
    selectedBirthDate.getUTCMonth(),
    selectedBirthDate.getUTCDate()
  );

  const elapsedMs = Math.max(
    0,
    Date.now() - birthLocal.getTime()
  );

  const totalSeconds = Math.floor(elapsedMs / 1000);
  const totalMinutes = Math.floor(totalSeconds / 60);
  const totalHours = Math.floor(totalMinutes / 60);

  const totalDays = Math.floor(
    (today.getTime() - selectedBirthDate.getTime()) /
    86400000
  );

  const totalWeeks = Math.floor(totalDays / 7);

  setText("years", age.years);

  setText(
    "ageSub",
    `${age.months} months and ${age.days} days`
  );

  setText("totalMonths", formatNumber(totalMonths));
  setText("totalWeeks", formatNumber(totalWeeks));
  setText("totalDays", formatNumber(totalDays));
  setText("totalHours", formatNumber(totalHours));
  setText("totalMinutes", formatNumber(totalMinutes));
  setText("totalSeconds", formatNumber(totalSeconds));

  const birthday = getBirthdayInfo(
    selectedBirthDate,
    today
  );

  setText(
    "birthdayCountdown",
    birthday.diff === 0
      ? "Happy Birthday! 🎉"
      : `${birthday.diff} days to go`
  );

  setText(
    "birthdayDate",
    formatDate(birthday.next)
  );

  setText(
    "birthDay",
    selectedBirthDate.toLocaleDateString("en-US", {
      weekday: "long",
      timeZone: "UTC"
    })
  );

  setText(
    "birthDateText",
    formatDate(selectedBirthDate)
  );
}


// =====================================================
// 21. RUN AGE CALCULATION
// =====================================================

function runAgeCalculation(birth, saveDate = true) {
  selectedBirthDate = birth;

  stopAgeTimer();

  if (saveDate) {
    const year = birth.getUTCFullYear();

    const month = String(
      birth.getUTCMonth() + 1
    ).padStart(2, "0");

    const day = String(
      birth.getUTCDate()
    ).padStart(2, "0");

    const dobKey = getUserStorageKey(
      STORAGE_KEYS.dob
    );

    if (dobKey) {
      storageSet(
        dobKey,
        `${year}-${month}-${day}`
      );
    }
  }

  updateAgeReport();

  ageTimer = setInterval(
    updateAgeReport,
    1000
  );

  $("results")?.classList.remove("hidden");

  $("results")?.scrollIntoView({
    behavior: "smooth",
    block: "start"
  });

  updateNotificationStatus();
  checkBirthdayNotification();

  // Important: start the periodic birthday check.
  startBirthdayChecking();
}


// =====================================================
// 22. PENDING DOB
// =====================================================

function processPendingBirthDate() {
  if (!currentUser || !pendingBirthDateValue) {
    return;
  }

  const birth = getValidBirthDate(
    pendingBirthDateValue
  );

  if (!birth) {
    pendingBirthDateValue = "";

    showError(
      "calcError",
      "Please select a valid birth date again."
    );

    return;
  }

  pendingBirthDateValue = "";

  if ($("dob")) {
    const year = birth.getUTCFullYear();

    const month = String(
      birth.getUTCMonth() + 1
    ).padStart(2, "0");

    const day = String(
      birth.getUTCDate()
    ).padStart(2, "0");

    $("dob").value = `${year}-${month}-${day}`;
  }

  runAgeCalculation(birth);
}


// =====================================================
// 23. CALCULATE BUTTON
// =====================================================

$("calculateBtn")?.addEventListener("click", async () => {
  const value = $("dob")?.value || "";

  showError("calcError", "");

  if (!value) {
    showError(
      "calcError",
      "Please select your birth date."
    );
    return;
  }

  const birth = getValidBirthDate(value);

  if (!birth) {
    showError(
      "calcError",
      "Please enter a valid birth date."
    );
    return;
  }

  if (!currentUser) {
    pendingBirthDateValue = value;

    showError(
      "calcError",
      "Please sign in with Google to calculate your age."
    );

    await startGoogleLogin();

    return;
  }

  runAgeCalculation(birth);
});


// Set DOB maximum date.

if ($("dob")) {
  const now = new Date();

  $("dob").max = [
    now.getFullYear(),
    String(now.getMonth() + 1).padStart(2, "0"),
    String(now.getDate()).padStart(2, "0")
  ].join("-");
}


// =====================================================
// 24. NAVIGATION
// =====================================================

document.querySelectorAll(
  ".nav-btn[data-page]"
).forEach(button => {
  button.addEventListener("click", () => {
    const page = button.dataset.page;

    if (page === "profile" && !currentUser) {
      return;
    }

    showSection(page);
  });
});

$("topProfile")?.addEventListener("click", () => {
  if (currentUser) {
    showSection("profile");
  }
});


// =====================================================
// 25. DARK / LIGHT THEME
// =====================================================

function setTheme(theme) {
  const selectedTheme =
    theme === "dark" ? "dark" : "light";

  document.documentElement.dataset.theme =
    selectedTheme;

  storageSet(
    STORAGE_KEYS.theme,
    selectedTheme
  );

  if ($("themeToggle")) {
    $("themeToggle").textContent =
      selectedTheme === "dark" ? "☀" : "☾";
  }

  if ($("sideTheme")) {
    $("sideTheme").textContent =
      selectedTheme === "dark"
        ? "☀ Appearance"
        : "◐ Appearance";
  }
}

function toggleTheme() {
  const currentTheme =
    document.documentElement.dataset.theme;

  setTheme(
    currentTheme === "dark" ? "light" : "dark"
  );
}

$("themeToggle")?.addEventListener(
  "click",
  toggleTheme
);

$("sideTheme")?.addEventListener(
  "click",
  toggleTheme
);

setTheme(
  storageGet(STORAGE_KEYS.theme) || "light"
);


// =====================================================
// 26. LOGOUT
// =====================================================

$("logoutBtn")?.addEventListener("click", async () => {
  const confirmed = confirm(
    "Are you sure you want to sign out?"
  );

  if (!confirmed) return;

  try {
    stopAgeTimer();
    stopBirthdayTimer();

    pendingBirthDateValue = "";
    selectedBirthDate = null;

    await signOut(auth);
  }

  catch (error) {
    console.error("Logout Error:", error);

    alert("Logout failed. Please try again.");
  }
});


// =====================================================
// 27. PROFILE PHOTO UPLOAD
// =====================================================

const photoInput = $("profilePhotoInput");
const choosePhotoBtn = $("choosePhotoBtn");
const profilePhoto = $("profilePhoto");

choosePhotoBtn?.addEventListener("click", () => {
  if (!currentUser) {
    alert("Please sign in with Google first.");
    return;
  }

  photoInput?.click();
});

photoInput?.addEventListener("change", () => {
  const file = photoInput.files?.[0];

  if (!file) return;

  if (!file.type.startsWith("image/")) {
    alert("Please select a valid image.");
    photoInput.value = "";
    return;
  }

  if (file.size > 5 * 1024 * 1024) {
    alert("Please select an image smaller than 5 MB.");
    photoInput.value = "";
    return;
  }

  const reader = new FileReader();

  reader.onload = event => {
    const img = new Image();

    img.onload = () => {
      const canvas = document.createElement("canvas");

      const size = 300;

      canvas.width = size;
      canvas.height = size;

      const ctx = canvas.getContext("2d");

      if (!ctx) {
        alert("Unable to process this image.");
        return;
      }

      const cropSize = Math.min(
        img.width,
        img.height
      );

      const cropX = (img.width - cropSize) / 2;
      const cropY = (img.height - cropSize) / 2;

      ctx.drawImage(
        img,
        cropX,
        cropY,
        cropSize,
        cropSize,
        0,
        0,
        size,
        size
      );

      const imageData = canvas.toDataURL(
        "image/jpeg",
        0.75
      );

      const photoKey = getUserStorageKey(
        STORAGE_KEYS.photo
      );

      if (!photoKey) {
        alert("Please sign in first.");
        return;
      }

      const saved = storageSet(
        photoKey,
        imageData
      );

      if (saved) {
        if (profilePhoto) {
          profilePhoto.src = imageData;
        }

        alert("Profile photo saved!");
      } else {
        alert(
          "Storage full. Please choose a smaller image."
        );
      }
    };

    img.onerror = () => {
      alert("Unable to open this image.");
    };

    img.src = event.target.result;
  };

  reader.onerror = () => {
    alert("Unable to read this image.");
  };

  reader.readAsDataURL(file);
});


// =====================================================
// 28. SERVICE WORKER / PWA
// =====================================================

if ("serviceWorker" in navigator) {
  window.addEventListener("load", async () => {
    try {
      serviceWorkerRegistration =
        await navigator.serviceWorker.register(
          "./service-worker.js"
        );

      console.log(
        "Ageverse Service Worker registered:",
        serviceWorkerRegistration.scope
      );
    }

    catch (error) {
      console.error(
        "Service Worker registration failed:",
        error
      );
    }
  });
}


// =====================================================
// 29. BIRTHDAY NOTIFICATION HELPERS
// =====================================================

function isBirthdayNotificationEnabled() {
  const key = getUserStorageKey(
    STORAGE_KEYS.notification
  );

  return key
    ? storageGet(key) === "enabled"
    : false;
}

function isTodayBirthday(birth) {
  if (!birth) return false;

  const today = getTodayUTC();

  const birthday = birthdayInYear(
    birth,
    today.getUTCFullYear()
  );

  return (
    birthday.getUTCMonth() === today.getUTCMonth() &&
    birthday.getUTCDate() === today.getUTCDate()
  );
}

function getTodayNotificationKey() {
  const now = new Date();

  return [
    now.getFullYear(),
    String(now.getMonth() + 1).padStart(2, "0"),
    String(now.getDate()).padStart(2, "0")
  ].join("-");
}


// =====================================================
// 30. NOTIFICATION STATUS
// =====================================================

function updateNotificationStatus() {
  if (!currentUser) {
    setText(
      "birthdayNotifyStatus",
      "Please sign in with Google first."
    );
    return;
  }

  if (!("Notification" in window)) {
    setText(
      "birthdayNotifyStatus",
      "Your browser does not support notifications."
    );
    return;
  }

  if (Notification.permission === "denied") {
    setText(
      "birthdayNotifyStatus",
      "Notifications are blocked. Allow them in browser settings."
    );
    return;
  }

  if (isBirthdayNotificationEnabled()) {
    setText(
      "birthdayNotifyStatus",
      "Birthday reminders are enabled! 🎉"
    );
    return;
  }

  setText(
    "birthdayNotifyStatus",
    "Notifications are currently not enabled."
  );
}


// =====================================================
// 31. SHOW BIRTHDAY NOTIFICATION
// =====================================================

async function showBirthdayNotification() {
  if (notificationInProgress) return;
  if (!currentUser) return;
  if (!("Notification" in window)) return;
  if (Notification.permission !== "granted") return;
  if (!isBirthdayNotificationEnabled()) return;
  if (!selectedBirthDate) return;
  if (!isTodayBirthday(selectedBirthDate)) return;

  const todayKey = getTodayNotificationKey();

  const notificationKey = getUserStorageKey(
    STORAGE_KEYS.lastNotification
  );

  const lastNotification = notificationKey
    ? storageGet(notificationKey)
    : null;

  if (lastNotification === todayKey) return;

  notificationInProgress = true;

  try {
    if (!("serviceWorker" in navigator)) {
      throw new Error(
        "Service Worker is not supported."
      );
    }

    let registration = serviceWorkerRegistration;

    if (!registration) {
      registration = await navigator.serviceWorker.ready;
      serviceWorkerRegistration = registration;
    }

    await registration.showNotification(
      "Happy Birthday! 🎂",
      {
        body:
          "Today is your birthday! Have a wonderful day from Ageverse. 🎉",

        icon: "./icon-192.png",
        badge: "./icon-192.png",

        tag: "ageverse-birthday-" + todayKey,
        renotify: false
      }
    );

    if (notificationKey) {
      storageSet(notificationKey, todayKey);
    }

    setText(
      "birthdayNotifyStatus",
      "Birthday reminder delivered! 🎉"
    );
  }

  catch (error) {
    console.error(
      "Birthday Notification Error:",
      error
    );
  }

  finally {
    notificationInProgress = false;
  }
}


// =====================================================
// 32. CHECK BIRTHDAY
// =====================================================

function checkBirthdayNotification() {
  if (!currentUser || !selectedBirthDate) return;
  if (!isBirthdayNotificationEnabled()) return;

  showBirthdayNotification();
}

function startBirthdayChecking() {
  stopBirthdayTimer();

  if (!currentUser || !selectedBirthDate) return;

  checkBirthdayNotification();

  birthdayTimer = setInterval(() => {
    if (document.visibilityState === "visible") {
      checkBirthdayNotification();
    }
  }, 60000);
}

document.addEventListener(
  "visibilitychange",
  () => {
    if (
      document.visibilityState === "visible" &&
      currentUser
    ) {
      checkBirthdayNotification();
    }
  }
);


// =====================================================
// 33. ENABLE NOTIFICATIONS
// =====================================================

const birthdayNotifyBtn = $("birthdayNotifyBtn");

birthdayNotifyBtn?.addEventListener(
  "click",
  async () => {
    if (!currentUser) {
      setText(
        "birthdayNotifyStatus",
        "Please sign in with Google first."
      );
      return;
    }

    if (!("Notification" in window)) {
      setText(
        "birthdayNotifyStatus",
        "Your browser does not support notifications."
      );
      return;
    }

    if (Notification.permission === "denied") {
      setText(
        "birthdayNotifyStatus",
        "Notifications are blocked. Allow them in browser settings."
      );
      return;
    }

    const button = birthdayNotifyBtn;

    setButtonLoading(button, true);

    try {
      let permission = Notification.permission;

      if (permission === "default") {
        permission =
          await Notification.requestPermission();
      }

      if (permission !== "granted") {
        setText(
          "birthdayNotifyStatus",
          "Notification permission was not granted."
        );
        return;
      }

      if (!("serviceWorker" in navigator)) {
        setText(
          "birthdayNotifyStatus",
          "Service Worker is not supported."
        );
        return;
      }

      serviceWorkerRegistration =
        await navigator.serviceWorker.ready;

      const notificationKey = getUserStorageKey(
        STORAGE_KEYS.notification
      );

      if (!notificationKey) return;

      const saved = storageSet(
        notificationKey,
        "enabled"
      );

      if (!saved) {
        setText(
          "birthdayNotifyStatus",
          "Unable to save notification settings."
        );
        return;
      }

      setText(
        "birthdayNotifyStatus",
        "Birthday reminders enabled! 🎉"
      );

      startBirthdayChecking();
    }

    catch (error) {
      console.error(
        "Notification Setup Error:",
        error
      );

      setText(
        "birthdayNotifyStatus",
        "Unable to enable notifications. Check browser settings."
      );
    }

    finally {
      setButtonLoading(button, false);
    }
  }
);


// =====================================================
// 34. INITIALIZATION
// =====================================================

setTheme(
  storageGet(STORAGE_KEYS.theme) || "light"
);

updateProfilePhoto();
updateSidebarState();

// Process any pending redirect response.
handleRedirectResult();

console.log(
  "Ageverse Version 4.2 initialized."
);


// =====================================================
// END OF AGEVERSE JAVASCRIPT
// =====================================================
