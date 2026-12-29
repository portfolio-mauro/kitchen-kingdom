/*
 * Cookie consent (CookieConsent v3, self-hosted in assets/vendor/cookieconsent).
 *
 * Load this file in <head> BEFORE the Google Tag Manager snippet, without async/defer,
 * so Google Consent Mode defaults exist before GTM fires anything:
 *
 *   <link rel="stylesheet" href="assets/vendor/cookieconsent/cookieconsent.css">
 *   <script src="assets/vendor/cookieconsent/cookieconsent.umd.js" defer></script>
 *   <script src="consent.js"></script>                                   (most pages)
 *   <script src="consent.js" data-meta-pixel="PIXEL_ID"></script>        (pages that use the Meta Pixel)
 *
 * Categories:
 *   analytics → Google Analytics via GTM (Consent Mode: analytics_storage)
 *   marketing → Meta Pixel + Google ads signals (Consent Mode: ad_storage, ad_user_data, ad_personalization)
 *
 * Who must opt in:
 *   Visitors in the EU / EEA / UK / Switzerland (guessed from the browser's time zone), visitors
 *   sending Global Privacy Control, and anyone whose time zone can't be read. Everyone else gets
 *   tracking on by default and can switch it off in the banner or under "Cookie settings".
 *   Set STRICT_EVERYWHERE to true to make every visitor opt in.
 */
