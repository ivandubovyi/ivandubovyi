/* ------------------------------------------------------------------
   Open the Yard: the Christiana High School yard petition at /yard.

   Posts to the same Apps Script backend as the calendar and /petition,
   with petition: 'yard', so signatures land in their own YardPetition
   tab. The backend owns the real rules (what counts as a name, one
   signature per person, when the count is big enough to show); the
   checks here only exist to answer instantly.
------------------------------------------------------------------ */
(function () {
    "use strict";

    const el = (id) => document.getElementById(id);

    /* ---------- before / after slider ----------
       Turns itself on once yard/after.webp loads. Until then the page
       shows the yard as it is today. */
    (function compare() {
        const frame = el('compare');
        const after = el('afterImg');
        const range = el('compareRange');
        if (!frame || !after || !range) return;

        const tagAfter = el('afterTag');
        const tagNow = frame.querySelector('.tag-now, .yard-tag-now');
        const set = (v) => {
            frame.style.setProperty('--pos', v + '%');
            // each label shows only while its photo has room for it
            if (tagAfter) tagAfter.style.opacity = v >= 35 ? '1' : '0';
            if (tagNow) tagNow.style.opacity = v <= 75 ? '1' : '0';
        };
        const probe = new Image();
        probe.onload = function () {
            after.src = probe.src;
            after.alt = 'The same yard opened up: students at picnic tables under umbrellas, on benches and along a stone path';
            [after, range, el('afterTag'), el('compareHandle')].forEach((n) => { n.hidden = false; });
            el('photoCaption').textContent = 'Drag right to see the yard opened up, left to see it today.';
            set(range.value);
        };
        probe.src = after.dataset.src || 'after.webp';
        range.addEventListener('input', () => set(range.value));
    })();

    /* ---------- the sticky "Sign" bar on phones ---------- */
    (function jumpBar() {
        const jump = el('yardJump');
        const sheet = el('sign');
        if (!jump || !sheet || !('IntersectionObserver' in window)) return;
        new IntersectionObserver((entries) => {
            jump.classList.toggle('away', entries[0].isIntersecting);
        }, { threshold: 0.15 }).observe(sheet);
        jump.addEventListener('click', function (e) {
            e.preventDefault();
            sheet.scrollIntoView({ behavior: 'smooth', block: 'start' });
            const name = el('yardName');
            if (name) setTimeout(() => name.focus({ preventScroll: true }), 450);
        });
    })();

    /* ---------- the petition ---------- */
    const form = el('yardForm');
    if (!form) return;

    const API = ((window.CALENDAR_CONFIG || {}).API_URL || '').trim();
    const SIGNED_KEY = 'yard_petition_signed';
    const SHARE_URL = location.origin + '/yard';

    const nameInput = el('yardName');
    const line = el('yardLine');
    const roles = el('yardRoles');
    const errorBox = el('yardError');
    const submit = el('yardSubmit');
    const submitText = el('yardSubmitText');
    const doneView = el('yardDone');
    const doneTitle = el('yardDoneTitle');
    const countBox = el('yardCount');
    const countNum = el('yardCountNum');
    const countLabel = el('yardCountLabel');
    const shareBtn = el('yardShare');
    const shareText = el('yardShareText');
    const SHARE_LABEL = shareText ? shareText.textContent : '';

    const remember = (v) => { try { localStorage.setItem(SIGNED_KEY, v); } catch (e) { /* private mode */ } };
    const remembered = () => { try { return localStorage.getItem(SIGNED_KEY); } catch (e) { return null; } };
    const pickedRole = () => { const r = form.querySelector('input[name="role"]:checked'); return r ? r.value : ''; };

    function showError(message, where) {
        errorBox.textContent = message;
        errorBox.hidden = false;
        if (where === 'role') {
            roles.classList.add('has-error');
        } else {
            line.classList.add('has-error');
            nameInput.setAttribute('aria-invalid', 'true');
        }
    }
    function clearError() {
        errorBox.hidden = true;
        errorBox.textContent = '';
        line.classList.remove('has-error');
        roles.classList.remove('has-error');
        nameInput.removeAttribute('aria-invalid');
    }
    nameInput.addEventListener('input', clearError);
    roles.addEventListener('change', clearError);

    function showCount(count) {
        if (typeof count !== 'number' || !countBox) return;
        countNum.textContent = count.toLocaleString('en-US');
        countLabel.textContent = count === 1 ? 'signature so far' : 'signatures so far';
        countBox.hidden = false;
    }

    function tidyCase(name) {
        if (name !== name.toLowerCase() && name !== name.toUpperCase()) return name;
        return name.toLowerCase().replace(/(^|[\s'-])(\p{L})/gu,
            (m, lead, ch) => lead + ch.toUpperCase());
    }

    function showSigned(firstName) {
        doneTitle.textContent = firstName ? 'Signed, ' + tidyCase(firstName) : 'Signed';
        form.hidden = true;
        doneView.hidden = false;
    }

    const already = remembered();
    if (already) showSigned(already === '1' ? '' : already);

    /* The site and the backend deploy separately. A backend that answers
       cleanly with no petition in it is an older deployment, so the button
       waits instead of letting someone sign into "Unknown action." */
    let backendReady = true;
    function backendIsOlder() {
        backendReady = false;
        if (form.hidden) return;
        submit.disabled = true;
        submitText.textContent = 'Signing opens shortly';
        showError('Signing opens here shortly. Thanks for backing the yard.');
    }

    if (API) {
        fetch(API + (API.indexOf('?') === -1 ? '?' : '&') + 'action=petition&petition=yard',
              { method: 'GET', redirect: 'follow' })
            .then((r) => r.json())
            .then((out) => {
                // only a backend that knows this petition answers with id 'yard';
                // an older one would file the signature under the class petition
                if (out && out.petition && out.petition.id === 'yard') showCount(out.petition.count);
                else backendIsOlder();
            })
            .catch(() => { /* the form still works; only the number waits */ });
    }

    form.addEventListener('submit', function (e) {
        e.preventDefault();
        clearError();

        const role = pickedRole();
        if (!role) {
            showError('Please pick who you are: student, staff, parent, alum or community.', 'role');
            const first = form.querySelector('input[name="role"]');
            if (first) first.focus();
            return;
        }
        const typed = nameInput.value.replace(/\s+/g, ' ').trim();
        if (typed.split(' ').filter(Boolean).length < 2) {
            showError('Please add your first and last name.');
            nameInput.focus();
            return;
        }
        if (!API || !backendReady) {
            showError('Signing opens here shortly. Thanks for backing the yard.');
            return;
        }

        submit.disabled = true;
        submitText.textContent = 'Signing…';

        fetch(API, {
            method: 'POST',
            // text/plain keeps this a simple request, so the browser skips
            // the CORS preflight that Apps Script leaves unanswered
            headers: { 'Content-Type': 'text/plain;charset=utf-8' },
            body: JSON.stringify({
                action: 'petitionSign',
                petition: 'yard',
                name: typed,
                role: role,
                website: el('yardWebsite').value,
            }),
            redirect: 'follow',
        })
            .then((r) => r.json())
            .then((out) => {
                if (out && out.error) {
                    showError(out.error, /pick who you are/i.test(out.error) ? 'role' : 'name');
                    return;
                }
                const firstName = typed.split(' ')[0];
                remember(firstName || '1');
                showCount(out && out.count);
                showSigned(firstName);
                doneTitle.focus();
            })
            .catch(() => {
                showError('That signature stayed here. Please check your connection and try once more.');
            })
            .then(() => {
                submit.disabled = false;
                submitText.textContent = 'Sign the petition';
            });
    });

    if (shareBtn) {
        shareBtn.addEventListener('click', function () {
            const share = {
                title: 'Open the Yard at Christiana High School',
                text: 'I signed to open the Christiana High School yard for students. Add your name.',
                url: SHARE_URL,
            };
            if (navigator.share) {
                navigator.share(share).catch(() => { /* they closed the sheet */ });
                return;
            }
            const said = (word) => {
                shareText.textContent = word;
                setTimeout(() => { shareText.textContent = SHARE_LABEL; }, 2400);
            };
            if (navigator.clipboard && navigator.clipboard.writeText) {
                navigator.clipboard.writeText(SHARE_URL)
                    .then(() => said('Link copied'))
                    .catch(() => said(SHARE_URL));
                return;
            }
            said(SHARE_URL);
        });
    }
})();
