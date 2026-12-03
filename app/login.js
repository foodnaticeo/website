
/* ==========================================
   MITHAI LOGIN + PROFILE SYSTEM
   Mobile → Name → OTP → Profile
   Existing Login → Direct Profile
   Logout → Clear Session → Home

   Firebase phone authentication
========================================== */

(() => {
  'use strict';

  let auth, initPromise, confirmation, verifier;
  let verifiedPhone = '';
  let authQueue = Promise.resolve();
  const configURL = 'https://cezooooo-backend.onrender.com/firebase-config';
  function resetOtp() {
    confirmation = null;
    verifiedPhone = '';
    if (verifier) { try { verifier.clear(); } catch (_) {} }
    verifier = null;
    document.getElementById('foodnatiRecaptcha')?.remove();
    if (otpInput) otpInput.value = '';
  }
  function loadSDK(url) {
    return new Promise((resolve, reject) => {
      const script = document.createElement('script');
      script.src = url;
      script.onload = resolve;
      script.onerror = () => { script.remove(); reject(new Error('Firebase SDK download failed')); };
      document.head.appendChild(script);
    });
  }
  async function readyAuth() {
    if (!initPromise) initPromise = (async () => {
      if (!window.firebase?.initializeApp) await loadSDK('https://www.gstatic.com/firebasejs/10.14.1/firebase-app-compat.js');
      if (!window.firebase?.auth) await loadSDK('https://www.gstatic.com/firebasejs/10.14.1/firebase-auth-compat.js');
      if (!window.firebase?.auth) throw new Error('Firebase compat SDK missing');
      const response = await fetch(configURL, {cache:'no-store'});
      if (!response.ok) throw new Error('Firebase config unavailable');
      const config = await response.json();
      const app = firebase.apps.find(a => a.name === 'foodnati') || firebase.initializeApp(config, 'foodnati');
      auth = app.auth();
      await new Promise((resolve,reject) => {
        const stop = auth.onAuthStateChanged(() => { stop(); resolve(); }, reject);
      });
      return auth;
    })().catch(e => { initPromise = null; throw e; });
    return initPromise;
  }
  async function sendOtp(number, request) {
    const service = await readyAuth();
    if (request !== version) return false;
    resetOtp();
    const host = document.createElement('div');
    host.id = 'foodnatiRecaptcha';
    host.style.position = 'relative';
    host.style.zIndex = '2147483647';
    document.body.appendChild(host);
    verifier = new firebase.auth.RecaptchaVerifier(host.id, {size:'invisible'}, service.app);
    await verifier.render();
    if (request !== version) return false;
    const result = await service.signInWithPhoneNumber('+91' + number, verifier);
    if (request !== version) return false;
    confirmation = result;
    return true;
  }
  function authError(error) {
    if (String(error?.code).includes('too-many-requests')) return 'Too many requests. Please try again later.';
    const code = String(error?.code || '');
    console.error('Foodnati OTP:', code, error?.message);
    if (code.includes('unauthorized-domain')) return 'Firebase: website domain not authorized.';
    if (code.includes('operation-not-allowed')) return 'Firebase: phone sign-in is disabled.';
    if (code.includes('quota-exceeded')) return 'Firebase SMS quota exceeded.';
    if (/captcha|app-credential/.test(code)) return 'reCAPTCHA failed. Please retry.';
    if (code.includes('network-request-failed')) return 'Network error. Please retry.';
    return 'OTP error: ' + (code || error?.message || 'Unknown error');
  }
  const SESSION_KEY = 'mithai_demo_session';

  let step = 'mobile';
  let mobile = '';
  let name = '';
  let existing = false;

  let version = 0;
  let checking = false;
  let verifying = false;

  let overlay;
  let profilePage;

  let mobileForm;
  let nameForm;
  let otpForm;

  let mobileInput;
  let nameInput;
  let otpInput;

  let mobileError;
  let nameError;
  let otpError;
  let otpMobile;

  let nextButton;
  let verifyButton;

  /* ==========================================
     SUPABASE CLIENT
  ========================================== */

  function db() {
    const client =
      window.mithaiSupabase ||
      window.supabaseClient;

    if (!client || typeof client.from !== 'function') {
      throw new Error(
        'MITHAI Supabase client not initialized.'
      );
    }

    return client;
  }

  /* ==========================================
     GET LOGGED-IN USER
  ========================================== */

  function getUser() {
    try {
      const raw = localStorage.getItem(SESSION_KEY);

      if (!raw) return null;

      const user = JSON.parse(raw);

      if (
        !user ||
        !auth?.currentUser ||
        user.uid !== auth.currentUser.uid ||
        auth.currentUser.phoneNumber !== '+91' + user.mobile_number ||
        typeof user.name !== 'string' ||
        !/^[6-9]\d{9}$/.test(user.mobile_number || '')
      ) {
        return null;
      }

      return user;

    } catch (error) {
      return null;
    }
  }

  window.mithaiGetLoggedInUser = getUser;

  /* ==========================================
     UPDATE PROFILE NAME AND MOBILE
  ========================================== */

  function updateProfile(user) {

    if (!user) return;

    const profileName =
      document.getElementById('profileName');

    const profilePhone =
      document.getElementById('profilePhone');

    if (profileName) {
      profileName.textContent = user.name;
    }

    if (profilePhone) {
      profilePhone.textContent =
        '+91 ' + user.mobile_number;
    }
  }

  /* ==========================================
     OPEN PROFILE
  ========================================== */

  function openProfile() {

    const user = getUser();

    if (!user) {
      openLogin();
      return;
    }

    if (!profilePage) {
      profilePage =
        document.getElementById('mithaiProfilePage');
    }

    if (!profilePage) {
      console.error('Profile page not found');
      return;
    }

    closeLogin();

    updateProfile(user);

    profilePage.classList.add('is-open');

    document.body.classList.add(
      'mithai-profile-open'
    );

    profilePage.scrollTop = 0;
  }

  /* ==========================================
     CLOSE PROFILE
  ========================================== */

  function closeProfile() {

    if (!profilePage) {
      profilePage =
        document.getElementById('mithaiProfilePage');
    }

    profilePage?.classList.remove('is-open');

    document.body.classList.remove(
      'mithai-profile-open'
    );
  }

  window.openMithaiProfile = openProfile;
  window.closeMithaiProfile = closeProfile;

  /* ==========================================
     MENU CLICK
     Logged in → Profile
     Not logged in → Login
  ========================================== */

  function openMenu() {

    const user = getUser();

    if (user) {
      openProfile();
    } else {
      openLogin();
    }
  }

  window.openMenu = openMenu;

  /* ==========================================
     BUTTON SPINNER
  ========================================== */

  function spinner(button, active, text) {

    if (!button) return;

    button.disabled = active;

    button.setAttribute(
      'aria-busy',
      String(active)
    );

    if (active) {

      button.innerHTML =
        '<span class="mithai-btn-spinner" aria-hidden="true"></span>';

    } else {

      button.textContent = text;

    }
  }

  /* ==========================================
     LOGIN STEPS
  ========================================== */

  function showStep(value) {

    step = value;

    mobileForm.style.display =
      value === 'mobile' ? 'block' : 'none';

    nameForm.style.display =
      value === 'name' ? 'block' : 'none';

    otpForm.style.display =
      value === 'otp' ? 'block' : 'none';
  }

  /* ==========================================
     OPEN LOGIN
  ========================================== */

  function openLogin() {

    if (!overlay) return;

    ++version;
    resetOtp();

    closeProfile();

    overlay.classList.add('is-open');

    overlay.setAttribute(
      'aria-hidden',
      'false'
    );

    document.body.classList.add(
      'mithai-login-open'
    );

    mobileForm.reset();
    nameForm.reset();
    otpForm.reset();

    mobileError.textContent = '';
    nameError.textContent = '';
    otpError.textContent = '';

    mobile = '';
    name = '';
    existing = false;

    checking = false;
    verifying = false;

    spinner(nextButton, false, 'Next');
    spinner(verifyButton, false, 'Verify');

    showStep('mobile');
  }

  /* ==========================================
     CLOSE LOGIN
  ========================================== */

  function closeLogin() {

    ++version;
    resetOtp();

    overlay?.classList.remove('is-open');

    overlay?.setAttribute(
      'aria-hidden',
      'true'
    );

    document.body.classList.remove(
      'mithai-login-open'
    );

    document.activeElement?.blur?.();
  }

  /* ==========================================
     LOGIN BACK BUTTON
  ========================================== */

  function loginBack() {

    ++version;
    resetOtp();

    checking = false;
    verifying = false;

    spinner(nextButton, false, 'Next');
    spinner(verifyButton, false, 'Verify');

    if (step === 'otp') {

      otpInput.value = '';
      otpError.textContent = '';

      showStep(
        existing ? 'mobile' : 'name'
      );

    } else if (step === 'name') {

      showStep('mobile');

    } else {
  closeLogin();

  if (window.foodnatiLoginFromCheckout) {
    window.foodnatiLoginFromCheckout = false;
    // Checkout already behind login overlay.
    // Closing overlay reveals checkout again.
  }
}
  }

  window.openMithaiLogin = openLogin;
  window.closeMithaiLogin = closeLogin;
  window.mithaiLoginBack = loginBack;

  /* ==========================================
     LOGOUT
  ========================================== */

  function logout() {

    localStorage.removeItem(SESSION_KEY);
    authQueue = authQueue.catch(() => {}).then(async () => { if (auth) await auth.signOut(); }).catch(console.error);

    closeProfile();
    closeLogin();

    mobile = '';
    name = '';
    existing = false;

    window.dispatchEvent(
      new CustomEvent('mithaiDemoLogout')
    );
  }

  window.mithaiLogout = logout;

  /* ==========================================
     FIND USER IN DATABASE
  ========================================== */

  async function findUser(number) {

    const {
      data: profiles,
      error: profileError
    } = await db()
      .from('mithai_profiles')
      .select('name')
      .eq('mobile_number', number)
      .limit(1);

    if (profileError) {
      throw profileError;
    }

    const profileName = profiles
      ?.find(
        p =>
          typeof p.name === 'string' &&
          p.name.trim()
      )
      ?.name.trim();

    if (profileName) {
      return profileName;
    }

    const {
      data: orders,
      error: ordersError
    } = await db()
      .from('mithai_orders')
      .select('customer_name')
      .eq('mobile_number', number)
      .limit(20);

    if (ordersError) {
      throw ordersError;
    }

    return orders
      ?.find(
        o =>
          typeof o.customer_name === 'string' &&
          o.customer_name.trim()
      )
      ?.customer_name.trim() || null;
  }

  /* ==========================================
     INITIALIZE
  ========================================== */

  function init() {

    overlay =
      document.getElementById('mithaiLoginOverlay');

    profilePage =
      document.getElementById('mithaiProfilePage');

    mobileForm =
      document.getElementById('loginForm');

    nameForm =
      document.getElementById('mithaiNameForm');

    otpForm =
      document.getElementById('mithaiOtpForm');

    mobileInput =
      document.getElementById('mobileNumber');

    nameInput =
      document.getElementById('mithaiUserName');

    otpInput =
      document.getElementById('mithaiOtpInput');

    mobileError =
      document.getElementById('loginError');

    nameError =
      document.getElementById('mithaiNameError');

    otpError =
      document.getElementById('mithaiOtpError');

    otpMobile =
      document.getElementById('mithaiOtpMobile');

    const required = [
      overlay,
      profilePage,
      mobileForm,
      nameForm,
      otpForm,
      mobileInput,
      nameInput,
      otpInput,
      mobileError,
      nameError,
      otpError,
      otpMobile
    ];

    if (required.some(el => !el)) {

      console.error(
        'MITHAI: Missing required HTML elements.'
      );

      return;
    }

    nextButton =
      mobileForm.querySelector(
        'button[type="submit"]'
      );

    verifyButton =
      otpForm.querySelector(
        'button[type="submit"]'
      );

    if (!nextButton || !verifyButton) return;

    /* ==========================================
       SPINNER STYLE
    ========================================== */

    if (!document.getElementById('mithaiSpinnerStyle')) {

      const style = document.createElement('style');

      style.id = 'mithaiSpinnerStyle';

      style.textContent = `
        #mithaiLoginOverlay .mithai-btn-spinner {
          display: inline-block;
          width: 18px;
          height: 18px;
          border-radius: 50%;
          border: 2.5px solid rgba(255,255,255,.35);
          border-top-color: white;
          animation: mithaiButtonSpin .65s linear infinite;
          vertical-align: middle;
        }

        @keyframes mithaiButtonSpin {
          to {
            transform: rotate(360deg);
          }
        }

        #mithaiLoginOverlay .login-next-btn:disabled {
          cursor: wait;
        }
      `;

      document.head.appendChild(style);
    }

    /* ==========================================
       PROFILE BACK BUTTON
    ========================================== */

    const profileBack =
      profilePage.querySelector(
        '.mithai-profile-back'
      );

    if (profileBack) {

      profileBack.onclick = event => {

        event.preventDefault();

        closeProfile();
      };
    }

    /* ==========================================
       LOGOUT BUTTON
    ========================================== */

    const logoutButton =
      document.getElementById(
        'mithaiProfileLogoutBtn'
      ) ||
      profilePage.querySelector(
        '.mithai-logout-btn'
      );

    if (logoutButton) {

      logoutButton.onclick = event => {

        event.preventDefault();

        logout();
      };
    }

    /* ==========================================
       MOBILE INPUT
    ========================================== */

    mobileInput.addEventListener('input', () => {

      mobileInput.value =
        mobileInput.value
          .replace(/\D/g, '')
          .slice(0, 10);

      ++version;
      resetOtp();
      checking = false;
      spinner(nextButton, false, 'Next');
      mobileError.textContent = '';
    });

    /* ==========================================
       NAME INPUT
    ========================================== */

    nameInput.addEventListener('input', () => {

      nameError.textContent = '';
    });

    /* ==========================================
       OTP INPUT
    ========================================== */

    otpInput.addEventListener('input', () => {

      otpInput.value =
        otpInput.value
          .replace(/\D/g, '')
          .slice(0, 6);

      otpError.textContent = '';
    });

    /* ==========================================
       MOBILE FORM SUBMIT
    ========================================== */

    mobileForm.addEventListener(
      'submit',
      async event => {

        event.preventDefault();

        if (checking) return;

        const number =
          mobileInput.value.trim();

        if (!/^[6-9]\d{9}$/.test(number)) {

          mobileError.textContent =
            'Enter a valid 10-digit mobile number';

          return;
        }

        checking = true;

        const request = ++version;

        mobileError.textContent = '';

        spinner(nextButton, true, 'Next');

        try {

          const found = await findUser(number);

          if (request !== version) return;

          mobile = number;
          existing = !!found;
          name = found || '';

          if (existing) {

            otpMobile.textContent =
              '+91 ' + mobile;

            otpInput.value = '';

            if (await sendOtp(number, request)) showStep('otp');

          } else {

            nameInput.value = '';

            showStep('name');

          }

        } catch (error) {

          if (request !== version) return;

          console.error(
            'MITHAI mobile lookup:',
            error
          );

          mobileError.textContent =
            authError(error);

        } finally {

          if (request === version) {

            checking = false;

            spinner(nextButton, false, 'Next');
          }
        }
      }
    );

    /* ==========================================
       NAME FORM SUBMIT
    ========================================== */

    nameForm.addEventListener(
      'submit',
      async event => {

        event.preventDefault();
        if (checking) return;

        const entered =
          nameInput.value
            .trim()
            .replace(/\s+/g, ' ');

        if (entered.length < 2) {

          nameError.textContent =
            'Please enter your name';

          return;
        }

        name = entered;

        nameError.textContent = '';

        otpMobile.textContent =
          '+91 ' + mobile;

        otpInput.value = '';

        checking = true;
        const request = ++version;
        const button = nameForm.querySelector('button[type="submit"]');
        const label = button?.textContent || 'Next';
        spinner(button, true, label);
        try { if (await sendOtp(mobile, request)) showStep('otp'); }
        catch (error) { if (request === version) nameError.textContent = authError(error); }
        finally { if (request === version) checking = false; spinner(button, false, label); }
      }
    );

    /* ==========================================
       OTP VERIFY + LOGIN
    ========================================== */

    otpForm.addEventListener(
      'submit',
      async event => {

        event.preventDefault();

        if (verifying) return;

        if (!/^\d{6}$/.test(otpInput.value.trim())) {

          otpError.textContent =
            'Incorrect OTP. Please try again.';

          return;
        }

        if (!mobile || !name || (!confirmation && verifiedPhone !== mobile)) {

          otpError.textContent =
            'Please restart login.';

          return;
        }

        verifying = true;

        const request = ++version;

        otpError.textContent = '';

        spinner(verifyButton, true, 'Verify');

        try {
          const number = mobile;
          if (verifiedPhone !== number) {
            const pending = confirmation;
            const code = otpInput.value.trim();
            const task = authQueue.catch(() => {}).then(async () => {
              if (request !== version) return;
              const result = await pending.confirm(code);
              if (request !== version || result.user.phoneNumber !== '+91' + number) {
                await auth.signOut();
                return;
              }
              verifiedPhone = number;
            });
            authQueue = task;
            await task;
          }
          if (request !== version) return;
          if (verifiedPhone !== number || auth.currentUser?.phoneNumber !== '+91' + number) throw new Error('Phone verification failed');

          const {
            data: profiles,
            error: checkError
          } = await db()
            .from('mithai_profiles')
            .select('mobile_number')
            .eq('mobile_number', mobile)
            .limit(1);

          if (checkError) throw checkError;

          if (request !== version) return;

          if (!profiles?.length) {

            const {
              error: insertError
            } = await db()
              .from('mithai_profiles')
              .insert({
                mobile_number: mobile,
                name
              });

            if (insertError) {
              throw insertError;
            }
          }

          if (request !== version) return;

          const session = {
            name,
            mobile_number: mobile,
            uid: auth.currentUser.uid,
            loggedInAt: new Date().toISOString()
          };

          localStorage.setItem(
            SESSION_KEY,
            JSON.stringify(session)
          );

          
const fromCheckout =
  window.foodnatiLoginFromCheckout === true;

window.foodnatiLoginFromCheckout = false;

closeLogin();

window.dispatchEvent(
  new CustomEvent(
    "mithaiDemoLoginSuccess",
    { detail: session }
  )
);

if (!fromCheckout) {
  // Normal login → Profile
  openProfile();
}

// Checkout login → stay on Checkout.
// User can slide again to place the order.


        } catch (error) {

          if (request !== version) return;

          console.error(
            'MITHAI profile save:',
            error
          );

          otpError.textContent =
            String(error?.code || '').includes('invalid-verification-code') ? 'Incorrect OTP. Please try again.' : 'Unable to verify or save login. Please try again.';

        } finally {

          if (request === version) {

            verifying = false;

            spinner(
              verifyButton,
              false,
              'Verify'
            );
          }
        }
      }
    );

    /* ==========================================
       ESCAPE KEY
    ========================================== */

    document.addEventListener(
      'keydown',
      event => {

        if (event.key !== 'Escape') return;

        if (overlay.classList.contains('is-open')) {

          loginBack();

        } else if (
          profilePage.classList.contains('is-open')
        ) {

          closeProfile();

        }
      }
    );

    /* ==========================================
       RESTORE EXISTING SESSION
       Do not automatically open Profile.
       Menu click → Direct Profile.
    ========================================== */

    readyAuth().then(() => {
      const savedUser = getUser();
      if (savedUser) {
        updateProfile(savedUser);
        window.dispatchEvent(new CustomEvent('mithaiDemoLoginSuccess', {detail:savedUser}));
      } else localStorage.removeItem(SESSION_KEY);
    }).catch(console.error);
  }

  /* ==========================================
     DOM READY
  ========================================== */

  if (document.readyState === 'loading') {

    document.addEventListener(
      'DOMContentLoaded',
      init,
      { once: true }
    );

  } else {

    init();
  }

})();
