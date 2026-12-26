// ===== Sheets, dialogs and toasts: shared pieces (TrussSheets; UI-A16, UI-W8, UI-W10, UI-W13, UI-W22, UI-W23) =====
// Steps 10 and 2b (#217, #410, #411, #399). Kept beside pieces.js (same rules: CODE-F1 one global, pure builders,
// behaviour in mount functions, CSS scoped to #stage and installed once) so the open pieces PRs don't collide.
//   sheetHTML(P, o)   markup for a ☰ sheet or a dialog: a fixed HEADER (title and ✕), a MIDDLE that scrolls, a fixed BUTTON
//                     ROW (UI-W23). o = { id, kind: 'sheet'|'dialog', title, body (HTML the caller built and escaped),
//                     buttons: [{ label, act, main, cancel }] }. The main button names the action (UI-W13): never "OK".
//   modals(doc)       one manager per page: open(el, opener) / close(el, why) / top(). One sheet or dialog at a time
//                     (opening another closes the first, UI-A16). Esc closes the top one; a click on the dimmed backdrop
//                     closes it the same way and does nothing else on the page behind (UI-W22). A DIALOG holding typed
//                     values not applied yet (el.dataset.dirty, or o.isDirty(el) returning true) ignores the backdrop
//                     click and flashes its Cancel button once, so nothing typed is lost. Focus moves in on open, Tab
//                     stays inside, and focus goes back to the opener on close (WAI-ARIA APG dialog).
//   toasts(doc, o)    one toast at a time, bottom centre (UI-W10): show({ text, undo, ms }) -> { close() }. It fades after
//                     about 4 s (longer for long text), waits while the pointer or focus is on it (WCAG 2.2.1), and
//                     carries Undo when undo is given. role="status", so screen readers read it without moving focus; its
//                     box is in the page, empty, from the start (#914).
//   install(doc)      the CSS, once, in <style id="te-sheets">
(function (root) {
'use strict';

function fail(msg) { throw new Error('TrussSheets: ' + msg); }
// words from TrussStrings (src/strings.js), looked up when used, so load order doesn't matter
function mac() { try { return /Mac|iPhone|iPad/.test((root.navigator && (root.navigator.userAgentData && root.navigator.userAgentData.platform || root.navigator.platform)) || ''); } catch (e) { return false; } }
function t(key) { const T = root.TrussStrings || (typeof require === 'function' ? require('./strings.js') : null); if (!T) fail('TrussStrings is missing'); return T.t(key); }

function sheetHTML(P, o) {
  if (!P || !P.escH) fail('pass TrussPieces as the first argument');
  if (!o || !o.id || !o.title) fail('a sheet needs an id and a title');
  const kind = o.kind || 'sheet';
  if (kind !== 'sheet' && kind !== 'dialog') fail('kind is sheet or dialog');
  const esc = P.escH, id = esc(o.id), btns = Array.isArray(o.buttons) ? o.buttons : [];
  if (kind === 'dialog' && !btns.some(b => b.main)) fail('a dialog needs a main button that names its action (UI-W13)');
  for (const b of btns) {
    if (!b.label) fail('a button needs a label');
    if (b.main && /^\s*(ok|okay|yes|go|submit)\s*$/i.test(b.label)) fail('the main button names the action and its size, never "' + b.label + '" (UI-W13)');
  }
  const row = btns.map(b => P.buttonHTML({ label: b.label, act: b.act || (b.cancel ? 'cancel' : null) })
    .replace('<button ', `<button${b.main ? ' data-main' : ''}${b.cancel ? ' data-cancel' : ''} `)).join('');
  return `<dialog class="te-sheet" id="${id}" data-kind="${kind}" data-part="sheet" data-slot="bg" data-pc aria-labelledby="${id}-t">`
    + `<div class="te-sh-h" data-part="sheet-header"><h2 class="te-sh-t" id="${id}-t">${esc(o.title)}</h2>`
    + `<button type="button" class="te-sh-x" data-close aria-label="${esc(t('sheets.close.label'))}" title="${esc(t('sheets.close.title'))}">✕</button></div>`
    + `<div class="te-sh-m" data-part="sheet-middle" tabindex="-1">${o.body || ''}</div>`
    + (row ? `<div class="te-sh-b" data-part="sheet-buttons">${row}</div>` : '')
    + `</dialog>`;
}

const FOCUSABLE = 'button:not([disabled]),[href],input:not([disabled]),select:not([disabled]),textarea:not([disabled]),[tabindex]:not([tabindex="-1"])';

function modals(doc, opts) {
  doc = doc || document; opts = opts || {};
  const stack = [];
  const visible = el => [...el.querySelectorAll(FOCUSABLE)].filter(x => x.offsetParent !== null || x === doc.activeElement);
  const dirty = el => el.dataset.dirty != null || !!(opts.isDirty && opts.isDirty(el));
  function close(el, why) {
    const i = stack.findIndex(x => x.el === el); if (i < 0) return false;
    const [x] = stack.splice(i, 1);
    x.off.forEach(f => f());
    if (el.open) el.close();
    if (opts.onClose) opts.onClose(el, why || 'close');
    if (x.opener && x.opener.isConnected && typeof x.opener.focus === 'function') x.opener.focus();
    return true;
  }
  function flash(el) {
    const c = el.querySelector('[data-cancel]') || el.querySelector('.te-sh-x');
    if (!c) return; c.classList.remove('te-flash'); void c.offsetWidth; c.classList.add('te-flash');
    setTimeout(() => c.classList.remove('te-flash'), 700);
  }
  function open(el, opener) {
    if (!el || stack.some(x => x.el === el)) return;
    while (stack.length) close(stack[stack.length - 1].el, 'replaced');
    const on = (t, ev, fn) => { t.addEventListener(ev, fn); return () => t.removeEventListener(ev, fn); };
    const off = [
      // Esc: the dialog element's own cancel event; we close it ourselves so the opener gets focus back
      on(el, 'cancel', ev => { ev.preventDefault(); close(el, 'esc'); }),
      // the backdrop: a pointer-down whose point is outside the dialog's box (the ::backdrop reports the dialog as target)
      on(el, 'pointerdown', ev => {
        const r = el.getBoundingClientRect();
        const out = ev.clientX < r.left || ev.clientX > r.right || ev.clientY < r.top || ev.clientY > r.bottom;
        if (!out) return;
        ev.preventDefault(); ev.stopPropagation();
        if (el.dataset.kind === 'dialog' && dirty(el)) { flash(el); return; }
        close(el, 'backdrop');
      }),
      on(el, 'click', ev => {
        if (ev.target.closest('[data-close],[data-cancel]')) close(el, ev.target.closest('[data-cancel]') ? 'cancel' : 'close');
      }),
      // Tab stays inside (APG): wrap from the last focusable to the first and back
      on(el, 'keydown', ev => {
        if (ev.key !== 'Tab') return;
        const f = visible(el); if (!f.length) return;
        const first = f[0], last = f[f.length - 1];
        if (ev.shiftKey && doc.activeElement === first) { ev.preventDefault(); last.focus(); }
        else if (!ev.shiftKey && doc.activeElement === last) { ev.preventDefault(); first.focus(); }
      }),
      // focus is never hidden (UI-W23, WCAG 2.4.11): whatever gets focus in the middle is scrolled fully into view
      on(el, 'focusin', ev => { if (ev.target.closest('.te-sh-m') && ev.target.scrollIntoView) ev.target.scrollIntoView({ block: 'nearest' }); }),
    ];
    stack.push({ el, opener: opener || doc.activeElement, off });
    if (!el.open) el.showModal();
    // focus: the first field in the middle if there is one, else the main button, else the ✕ (APG dialog)
    const field = el.querySelector('.te-sh-m :is(input,select,textarea):not([disabled])');
    (field || el.querySelector('[data-main]') || el.querySelector('.te-sh-x')).focus();
  }
  return { open, close, flash, top() { return stack.length ? stack[stack.length - 1].el : null; } };
}

function toasts(doc, o) {
  doc = doc || document; o = o || {};
  let box = null, timer = null, cur = null, back = null;   // back: where focus was before it came into the toast
  function ensure() {
    if (box && box.isConnected) return box;
    box = doc.createElement('div');
    box.className = 'te-toast'; box.dataset.part = 'toast'; box.dataset.slot = 'disp'; box.setAttribute('data-pc', '');
    box.setAttribute('role', 'status'); box.setAttribute('aria-live', 'polite'); box.hidden = true;
    const host = o.host || doc.getElementById('stage') || doc.body;
    host.insertBefore(box, host.querySelector(':scope > .te-toast'));   // last in the host, but before an older box: the gallery's own stays the first one found (#914)
    const hold = () => { clearTimeout(timer); timer = null; };
    const resume = () => { if (cur && !box.matches(':hover') && !box.contains(doc.activeElement)) arm(cur.ms); };
    box.addEventListener('pointerenter', hold); box.addEventListener('pointerleave', resume);
    box.addEventListener('focusin', ev => { if (ev.relatedTarget && !box.contains(ev.relatedTarget)) back = ev.relatedTarget; hold(); }); box.addEventListener('focusout', ev => { if (!box.contains(ev.relatedTarget)) resume(); });
    box.addEventListener('click', ev => {
      if (!ev.target.closest('[data-undo]') || !cur) return;
      const fn = cur.undo; hide(); if (fn) fn();
    });
    return box;
  }
  // Ctrl+Z / ⌘Z runs the toast's Undo while it is up (QA's MUST A, TE-B-502: the toast is last in the Tab order and fades).
  // Not while focus is in a text field: there the browser's own undo stays (QA's rule).
  // Outside a text field the undo and redo keys (Ctrl+Z / ⌘Z, Ctrl+Shift+Z / ⌘⇧Z, Ctrl+Y) never reach the browser's own
  // text undo, which would move focus into the last typed box and replay its text with no recompute (#739, RMA-78):
  // with no toast up they do nothing; there is no app undo history beyond the toast.
  const editable = el => !!el && (el.isContentEditable || el.tagName === 'TEXTAREA' || (el.tagName === 'INPUT' && !/^(button|checkbox|radio|range|color|file|submit|reset|image)$/i.test(el.type)));
  const keyUndo = ev => {
    if (ev.altKey || !(ev.ctrlKey || ev.metaKey)) return;
    const k = String(ev.key).toLowerCase();
    if (k !== 'z' && !(k === 'y' && ev.ctrlKey && !ev.metaKey)) return;
    if (editable(doc.activeElement)) return;
    ev.preventDefault();
    if (k !== 'z' || ev.shiftKey || !cur || !cur.undo || !box || box.hidden) return;
    const fn = cur.undo; hide(); fn();
  };
  doc.addEventListener('keydown', keyUndo);
  // Inside a text field the browser's undo is page-wide: in a box with nothing of its own to undo, Ctrl+Z would move focus
  // into another box and rewrite it (#739's variant, RMA-79). A history step (historyUndo / historyRedo) whose target isn't
  // the focused field is cancelled; one on the focused field's own typing goes through (TE-B-502 MUST A). The focused
  // field at beforeinput is still the one that had focus when the key went down (measured, Chromium; PR note).
  const ownHistory = ev => {
    if (!/^history(Undo|Redo)$/.test(ev.inputType) || ev.target === doc.activeElement) return;
    if (ev.cancelable) ev.preventDefault();
  };
  doc.addEventListener('beforeinput', ownHistory, true);
  function arm(ms) { clearTimeout(timer); timer = setTimeout(hide, ms); }
  // closing a toast that holds focus (Undo by keyboard) puts focus back where it was, never on the page (WCAG 2.4.3)
  function giveBack(had) { const to = back; back = null; if (had && to && to.isConnected && !box.contains(to)) to.focus(); }
  function hide() { clearTimeout(timer); timer = null; cur = null; if (box) { const had = box.contains(doc.activeElement); box.hidden = true; box.textContent = ''; giveBack(had); } }
  function show(m) {
    if (!m || !m.text) throw new Error('TrussSheets: a toast needs text');
    const b = ensure(), had = b.contains(doc.activeElement);
    const ms = m.ms || Math.max(4000, String(m.text).length * 70);
    cur = { undo: typeof m.undo === 'function' ? m.undo : null, ms };
    b.textContent = '';
    const s = doc.createElement('span'); s.className = 'te-toast-t'; s.textContent = m.text; b.appendChild(s);
    if (cur.undo) {
      const u = doc.createElement('button'); u.type = 'button'; u.className = 'te-toast-u'; u.dataset.undo = '';
      u.textContent = t('toast.button.undo');
      const k = doc.createElement('kbd'); k.className = 'te-toast-k'; k.textContent = t(mac() ? 'toast.key.undoMac' : 'toast.key.undo'); u.append(' ', k);
      u.setAttribute('aria-keyshortcuts', 'Control+Z Meta+Z'); b.appendChild(u);
    }
    // a toast that replaces one the pointer rests on, or one holding focus, keeps waiting (UI-W10, WCAG 2.2.1; QA TE-B-949):
    // no new pointerenter/focusin comes for it, so arm only when neither holds the box (resume()'s test); else pointerleave/focusout arm it
    b.hidden = false; if (!b.matches(':hover') && !b.contains(doc.activeElement)) arm(ms); else { clearTimeout(timer); timer = null; }
    if (had) giveBack(true);           // a new toast replaced the one that held focus
    return { close: hide };
  }
  ensure();   // from the start, not with the first message (#914)
  return { show, hide, get el() { return box; }, destroy() { doc.removeEventListener('keydown', keyUndo); doc.removeEventListener('beforeinput', ownHistory, true); hide(); } };
}

// The look, Wireframe values from --te-* tokens (themes win: their rules are more specific). Text 13 px or more.
// Focus rings read ART-K17 --te-focus (amber accent only until a theme sets it; Graphics TE-B-411), except on the toast:
// it sits on --te-strong, so its ring is --te-on-strong (ART-S5 1.0.7, the ring takes its ground's colour; QA TE-B-502 MUST B).
// Only its COLOUR is pinned, with !important, because a theme's catch-all 'button:focus-visible{outline:… !important}' (Notebook)
// would otherwise paint the ring in the toast's own colour, 1.00:1 (QA TE-B-510b). The theme still sets its style and width. The Cancel flash stays
// amber: a moment of attention, not the focus mark. The toast has a 1 px line edge so it doesn't sink into a dark page.
// With no message the box keeps its hidden attribute (what the app asks to know if a toast is up) but stays rendered, 0 x 0 with nothing
// to see or press, so a screen reader already knows the status when its words come (#914, WCAG 4.1.3); !important: ui.html's [hidden] has it.
const CSS = `
#stage dialog.te-sheet{padding:0;border:1px solid var(--te-line);border-radius:6px;background:var(--te-panel);color:var(--te-ink);
  width:min(560px,calc(100vw - 32px));max-height:calc(100vh - 32px);display:flex;flex-direction:column;overflow:auto;font:400 14px var(--te-font-ui)}
#stage dialog.te-sheet:not([open]){display:none}
#stage dialog.te-sheet::backdrop{background:rgba(0,0,0,.35)}
#stage .te-sh-h{position:sticky;top:0;z-index:1;display:flex;align-items:center;gap:8px;padding:10px 12px;border-bottom:1px solid var(--te-line);background:var(--te-panel)}
#stage .te-sh-t{flex:1;margin:0;font:700 16px var(--te-font-head);color:var(--te-ink)}
#stage .te-sh-x{font:400 16px var(--te-font-ui);min-width:32px;min-height:32px;border:1px solid var(--te-ctl-line);border-radius:4px;background:var(--te-ctl-bg);color:var(--te-ink);cursor:pointer}
#stage .te-sh-m{flex:1 1 auto;min-height:72px;overflow:auto;padding:12px;scroll-padding:12px}
#stage .te-sh-b{position:sticky;bottom:0;z-index:1;display:flex;flex-wrap:wrap;justify-content:flex-end;gap:8px;padding:10px 12px;border-top:1px solid var(--te-line);background:var(--te-panel)}
#stage .te-sh-b [data-main]{font-weight:700}
#stage :where(dialog.te-sheet) :is(button,input,select,textarea,[tabindex]):focus-visible{outline:3px solid var(--te-focus, var(--te-accent));outline-offset:2px}
#stage .te-flash{animation:te-flash .6s ease-out 1}
@keyframes te-flash{0%,100%{box-shadow:none}30%{box-shadow:0 0 0 4px var(--te-accent)}}
@media (prefers-reduced-motion: reduce){#stage .te-flash{animation:none;outline:3px solid var(--te-focus, var(--te-accent))}}
#stage .te-toast{position:fixed;left:50%;bottom:var(--te-toast-bottom,72px);transform:translateX(-50%);z-index:900;max-width:min(560px,calc(100vw - 32px));
  display:flex;align-items:center;gap:12px;padding:8px 12px;border-radius:6px;background:var(--te-strong);color:var(--te-on-strong);font:400 14px var(--te-font-ui);box-shadow:0 2px 8px rgba(0,0,0,.25);border:1px solid var(--te-line)}
#stage .te-toast[hidden]{display:flex !important;opacity:0;padding:0;border:0;box-shadow:none;pointer-events:none}
#stage .te-toast-u{font:700 14px var(--te-font-ui);color:var(--te-on-strong);background:transparent;border:1px solid var(--te-on-strong);border-radius:4px;padding:2px 10px;cursor:pointer}
#stage .te-toast-u:focus-visible{outline:3px solid var(--te-on-strong);outline-offset:2px}
#stage .te-toast > .te-toast-u:focus-visible{outline-color:var(--te-on-strong) !important}
#stage .te-toast-k{font:400 13px var(--te-font-ui);color:inherit;margin-left:2px}`;

function install(doc) {
  if (!doc || doc.getElementById('te-sheets')) return false;
  const st = doc.createElement('style'); st.id = 'te-sheets'; st.textContent = CSS; doc.head.appendChild(st); return true;
}

const api = { VERSION: '0.1.3', sheetHTML, modals, toasts, CSS, install };
if (typeof module !== 'undefined' && module.exports) module.exports = api; else root.TrussSheets = api;
})(typeof window !== 'undefined' ? window : globalThis);