(function () {
    var STRICT_EVERYWHERE = false;

    var script = document.currentScript;
    var PIXEL_ID = script && script.getAttribute('data-meta-pixel');

    // ── Region guess ────────────────────────────────────────────────
    function needsOptIn() {
        if (STRICT_EVERYWHERE) return true;
        if (navigator.globalPrivacyControl) return true;
        var tz;
        try { tz = Intl.DateTimeFormat().resolvedOptions().timeZone; } catch (e) { }
        if (!tz) return true;
        return /^Europe\//.test(tz) ||
            /^Atlantic\/(Canary|Madeira|Azores|Reykjavik|Faroe)$/.test(tz) ||
            /^(Arctic\/Longyearbyen|Asia\/Nicosia|Asia\/Famagusta)$/.test(tz);
    }
    var OPT_IN = needsOptIn();

    // ── Google Consent Mode v2 defaults (runs before GTM) ──────────
    window.dataLayer = window.dataLayer || [];
    function gtag() { window.dataLayer.push(arguments); }

    // Choice saved on an earlier visit, read straight from the cookie so GTM starts with the right state
    function storedCategories() {
        var m = document.cookie.match(/(?:^|;)\s*cc_cookie=([^;]+)/);
        if (!m) return null;
        try { return JSON.parse(decodeURIComponent(m[1])).categories || null; } catch (e) { return null; }
    }

    function consentState(analytics, marketing) {
        var a = analytics ? 'granted' : 'denied';
        var m = marketing ? 'granted' : 'denied';
        return { analytics_storage: a, ad_storage: m, ad_user_data: m, ad_personalization: m };
    }

    var stored = storedCategories();
    var defaults = stored
        ? consentState(stored.indexOf('analytics') > -1, stored.indexOf('marketing') > -1)
        : consentState(!OPT_IN, !OPT_IN);
    defaults.functionality_storage = 'granted';
    defaults.security_storage = 'granted';
    if (!stored && OPT_IN) defaults.wait_for_update = 500;
    gtag('consent', 'default', defaults);
    gtag('set', 'ads_data_redaction', defaults.ad_storage === 'denied');

    // ── Meta Pixel: only loaded once marketing is allowed ──────────
    var pixelLoaded = false;
    var pixelAllowed = false;
    var pixelQueue = [];

    // Page code calls kkPixelTrack('Lead') etc. If marketing isn't allowed yet, the event waits and is
    // sent if the visitor accepts on this page; if they never accept, it's dropped.
    window.kkPixelTrack = function (name, params) {
        if (!PIXEL_ID) return;
        if (pixelLoaded && pixelAllowed) window.fbq('track', name, params || {});
        else pixelQueue.push([name, params || {}]);
    };

    function flushPixelQueue() {
        while (pixelQueue.length) {
            var e = pixelQueue.shift();
            window.fbq('track', e[0], e[1]);
        }
    }

    function setPixel(allowed) {
        if (!PIXEL_ID) return;
        pixelAllowed = allowed;
        if (!allowed) {
            if (window.fbq) window.fbq('consent', 'revoke');
            return;
        }
        if (pixelLoaded) { window.fbq('consent', 'grant'); flushPixelQueue(); return; }
        pixelLoaded = true;
        !function (f, b, e, v, n, t, s) {
            if (f.fbq) return; n = f.fbq = function () {
                n.callMethod ?
                    n.callMethod.apply(n, arguments) : n.queue.push(arguments)
            };
            if (!f._fbq) f._fbq = n; n.push = n; n.loaded = !0; n.version = '2.0';
            n.queue = []; t = b.createElement(e); t.async = !0;
            t.src = v; s = b.getElementsByTagName(e)[0];
            s.parentNode.insertBefore(t, s)
        }(window, document, 'script', 'https://connect.facebook.net/en_US/fbevents.js');
        window.fbq('consent', 'grant');
        window.fbq('init', PIXEL_ID);
        window.fbq('track', 'PageView');
        flushPixelQueue();
    }

    // ── Apply the current choice everywhere ────────────────────────
    var lastApplied = null;
    function apply() {
        var cc = window.CookieConsent;
        var analytics = cc.acceptedCategory('analytics');
        var marketing = cc.acceptedCategory('marketing');
        var key = analytics + '|' + marketing;
        if (key === lastApplied) return;
        lastApplied = key;

        var state = consentState(analytics, marketing);
        gtag('consent', 'update', state);
        gtag('set', 'ads_data_redaction', !marketing);
        window.dataLayer.push({
            event: 'cookie_consent_update',
            consent_analytics: analytics,
            consent_marketing: marketing
        });
        setPixel(marketing);
    }

    // ── Banner ─────────────────────────────────────────────────────
    function start() {
        if (!window.CookieConsent) return;
        document.documentElement.classList.add('cc--kk');

        window.CookieConsent.run({
            mode: OPT_IN ? 'opt-in' : 'opt-out',
            revision: 0,
            cookie: { name: 'cc_cookie', expiresAfterDays: 182 },

            guiOptions: {
                consentModal: { layout: 'box', position: 'bottom right', equalWeightButtons: true },
                preferencesModal: { layout: 'box', equalWeightButtons: true }
            },

            categories: {
                necessary: { enabled: true, readOnly: true },
                analytics: {
                    enabled: !OPT_IN,
                    autoClear: { cookies: [{ name: /^_ga/ }, { name: '_gid' }], reloadPage: true }
                },
                marketing: {
                    enabled: !OPT_IN,
                    autoClear: { cookies: [{ name: /^_fbp/ }, { name: /^_fbc/ }, { name: /^_gcl/ }], reloadPage: true }
                }
            },

            onFirstConsent: apply,
            onConsent: apply,
            onChange: apply,

            language: {
                default: 'en',
                translations: {
                    en: {
                        consentModal: {
                            title: 'Cookies, fresh out of the oven',
                            description: 'We use cookies to see what\'s working on this page and to show our ads to people who\'d love throwing dice at their friends. You choose what you\'re OK with, and you can change it any time under "Cookie settings".',
                            acceptAllBtn: 'Accept all',
                            acceptNecessaryBtn: 'Reject all',
                            showPreferencesBtn: 'Choose cookies'
                        },
                        preferencesModal: {
                            title: 'Cookie settings',
                            acceptAllBtn: 'Accept all',
                            acceptNecessaryBtn: 'Reject all',
                            savePreferencesBtn: 'Save my choices',
                            closeIconLabel: 'Close',
                            sections: [
                                {
                                    title: 'Strictly necessary',
                                    description: 'Keeps the site working and remembers your cookie choice. Always on.',
                                    linkedCategory: 'necessary'
                                },
                                {
                                    title: 'Analytics',
                                    description: 'Google Analytics shows us which parts of the page people read and click, so we can make it better.',
                                    linkedCategory: 'analytics'
                                },
                                {
                                    title: 'Marketing',
                                    description: 'The Meta (Facebook and Instagram) Pixel and Google ad signals let us measure our ads and show them to people who are likely to enjoy the game.',
                                    linkedCategory: 'marketing'
                                }
                            ]
                        }
                    }
                }
            }
        }).then(apply);
    }

    // The library is loaded with defer, so it's ready by DOMContentLoaded
    if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', start);
    else start();
})();
