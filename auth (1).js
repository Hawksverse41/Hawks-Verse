/* HAWKS VERSE: optional player login (Google) and form auto-fill.
   Loaded before app.js. If anything here fails, registration still works without login. */
(function () {
  const C = window.HAWKS_CONFIG || {};
  if (!window.supabase || !C.supabaseUrl || !C.supabasePublishableKey) return;

  const db = window.supabase.createClient(C.supabaseUrl, C.supabasePublishableKey);
  window.hvDb = db; // app.js reuses this one client

  const PAGES = ["profile.html", "register.html", "register-solo.html", "index.html"];

  function safePage(raw) {
    const page = String(raw || "").split("#")[0].split("?")[0];
    return PAGES.includes(page) ? page : "profile.html";
  }

  async function getSession() {
    try {
      const { data } = await db.auth.getSession();
      return data.session || null;
    } catch (_) { return null; }
  }

  async function signInWithGoogle(next) {
    return db.auth.signInWithOAuth({
      provider: "google",
      options: { redirectTo: window.location.origin + "/" + safePage(next) }
    });
  }

  async function signOut() {
    try { await db.auth.signOut(); } catch (_) {}
  }

  async function getProfile() {
    const session = await getSession();
    if (!session) return null;
    const { data, error } = await db
      .from("player_profiles").select("*")
      .eq("user_id", session.user.id).maybeSingle();
    return error ? null : data;
  }

  // Link a just-created registration to the logged-in account. Silent if not logged in.
  async function claim(registrationId, mobile) {
    try {
      const session = await getSession();
      if (!session) return;
      await db.rpc("claim_registration", {
        p_registration_id: String(registrationId),
        p_mobile: String(mobile)
      });
    } catch (_) {}
  }

  function setIfEmpty(id, value) {
    const el = document.getElementById(id);
    if (el && !el.value && value) el.value = value;
  }

  async function prefill(kind) {
    const form = document.getElementById(kind === "solo" ? "soloReg" : "reg");
    if (!form) return;

    const page = kind === "solo" ? "register-solo.html" : "register.html";
    const bar = document.createElement("div");
    bar.className = "register-note";

    const session = await getSession();

    if (!session) {
      bar.innerHTML = 'Save time: <a href="login.html?next=' + page +
        '" style="color:#7fb8ff">login with Google</a> to fill this form automatically. Login is optional.';
      form.parentNode.insertBefore(bar, form);
      return;
    }

    const profile = await getProfile();
    const email = session.user.email || "";

    if (kind === "solo") {
      setIfEmpty("playerName", profile && profile.in_game_name);
      setIfEmpty("uid", profile && profile.uid);
      setIfEmpty("mobile", profile && profile.mobile);
      setIfEmpty("email", email);
    } else {
      setIfEmpty("igl", profile && profile.in_game_name);
      setIfEmpty("uid1", profile && profile.uid);
      setIfEmpty("mobile", profile && profile.mobile);
      setIfEmpty("email", email);
      const mates = (profile && Array.isArray(profile.teammates)) ? profile.teammates : [];
      [["p2", "uid2"], ["p3", "uid3"], ["p4", "uid4"]].forEach((ids, i) => {
        if (mates[i]) {
          setIfEmpty(ids[0], mates[i].name);
          setIfEmpty(ids[1], mates[i].uid);
        }
      });
    }

    bar.textContent = profile
      ? "✓ Details filled from your profile (" + email + "). Check them before submitting. "
      : "Logged in as " + email + ". Save your details in My Profile to fill this form automatically next time. ";
    const link = document.createElement("a");
    link.href = "profile.html";
    link.textContent = "My Profile →";
    link.style.color = "#7fb8ff";
    bar.appendChild(link);
    form.parentNode.insertBefore(bar, form);
  }

  async function updateNav() {
    const link = document.getElementById("authLink");
    if (!link) return;
    const session = await getSession();
    link.textContent = session ? "My Profile" : "Login";
    link.href = session ? "profile.html" : "login.html";
  }

  // Pages that set HV_REQUIRE_LOGIN need a valid login: otherwise go to the login page.
  if (window.HV_REQUIRE_LOGIN) {
    getSession().then(function (session) {
      if (!session) {
        const page = window.location.pathname.split("/").pop() || "index.html";
        window.location.replace("login.html?next=" + encodeURIComponent(page));
      }
    });
  }

  window.hvAuth = { getSession, signInWithGoogle, signOut, getProfile, claim, safePage };

  updateNav();
  if (document.getElementById("reg")) prefill("squad");
  if (document.getElementById("soloReg")) prefill("solo");
})();
