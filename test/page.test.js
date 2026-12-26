// SPDX-License-Identifier: Apache-2.0
/* The page under jsdom with a scripted Cockpit (test/page.js): what it shows on a fresh server
 * and on a set-up one, in English and German; that data from the server stays text; every change
 * goes through the dialog with the right fixed verb; the token goes on standard input only; the
 * menu icon; the summary without administrative access; the Cockpit tab with the editor of
 * Cockpit's menu (the draft, the dialog, the plan of `menu apply` on standard input).
 * Run with: node test/page.test.js (jsdom from test/node_modules or NODE_PATH) */
"use strict";
const assert = require("assert");
const P = require("./page.js");
const { boot, settle, text, fresh, ready, HELPER, TOKEN, EVIL } = P;

let passed = 0;
const tests = [];
function t(name, fn) { tests.push([name, fn]); }

async function open(opts) {
    const page = boot(opts);
    await settle();
    return page;
}
function click(page, id) {
    const el = page.d.getElementById(id);
    assert.ok(el, "no element #" + id);
    el.dispatchEvent(new page.w.MouseEvent("click", { bubbles: true }));
}
// Arrays made by the page belong to the window's realm; JSON makes them plain for deepStrictEqual.
const plain = (v) => JSON.parse(JSON.stringify(v));
function helperCalls(page) {
    return plain(page.calls.spawn.filter((c) => c.argv[0] === HELPER).map((c) => [c.argv.slice(1).join(" "), c.opts.superuser]));
}
function changes(page) {
    return plain(page.calls.spawn.filter((c) => c.opts.superuser === "require").map((c) => c.argv.slice(1)));
}

t("a fresh server: nothing set up, the way to set it up", async () => {
    const page = await open({ view: fresh() });
    const d = page.d;
    assert.deepStrictEqual(helperCalls(page), [["show", "try"]]);
    assert.ok(text(d.getElementById("hs-overview")).includes("No channel is set up yet."));
    assert.ok(d.getElementById("hs-timer-on").disabled, "the timer needs a channel first");
    assert.ok(text(d.getElementById("hs-overview")).includes("Set up a channel or a watchdog first."));
    assert.ok(d.getElementById("hs-ntfy-set"));
    assert.ok(d.getElementById("hs-mail-set"));
    assert.ok(text(d.getElementById("hs-mail")).includes("No mail server accepts mail on localhost:25"));
    assert.ok(text(d.getElementById("hs-addons")).includes("Not read yet"));
    assert.ok(d.getElementById("hs-loading").hidden);
    assert.strictEqual(d.getElementById("hs-meta").textContent, "Not run yet");
    assert.ok(!d.getElementById("hs-tabs").hidden, "two tabs: the bar shows");
    assert.ok(d.getElementById("hs-tab-cockpit").hidden);
    assert.strictEqual(d.getElementById("hs-tab-cockpit").textContent, "", "the menu is read once its tab opens");
    assert.strictEqual(d.getElementById("hs-sig-version").textContent, "Host Settings 0.4.1");
});

t("a set-up server: channels, timer, last run and message, the check, the commands", async () => {
    const page = await open();
    const d = page.d;
    const ov = text(d.getElementById("hs-overview"));
    assert.ok(ov.includes("Messages about the add-ons of this server go to ntfy and e-mail"), ov);
    assert.ok(ov.includes("Every 5 minutes, next at"), ov);
    assert.ok(ov.includes("5 minutes ago: 3 add-ons read"), ov);
    assert.ok(ov.includes("35 minutes ago: server: Cron Jobs, Failed runs"), ov);
    assert.ok(ov.includes("ntfy: accepted") && ov.includes("e-mail: accepted"), ov);
    assert.ok(ov.includes("Whether someone read it, neither Host Settings nor the watchdog can tell."), ov);
    const ntfy = text(d.getElementById("hs-ntfy"));
    ["https://ntfy.example.com", "cockpit-server", "Set (readable by root only)", "Closed", "Last check",
     "Test message with the token", "The token may write to the topic and nothing more."].forEach((s) => assert.ok(ntfy.includes(s), s));
    const commands = d.getElementById("hs-commands").textContent;
    assert.strictEqual(commands, "ntfy user add cockpit-server\nntfy access cockpit-server cockpit-server write-only\n" +
        "ntfy token add --label=\"Host Settings server\" cockpit-server");
    assert.ok(ntfy.includes("ntfy access READER 'cockpit-*' read-only"), "one pattern for every server's topic");
    assert.ok(ntfy.includes("auth-default-access: deny-all"));
    const docs = d.querySelector("#hs-ntfy a[href]");
    assert.strictEqual(docs.getAttribute("href"), "https://docs.ntfy.sh/install/");
    assert.strictEqual(docs.getAttribute("rel"), "noopener noreferrer");
    const mail = text(d.getElementById("hs-mail"));
    assert.ok(mail.includes("A mail server accepts mail on localhost:25.") && mail.includes("ops@example.com"), mail);
    assert.ok(mail.includes("Test message handed over"), mail);
    assert.ok(mail.includes("Channel state Working Accepted the last message on"), mail);
    assert.ok(ntfy.includes("Channel state Working Accepted the last message on"), ntfy);
    const addons = text(d.getElementById("hs-addons"));
    assert.ok(addons.includes("Cron Jobs") && addons.includes("Failed runs (2)"), addons);
    assert.ok(addons.includes("Status not readable: the answer is not JSON"), addons);
    assert.ok(addons.includes("Out of date Old"), addons);
    assert.ok(!addons.includes("cron "), "OK items are not listed");
    assert.strictEqual(d.getElementById("hs-meta").textContent, "Last run 5 minutes ago");
});

t("data from the server stays text", async () => {
    const page = await open();
    const d = page.d;
    assert.strictEqual(d.querySelectorAll("#hs-addons img").length, 0);
    assert.ok(text(d.getElementById("hs-addons")).includes(EVIL));
    assert.strictEqual(page.w.__pwned, undefined);
    const summary = await open({ admin: false });
    assert.strictEqual(summary.d.querySelectorAll("img").length, 0);
    assert.ok(text(summary.d.getElementById("hs-summary")).includes(EVIL));
});

t("the check is shown only for the server and topic set now", async () => {
    const view = ready();
    view.config.ntfy_topic = "other";
    const page = await open({ view });
    assert.ok(!text(page.d.getElementById("hs-ntfy")).includes("Last check"));
});

t("an open topic and a message that did not go out are warnings", async () => {
    const view = ready();
    view.last.access = { state: "warning", anon_read: "warning", anon_write: "ok", target: "https://ntfy.example.com/cockpit-server" };
    let page = await open({ view });
    assert.ok(text(page.d.getElementById("hs-overview")).includes("the ntfy topic is open to anyone without a login"));
    assert.ok(text(page.d.querySelector("#hs-ntfy .az-card__header")).includes("Topic open"));
    const failed = ready();
    failed.last.delivery.results.ntfy = { ok: false, code: 403, reason: "rejected" };
    failed.channels.ntfy = { state: "failed", since: "2026-10-19T18:30:00Z", at: "2026-10-19T18:30:00Z", via: "run", reason: "rejected" };
    page = await open({ view: failed });
    const ov = text(page.d.getElementById("hs-overview"));
    assert.ok(ov.includes("ntfy: refused (token or rights)"), ov);
    assert.ok(ov.includes("Failing since a message or a test did not go through: ntfy; see below."), ov);
    assert.strictEqual(page.d.querySelector("#hs-overview .az-card__header .az-label").dataset.state, "warning");
    assert.ok(text(page.d.getElementById("hs-ntfy")).includes("Channel state Failing Since"), "the channel says so itself");
});

t("each channel on its own: failing until it accepts again, unknown never shown as tested", async () => {
    // The last message reached both, but e-mail failed in a test since: the overview follows the
    // channels, not the last message.
    const view = ready();
    view.channels.mail = { state: "failed", since: "2026-10-19T18:40:00Z", at: "2026-10-19T18:50:00Z", via: "test", reason: "no-mta" };
    view.channels.ntfy = { state: "unknown" };
    let page = await open({ view });
    const ov = text(page.d.getElementById("hs-overview"));
    assert.ok(ov.includes("Failing since a message or a test did not go through: e-mail;"), ov);
    assert.ok(ov.includes("e-mail: accepted"), "the last message as it was");
    const mail = text(page.d.getElementById("hs-mail"));
    assert.ok(mail.includes("Failing Since") && mail.includes("no mail server on localhost:25") &&
              mail.includes("Runs with nothing to send do not end this"), mail);
    const ntfy = text(page.d.getElementById("hs-ntfy"));
    assert.ok(ntfy.includes("Not confirmed It has not accepted a message or a test with these settings yet."), ntfy);
    assert.ok(!ntfy.includes("Working"), "unknown is not shown as working");
    // Recovered by a test: named once with the failure it ended.
    const back = ready();
    back.channels.mail = { state: "ok", at: "2026-10-19T19:00:00Z", via: "test", recovered: { since: "2026-10-19T18:40:00Z", reason: "no-mta" } };
    page = await open({ view: back });
    const again = text(page.d.getElementById("hs-mail"));
    assert.ok(again.includes("Accepted the test message on") && again.includes("after failing since"), again);
    assert.strictEqual(page.d.querySelector("#hs-overview .az-card__header .az-label").dataset.state, "ok");
    // The last test message to another address is not shown for the address set now.
    const moved = ready({ config: Object.assign({}, ready().config, { mail_to: "other@example.com" }) });
    page = await open({ view: moved });
    assert.ok(!text(page.d.getElementById("hs-mail")).includes("Test message handed over"));
    // German.
    page = await open({ view, language: "de" });
    assert.ok(text(page.d.getElementById("hs-mail")).includes("Zustand des Kanals Gestört Seit"));
    assert.ok(text(page.d.getElementById("hs-overview")).includes("Ob jemand sie gelesen hat, können weder Host Settings noch der Wächter feststellen."));
});

t("a test that ends a failure says so; one whose settings changed meanwhile counts for nothing", async () => {
    const view = ready();
    view.channels.mail = { state: "failed", since: "2026-10-19T18:40:00Z", at: "2026-10-19T18:50:00Z", via: "run", reason: "no-mta" };
    const cases = [
        [{ at: "2026-10-19T19:05:00Z", channel: "mail", target: "ops@example.com", result: { ok: true, code: null, reason: "sent" },
           health: "ok", recovered: true }, "The channel works again: its failure has ended."],
        [{ at: "2026-10-19T19:05:00Z", channel: "mail", target: "ops@example.com", result: { ok: true, code: null, reason: "sent" },
           health: "failed" }, "the channel still counts as failing."],
    ];
    for (const [result, want] of cases) {
        const page = await open({ view, onSpawn: (verb) => (verb === "test mail"
            ? P.proc("", { chunks: ["Handing a test message to the local MTA\nRESULT " + JSON.stringify(result) + "\n"] }) : null) });
        click(page, "hs-mail-test");
        click(page, "hs-dialog-confirm");
        await settle();
        const outcome = text(page.d.getElementById("hs-dialog-outcome"));
        assert.ok(outcome.includes("The mail server took the test message.") && outcome.includes(want), outcome);
    }
});

t("set up ntfy: the dialog checks first, then calls set ntfy", async () => {
    const page = await open({ view: fresh() });
    const d = page.d;
    click(page, "hs-ntfy-set");
    assert.ok(d.getElementById("hs-dialog").hasAttribute("open"));
    assert.strictEqual(d.getElementById("hs-f-topic").value, "cockpit-server", "the topic from the host name");
    d.getElementById("hs-f-url").value = "https://user:pw@ntfy.example.com";
    click(page, "hs-dialog-confirm");
    await settle();
    assert.ok(!d.getElementById("hs-dialog-error").hidden);
    assert.deepStrictEqual(changes(page), [], "nothing runs with a bad address");
    d.getElementById("hs-f-url").value = "https://ntfy.example.com/";
    click(page, "hs-dialog-confirm");
    await settle();
    assert.deepStrictEqual(changes(page), [["set", "ntfy", "https://ntfy.example.com", "cockpit-server"]]);
    assert.strictEqual(d.getElementById("hs-dialog-result").textContent, "Done.");
    assert.strictEqual(d.getElementById("hs-dialog-cancel").textContent, "Close");
    assert.deepStrictEqual(helperCalls(page).filter(([v]) => v === "show").length, 2, "loaded again after the change");
});

t("the token goes on standard input, never in an argument", async () => {
    const page = await open();
    const d = page.d;
    click(page, "hs-token-set");
    const field = d.getElementById("hs-f-token");
    assert.strictEqual(field.getAttribute("type"), "password");
    field.value = "two words";
    click(page, "hs-dialog-confirm");
    await settle();
    assert.deepStrictEqual(changes(page), []);
    field.value = TOKEN;
    click(page, "hs-dialog-confirm");
    await settle();
    assert.deepStrictEqual(changes(page), [["token", "set"]]);
    assert.deepStrictEqual(page.calls.inputs, [TOKEN + "\n"]);
    assert.ok(!JSON.stringify(page.calls.spawn).includes(TOKEN));
    assert.strictEqual(field.value, "", "cleared once sent");
    assert.ok(!d.body.textContent.includes(TOKEN));
});

t("check connection: the outcome from the RESULT line, not in the log", async () => {
    const result = { at: P.NOW, channel: "ntfy", target: "https://ntfy.example.com/cockpit-server", steps: [
        { id: "reach", result: "ok", code: 200, reason: "answered" },
        { id: "anon-write", result: "warning", code: 200, reason: "writable" },
        { id: "token", result: "info", code: 200, reason: "can-read" }] };
    const page = await open({
        onSpawn: (verb) => (verb === "check ntfy"
            ? P.proc("", { chunks: ["Checking the connection to the ntfy server …\nRESULT " + JSON.stringify(result) + "\n"] }) : null),
    });
    const d = page.d;
    click(page, "hs-ntfy-check");
    assert.ok(text(d.getElementById("hs-dialog-desc")).includes("that try arrives there as a warning"));
    click(page, "hs-dialog-confirm");
    await settle();
    assert.deepStrictEqual(changes(page), [["check", "ntfy"]]);
    assert.ok(!d.getElementById("hs-dialog-log").textContent.includes("RESULT"));
    const outcome = text(d.getElementById("hs-dialog-outcome"));
    assert.ok(outcome.includes("Open: anyone who knows the topic can send messages to it"), outcome);
    assert.ok(outcome.includes("The token may read the topic as well"), outcome);
});

t("every button calls its fixed verb", async () => {
    const want = {
        "hs-ntfy-remove": ["unset", "ntfy"], "hs-token-remove": ["token", "remove"], "hs-mail-remove": ["unset", "mail"],
        "hs-mail-test": ["test", "mail"], "hs-timer-off": ["remove", "timer"], "hs-run": ["run"],
    };
    for (const [id, argv] of Object.entries(want)) {
        const page = await open();
        click(page, id);
        click(page, "hs-dialog-confirm");
        await settle();
        assert.deepStrictEqual(changes(page), [argv], id);
        assert.ok(page.calls.spawn.filter((c) => c.opts.superuser === "require").every((c) => c.opts.err === "out"));
    }
    const off = await open({ view: ready({ timer: "inactive" }) });
    click(off, "hs-timer-on");
    click(off, "hs-dialog-confirm");
    await settle();
    assert.deepStrictEqual(changes(off), [["install", "timer"]]);
    const lang = await open();
    click(lang, "hs-lang");
    lang.d.getElementById("hs-f-lang").value = "de";
    click(lang, "hs-dialog-confirm");
    await settle();
    assert.deepStrictEqual(changes(lang), [["set", "language", "de"]]);
    const mail = await open({ view: fresh() });
    click(mail, "hs-mail-set");
    mail.d.getElementById("hs-f-to").value = "not an address";
    click(mail, "hs-dialog-confirm");
    mail.d.getElementById("hs-f-to").value = "ops@example.com";
    click(mail, "hs-dialog-confirm");
    await settle();
    assert.deepStrictEqual(changes(mail), [["set", "mail", "ops@example.com"]]);
});

t("a failing change says why", async () => {
    const page = await open({ onSpawn: (verb) => (verb === "run" ? P.proc("", { fail: { exit_status: 75 } }) : null) });
    click(page, "hs-run");
    click(page, "hs-dialog-confirm");
    await settle();
    assert.ok(page.d.getElementById("hs-dialog-result").textContent.startsWith("Busy"));
    const denied = await open({ onSpawn: (verb) => (verb === "run" ? P.proc("", { fail: { problem: "access-denied" } }) : null) });
    click(denied, "hs-run");
    click(denied, "hs-dialog-confirm");
    await settle();
    assert.strictEqual(denied.d.getElementById("hs-dialog-result").textContent, "Administrative access is needed for this.");
});

t("without administrative access: the summary", async () => {
    const page = await open({ admin: false });
    const d = page.d;
    assert.deepStrictEqual(helperCalls(page), [["show", "try"], ["status --lang en", "try"]]);
    assert.ok(!d.getElementById("hs-summary").hidden);
    // Both tabs: the summary is the Notifications tab.
    assert.ok(!d.getElementById("hs-tabs").hidden);
    assert.ok(!d.getElementById("hs-tab-notifications").hidden);
    assert.ok(d.getElementById("hs-tab-notifications").contains(d.getElementById("hs-summary")));
    assert.ok(d.getElementById("hs-tab-cockpit").hidden);
    assert.ok(text(d.getElementById("hs-status")).includes("Shown without administrative access"));
    assert.ok(text(d.getElementById("hs-summary")).includes("Needs attention: E-mail."));
});

t("German", async () => {
    const page = await open({ language: "de" });
    const d = page.d;
    assert.strictEqual(d.documentElement.lang, "de");
    assert.strictEqual(d.getElementById("hs-refresh").textContent.trim(), "Aktualisieren");
    const ov = text(d.getElementById("hs-overview"));
    assert.ok(ov.includes("Nachrichten über die Add-ons dieses Servers gehen an ntfy und E-Mail"), ov);
    assert.ok(text(d.getElementById("hs-ntfy")).includes("ntfy access LESER 'cockpit-*' read-only"));
    assert.ok(text(d.getElementById("hs-addons")).includes("Status nicht lesbar: die Antwort ist kein JSON"));
    const sum = await open({ admin: false, language: "de" });
    assert.deepStrictEqual(helperCalls(sum).slice(-1), [["status --lang de", "try"]]);
    assert.ok(sum.calls.spawn.every((c) => c.opts.environ.includes("HOST_SETTINGS_LANG=de")));
});

t("bad lines of the settings file and missing units are named", async () => {
    const page = await open({ view: ready({ bad_lines: [3, 7], timer: "missing" }) });
    const st = text(page.d.getElementById("hs-status"));
    assert.ok(st.includes("Lines 3, 7 of /etc/cockpit-host-settings/notify.conf could not be read"), st);
    assert.ok(st.includes("cockpit-host-settings-notify.timer was not found"), st);
    assert.ok(page.d.getElementById("hs-run").disabled);
});

t("the menu icon: hidden at first, the summary of status.json, nothing from the helper", async () => {
    const status = JSON.stringify(Object.assign(P.statusDoc("en"), { i18n: { de: { summary: "Braucht Aufmerksamkeit." } } }));
    const page = boot({ hidden: true, statusFile: status });
    await settle();
    assert.deepStrictEqual(page.calls.spawn, [], "nothing runs while hidden");
    assert.deepStrictEqual(page.calls.notes, [["notify", { page_status: { type: "warning", title: "Needs attention: E-mail." } }]]);
    page.hint(false);
    await settle();
    assert.deepStrictEqual(helperCalls(page), [["show", "try"]]);
    const de = boot({ hidden: true, language: "de", statusFile: status });
    await settle();
    assert.strictEqual(de.calls.notes[0][1].page_status.title, "Braucht Aufmerksamkeit.");
    const ms = de.w.HostSettingsMenuStatus;
    const old = ms.statusOf(JSON.parse(status), Date.parse("2026-10-19T20:00:00Z"));
    assert.strictEqual(old.type, "warning");
    assert.ok(old.title.includes("veraltet"));
    const okDoc = Object.assign(P.statusDoc("en"), { state: "ok", items: [{ id: "run", state: "ok", title: "x", checked_at: "2026-10-19T19:00:00Z", stale_after: 900 }] });
    assert.strictEqual(ms.statusOf(okDoc, Date.parse("2026-10-19T19:01:00Z")), null, "OK: no icon");
    assert.strictEqual(ms.statusOf(okDoc, Date.parse("2026-10-19T19:30:00Z")).type, "warning", "out of date: a warning");
    assert.strictEqual(ms.statusOf({ schema: 2, items: [] }, 0), null);
});

t("a link to the tab follows the location", async () => {
    const page = await open({ location: ["notifications"] });
    assert.ok(!page.d.getElementById("hs-tab-notifications").hidden);
});

// ---------- the target profile ----------

function withProfile(extra) {
    const view = ready(extra);
    view.profile = P.webProfile();
    view.last.coverage = P.COVERAGE;
    return view;
}

t("the target profile: roles, what is expected and why, its coverage, the checks left out", async () => {
    const page = await open({ view: withProfile() });
    const d = page.d;
    const card = d.getElementById("hs-profile");
    assert.ok(card, "a section on the Notifications tab");
    assert.ok(d.getElementById("hs-tab-notifications").contains(card));
    const all = text(card);
    ["Target profile", "Roles web", "Expected", "Every server", "Role web", "Added here", "Security Monitor: exposure",
     "Image Update Monitor", "Not installed", "Failed", "Container hardening", "Left out on purpose", "network data off on purpose",
     "Until 31 Dec 2026", "CrowdSec instead", "Ended on 1 Oct 2026, counts again"].forEach((s) => assert.ok(all.includes(s), s + " in: " + all));
    assert.strictEqual(card.querySelector(".az-card__header .az-label").dataset.state, "warning");
    assert.ok(text(card.querySelector(".az-card__header")).includes("2 gaps"), "security failed, image-updates not installed");
    // only the extra expectation can be removed here; every skip can
    assert.deepStrictEqual(plain([...card.querySelectorAll("[data-action]")].map((b) => [b.dataset.action, b.dataset.value])),
        [["expect-remove", "security/exposure"], ["skip-remove", "update-gaps/cve"], ["skip-remove", "security/fail2ban"]]);
    ["hs-profile-roles", "hs-profile-expect-add", "hs-profile-skip-add", "hs-profile-remove"].forEach((id) => assert.ok(d.getElementById(id), id));
    // before the notifier ran with the profile, nothing is claimed about its coverage
    const early = withProfile();
    early.last.coverage = null;
    const before = await open({ view: early });
    assert.ok(text(before.d.getElementById("hs-profile")).includes("Not read yet"));
    assert.strictEqual(before.d.querySelector("#hs-profile .az-card__header .az-label").dataset.state, "ok");
    // German
    const de = await open({ view: withProfile(), language: "de" });
    const deText = text(de.d.getElementById("hs-profile"));
    ["Sollprofil", "Jeder Server", "Hier hinzugefügt", "Nicht installiert", "Bewusst ausgelassen", "Endete am"].forEach((s) =>
        assert.ok(deText.includes(s), s + " in: " + deText));
});

t("the target profile: a check the add-on does not report says so, a check's own reason shows as text", async () => {
    // security/exposure named in the profile, not reported by the Security Monitor (last.coverage
    // as hsnotify.profile_coverage() writes it)
    const unreported = withProfile();
    unreported.last.coverage = P.COVERAGE.map((r) => (r.id === "security/exposure" ? Object.assign({}, r, { coverage: "unsupported", not_reported: true })
        : r.id === "security" ? Object.assign({}, r, { coverage: "unsupported", gaps: [{ id: "exposure", title: "exposure", coverage: "unsupported", not_reported: true }] })
            : r));
    const page = await open({ view: unreported });
    const card = page.d.getElementById("hs-profile");
    const row = (c, what) => text([...c.querySelectorAll("tbody tr")].find((tr) => text(tr).startsWith(what)));
    assert.strictEqual(row(card, "Security Monitor: exposure"), "Security Monitor: exposure security/exposure Added here Remove Not supported Expected check is not reported");
    assert.ok(row(card, "Security Monitor security").endsWith("Not supported Not supported exposure Expected check is not reported"), row(card, "Security Monitor security"));
    assert.ok(text(card.querySelector(".az-card__header")).includes("3 gaps"), "security, image-updates and the check not reported");
    const de = await open({ view: unreported, language: "de" });
    assert.ok(row(de.d.getElementById("hs-profile"), "Security Monitor: exposure").endsWith("Nicht unterstützt Erwartete Prüfung wird nicht gemeldet"));
    // reported as not applicable: the add-on's reason, as text
    const why = withProfile();
    why.last.coverage = P.COVERAGE.map((r) => (r.id === "security/exposure" ? Object.assign({}, r, { coverage: "notapplicable", reason: "<b>no packet filter</b>" }) : r));
    const other = await open({ view: why });
    const card2 = other.d.getElementById("hs-profile");
    assert.ok(row(card2, "Security Monitor: exposure").endsWith("Not applicable <b>no packet filter</b>"), row(card2, "Security Monitor: exposure"));
    assert.strictEqual(card2.querySelector("b"), null, "no markup from the add-on");
    assert.ok(text(card2.querySelector(".az-card__header")).includes("2 gaps"), "not applicable is no gap");
});

t("no profile yet: what it is, and a dialog with a switch per role", async () => {
    const page = await open({ view: fresh() });
    const d = page.d;
    const card = text(d.getElementById("hs-profile"));
    assert.ok(card.includes("No profile") && card.includes("Without a profile, every installed add-on counts as expected."), card);
    click(page, "hs-profile-roles");
    assert.ok(d.getElementById("hs-dialog").hasAttribute("open"));
    assert.strictEqual(d.getElementById("hs-dialog-title").textContent, "Set up the target profile");
    const switches = [...d.querySelectorAll("#hs-f-roles input[type=checkbox]")];
    assert.deepStrictEqual(plain(switches.map((s) => [s.value, s.checked])), [["web", false], ["database", false], ["build", false], ["bastion", false]]);
    const fields = text(d.getElementById("hs-dialog-fields"));
    assert.ok(fields.includes("Adds Image Update Monitor.") && fields.includes("Adds nothing that reports a status."), fields);
    assert.deepStrictEqual(changes(page), [], "nothing runs before the dialog is confirmed");
    switches[0].checked = true;
    switches[3].checked = true;
    click(page, "hs-dialog-confirm");
    await settle();
    assert.deepStrictEqual(changes(page), [["profile", "roles", "web", "bastion"]]);
    assert.ok(page.calls.spawn.filter((c) => c.opts.superuser === "require").every((c) => c.opts.err === "out"));
    // changing the roles starts from those set; none switched on is the add-ons of every server
    const set = await open({ view: withProfile() });
    click(set, "hs-profile-roles");
    assert.strictEqual(set.d.getElementById("hs-dialog-title").textContent, "Change the roles");
    const on = [...set.d.querySelectorAll("#hs-f-roles input[type=checkbox]")];
    assert.deepStrictEqual(plain(on.map((s) => s.checked)), [true, false, false, false]);
    on[0].checked = false;
    click(set, "hs-dialog-confirm");
    await settle();
    assert.deepStrictEqual(changes(set), [["profile", "roles"]]);
});

t("every change of the profile goes through the dialog, with its fixed verb", async () => {
    const page = await open({ view: withProfile() });
    const d = page.d;
    click(page, "hs-profile-expect-add");
    d.getElementById("hs-f-item").value = "Security Monitor";
    click(page, "hs-dialog-confirm");
    await settle();
    assert.ok(!d.getElementById("hs-dialog-error").hidden);
    assert.deepStrictEqual(changes(page), [], "a bad name runs nothing");
    d.getElementById("hs-f-item").value = "update-gaps/held";
    click(page, "hs-dialog-confirm");
    await settle();
    assert.deepStrictEqual(changes(page), [["profile", "expect", "add", "update-gaps/held"]]);

    const skip = await open({ view: withProfile() });
    click(skip, "hs-profile-skip-add");
    const sd = skip.d;
    assert.ok(text(sd.getElementById("hs-dialog-fields")).includes("An add-on alone cannot be left out."));
    sd.getElementById("hs-f-check").value = "security";
    sd.getElementById("hs-f-reason").value = "fail2ban instead";
    click(skip, "hs-dialog-confirm");
    await settle();
    assert.deepStrictEqual(changes(skip), [], "an add-on alone cannot be left out");
    assert.ok(text(sd.getElementById("hs-dialog-error")).includes("as add-on/check (update-gaps/cve)"));
    sd.getElementById("hs-f-check").value = "security/crowdsec";
    sd.getElementById("hs-f-until").value = "2026-10-19";
    sd.getElementById("hs-f-reason").value = "fail2ban instead";
    click(skip, "hs-dialog-confirm");
    await settle();
    assert.deepStrictEqual(changes(skip), [], "an end that is not after today runs nothing");
    sd.getElementById("hs-f-until").value = "";
    sd.getElementById("hs-f-reason").value = "";
    click(skip, "hs-dialog-confirm");
    await settle();
    assert.deepStrictEqual(changes(skip), [], "a skip needs a reason");
    sd.getElementById("hs-f-until").value = "2026-12-01";
    sd.getElementById("hs-f-reason").value = "fail2ban instead";
    click(skip, "hs-dialog-confirm");
    await settle();
    assert.deepStrictEqual(changes(skip), [["profile", "skip", "add", "security/crowdsec", "2026-12-01"]]);
    assert.deepStrictEqual(skip.calls.inputs, ["fail2ban instead\n"], "the reason on standard input");
    assert.ok(!JSON.stringify(skip.calls.spawn.map((c) => c.argv)).includes("fail2ban instead"), "never in an argument");

    const rows = { "expect-remove": ["profile", "expect", "remove", "security/exposure"],
                   "skip-remove": ["profile", "skip", "remove", "update-gaps/cve"] };
    for (const [action, argv] of Object.entries(rows)) {
        const row = await open({ view: withProfile() });
        row.d.querySelector(`#hs-profile [data-action="${action}"]`).dispatchEvent(new row.w.MouseEvent("click", { bubbles: true }));
        assert.ok(row.d.getElementById("hs-dialog").hasAttribute("open"), action);
        assert.ok(text(row.d.getElementById("hs-dialog-desc")).includes(argv[3]), action);
        assert.deepStrictEqual(changes(row), [], action + ": nothing before the dialog is confirmed");
        click(row, "hs-dialog-confirm");
        await settle();
        assert.deepStrictEqual(changes(row), [argv], action);
    }
    const remove = await open({ view: withProfile() });
    click(remove, "hs-profile-remove");
    assert.ok(text(remove.d.getElementById("hs-dialog-desc")).includes("profile.conf.bak"));
    click(remove, "hs-dialog-confirm");
    await settle();
    assert.deepStrictEqual(changes(remove), [["profile", "remove"]]);
    assert.strictEqual(helperCalls(remove).filter(([v]) => v === "show").length, 2, "loaded again after the change");
});

t("without administrative access: the profile from the status, and no button to change it", async () => {
    const doc = Object.assign(P.statusDoc("en"), { features: ["profile"], profile: {
        roles: ["web"], expect: ["host-settings", "update-gaps", "security", "cronjobs", "image-updates"],
        skip: [{ check: "update-gaps/cve", reason: EVIL }], set_at: "2026-10-19T09:00:00Z" } });
    const page = await open({ admin: false, onSpawn: (verb) => (verb.startsWith("status") ? P.proc(JSON.stringify(doc)) : null) });
    const d = page.d;
    assert.strictEqual(d.getElementById("hs-sum-profile").textContent, "Target profile: web; 5 add-ons and checks expected.");
    assert.strictEqual(d.getElementById("hs-profile"), null, "the section needs administrative access");
    assert.strictEqual(d.querySelectorAll("[data-action], [id^=hs-profile-]").length, 0, "no button to change it");
    assert.deepStrictEqual([...d.querySelectorAll("button")].filter((b) => !b.closest("dialog, [hidden]")).map((b) => b.id),
        ["hs-refresh", "hs-tab-btn-notifications", "hs-tab-btn-cockpit"], "only Refresh and the tabs are shown");
    const none = await open({ admin: false });
    assert.strictEqual(none.d.getElementById("hs-sum-profile").textContent, "No target profile.");
    const de = await open({ admin: false, language: "de", onSpawn: (verb) => (verb.startsWith("status") ? P.proc(JSON.stringify(doc)) : null) });
    assert.strictEqual(de.d.getElementById("hs-sum-profile").textContent, "Sollprofil: web; 5 Add-ons und Prüfungen erwartet.");
});

t("the profile's texts stay text, and its bad lines are named", async () => {
    const view = withProfile();
    view.profile.skip[0].reason = EVIL;
    view.profile.bad_lines = [2, 5];
    const page = await open({ view });
    assert.strictEqual(page.d.querySelectorAll("#hs-profile img").length, 0);
    assert.ok(text(page.d.getElementById("hs-profile")).includes(EVIL));
    assert.strictEqual(page.w.__pwned, undefined);
    const st = text(page.d.getElementById("hs-status"));
    assert.ok(st.includes("Lines 2, 5 of /etc/cockpit-host-settings/profile.conf could not be read"), st);
    const broken = await open({ view: ready({ profile: P.noProfile({ unreadable: true }) }) });
    assert.ok(text(broken.d.getElementById("hs-status")).includes("The profile could not be read"));
});

t("a lost profile: why, what it means, and both ways out", async () => {
    // `show` names the loss (host-settings.py, profile_lost): the notifier remembers a profile.
    const cases = {
        missing: ["The target profile is missing", "Missing", "profile.conf is gone", P.noProfile()],
        damaged: ["The target profile no longer counts", "Not valid", "has no valid line roles any more", P.noProfile({ bad_lines: [4] })],
        unreadable: ["The notifier cannot read the target profile", "Not readable", "chmod 0644", P.noProfile({ unreadable: true })],
    };
    for (const [why, [title, word, detail, profile]] of Object.entries(cases)) {
        const page = await open({ view: ready({ profile, profile_lost: why }) });
        const st = text(page.d.getElementById("hs-status"));
        [title, detail, "no longer watched"].forEach((s) => assert.ok(st.includes(s), s + " in: " + st));
        assert.ok(!st.includes("The profile could not be read"), "said once: " + st);
        const badge = page.d.querySelector("#hs-profile .az-card__header .az-label");
        assert.deepStrictEqual([badge.dataset.state, badge.textContent], ["warning", word]);
        assert.ok(page.d.getElementById("hs-profile-roles"), "set it up again");
        click(page, "hs-profile-remove");
        click(page, "hs-dialog-confirm");
        await settle();
        assert.deepStrictEqual(changes(page), [["profile", "remove"]]);
    }
    // root reads the file, the notifier cannot: the profile shows, with the warning
    const set = await open({ view: Object.assign(withProfile(), { profile_lost: "unreadable" }) });
    assert.ok(text(set.d.getElementById("hs-profile")).includes("Not readable") && text(set.d.getElementById("hs-profile")).includes("Roles web"));
    const de = await open({ view: ready({ profile: P.noProfile(), profile_lost: "missing" }), language: "de" });
    assert.ok(text(de.d.getElementById("hs-status")).includes("Das Sollprofil fehlt"));
    // without a loss, or with a word the page does not know, nothing is claimed
    for (const lost of [null, undefined, "<b>"]) {
        const page = await open({ view: ready({ profile: P.noProfile(), profile_lost: lost }) });
        assert.ok(!text(page.d.getElementById("hs-status")).includes("target profile"));
        assert.strictEqual(page.d.querySelector("#hs-profile .az-card__header .az-label").dataset.state, "none");
        assert.strictEqual(page.d.getElementById("hs-profile-remove"), null);
    }
});

// The watchdog part of `show` (host-settings.py, heartbeat_view): never the address.
const PUSH_ID = "pushpushpushpush";
function beatView(extra) {
    return Object.assign({ configured: true, invalid: false, adapter: "uptime-kuma", encrypted: false, local: false,
                           last: { at: "2026-10-19T19:00:01Z", adapter: "uptime-kuma", signal: "success", why: null,
                                   result: { ok: true, code: 200, reason: "accepted", attempts: 1 } }, test: null }, extra || {});
}

t("the watchdog, not set up: what it is, a dialog with a password field, the address on standard input only", async () => {
    const page = await open({ view: fresh() });
    const d = page.d;
    const card = d.getElementById("hs-beat");
    assert.ok(card && d.getElementById("hs-tab-notifications").contains(card));
    assert.ok(text(card).includes("An external watchdog, Healthchecks or Uptime Kuma, gets a signal after every run"), text(card));
    click(page, "hs-beat-set");
    assert.strictEqual(d.getElementById("hs-dialog-title").textContent, "Set up a watchdog");
    assert.ok(text(d.getElementById("hs-dialog-desc")).includes("The address is a secret"));
    const field = d.getElementById("hs-f-url");
    assert.strictEqual(field.getAttribute("type"), "password");
    assert.strictEqual(d.getElementById("hs-f-adapter").value, "healthchecks");
    field.value = "ftp://kuma.example.net/api/push/" + PUSH_ID;
    click(page, "hs-dialog-confirm");
    await settle();
    assert.deepStrictEqual(changes(page), []);
    assert.ok(text(d.getElementById("hs-dialog-error")).includes("Enter the address as https://host/path"));
    d.getElementById("hs-f-adapter").value = "uptime-kuma";
    field.value = "http://10.8.0.2:3001/api/push/" + PUSH_ID + "?status=up&msg=OK&ping=";
    click(page, "hs-dialog-confirm");
    await settle();
    assert.deepStrictEqual(changes(page), [["heartbeat", "set", "uptime-kuma"]]);
    assert.deepStrictEqual(page.calls.inputs, ["http://10.8.0.2:3001/api/push/" + PUSH_ID + "?status=up&msg=OK&ping=\n"]);
    assert.ok(!JSON.stringify(page.calls.spawn).includes(PUSH_ID), "never in an argument");
    assert.strictEqual(field.value, "", "cleared once sent");
    assert.ok(!d.body.textContent.includes(PUSH_ID));
});

t("the watchdog, set up: service, stored address, last signal, test and remove", async () => {
    const result = { at: P.NOW, channel: "heartbeat", adapter: "uptime-kuma", result: { ok: false, code: 404, reason: "not-found", attempts: 1 } };
    const page = await open({
        view: ready({ heartbeat: beatView() }),
        onSpawn: (verb) => (verb === "heartbeat test"
            ? P.proc("", { chunks: ["Sending a test signal to the watchdog …\nRESULT " + JSON.stringify(result) + "\n"] }) : null),
    });
    const d = page.d;
    const card = d.getElementById("hs-beat");
    const all = text(card);
    ["Uptime Kuma", "Stored (readable by root only)", "Not encrypted: private network", "5 minutes ago: success, taken by the watchdog",
     "heartbeat interval 720 seconds and retries 0", "period 5 minutes and grace 7 minutes", "pause the check at the watchdog first"]
        .forEach((x) => assert.ok(all.includes(x), x + " in: " + all));
    assert.strictEqual(card.querySelector(".az-card__header .az-label").dataset.state, "ok");
    assert.ok(!all.includes(PUSH_ID));
    click(page, "hs-beat-test");
    assert.ok(text(d.getElementById("hs-dialog-desc")).includes("status=up"));
    click(page, "hs-dialog-confirm");
    await settle();
    assert.deepStrictEqual(changes(page), [["heartbeat", "test"]]);
    assert.ok(!d.getElementById("hs-dialog-log").textContent.includes("RESULT"));
    assert.ok(text(d.getElementById("hs-dialog-outcome")).includes("Not taken: the watchdog does not know this check."));
    const rm = await open({ view: ready({ heartbeat: beatView() }) });
    click(rm, "hs-beat-remove");
    assert.ok(text(rm.d.getElementById("hs-dialog-desc")).includes("Pause or delete the check at the watchdog first"));
    click(rm, "hs-dialog-confirm");
    await settle();
    assert.deepStrictEqual(changes(rm), [["heartbeat", "remove"]]);
    const hc = await open({ view: ready({ heartbeat: beatView({ adapter: "healthchecks", encrypted: true }) }) });
    assert.ok(!text(hc.d.getElementById("hs-beat")).includes("Not encrypted"));
    click(hc, "hs-beat-test");
    assert.ok(text(hc.d.getElementById("hs-dialog-desc")).includes("counts as neither success nor failure"));
    click(hc, "hs-beat-change");
});

t("the watchdog not reached, on this server, or not valid: warnings", async () => {
    const failedView = ready({ heartbeat: beatView({ last: { at: "2026-10-19T19:00:01Z", signal: "success", why: null,
                                                         result: { ok: false, code: null, reason: "timeout", attempts: 3 } } }) });
    const page = await open({ view: failedView });
    const card = page.d.getElementById("hs-beat");
    assert.strictEqual(card.querySelector(".az-card__header .az-label").dataset.state, "warning");
    assert.ok(text(card).includes("not taken: no answer"), text(card));
    assert.ok(text(page.d.getElementById("hs-overview")).includes("The last signal did not reach the watchdog"));
    const local = await open({ view: ready({ heartbeat: beatView({ local: true }) }) });
    assert.ok(text(local.d.getElementById("hs-beat")).includes("The watchdog runs on this server itself"));
    const told = await open({ view: ready({ heartbeat: beatView({ last: { at: "2026-10-19T19:00:01Z", signal: "failure", why: "delivery",
                                                                     result: { ok: true, code: 200, reason: "accepted", attempts: 1 } } }) }) });
    assert.ok(text(told.d.getElementById("hs-beat")).includes("failure, taken by the watchdog"));
    const invalid = await open({ view: ready({ heartbeat: { configured: false, invalid: true, adapter: null, encrypted: null, local: null,
                                                            last: null, test: null } }) });
    assert.ok(text(invalid.d.getElementById("hs-beat")).includes("says something that does not hold"));
    assert.ok(invalid.d.getElementById("hs-beat-remove"));
});

t("a watchdog alone lets the regular check be set up; switching off says what the watchdog will do", async () => {
    const alone = await open({ view: fresh({ heartbeat: beatView({ last: null }) }) });
    const d = alone.d;
    assert.ok(!d.getElementById("hs-timer-on").disabled, "a watchdog is enough");
    assert.ok(text(d.getElementById("hs-overview")).includes("Set up: a watchdog. The regular check is off"));
    click(alone, "hs-timer-on");
    click(alone, "hs-dialog-confirm");
    await settle();
    assert.deepStrictEqual(changes(alone), [["install", "timer"]]);
    const on = await open({ view: fresh({ heartbeat: beatView(), timer: "active", next: "2026-10-19T19:10:00Z" }) });
    assert.ok(text(on.d.getElementById("hs-overview")).includes("No channel is set up, so no messages go out; the watchdog gets a signal"));
    const page = await open({ view: ready({ heartbeat: beatView() }) });
    click(page, "hs-timer-off");
    assert.ok(text(page.d.getElementById("hs-dialog-desc")).includes("raises an alarm once its grace time is over"));
    const plain = await open();
    click(plain, "hs-timer-off");
    assert.ok(!text(plain.d.getElementById("hs-dialog-desc")).includes("alarm"));
});

t("the watchdog in German", async () => {
    const page = await open({ language: "de", view: ready({ heartbeat: beatView() }) });
    const card = text(page.d.getElementById("hs-beat"));
    ["Wächter", "Gespeichert (nur für root lesbar)", "Unverschlüsselt: privates Netz", "Erfolg, vom Wächter angenommen"]
        .forEach((x) => assert.ok(card.includes(x), x + " in: " + card));
});

// ---------- the Cockpit tab: Cockpit's menu ----------

function press(page, selector) {
    const el = page.d.querySelector(selector);
    assert.ok(el, "nothing matches " + selector);
    assert.ok(!el.disabled, selector + " is disabled");
    el.dispatchEvent(new page.w.MouseEvent("click", { bubbles: true }));
}
const row = (page, id) => page.d.querySelector(`#hs-menu tr[data-id="${id}"]`);
const rowText = (page, id) => text(row(page, id));
const rowButton = (id, kind) => `#hs-menu tr[data-id="${id}"] [data-menu="${kind}"]`;
const ids = (page, section) => [...page.d.querySelectorAll(`#hs-menu-${section} + .az-table-wrap tbody tr`)].map((tr) => tr.dataset.id);
const changeList = (page) => [...page.d.querySelectorAll("#hs-menu-changes li")].map((li) => li.textContent);
// Every call of the menu verbs: the words, the superuser option (null: none) and where errors go.
function menuCalls(page) {
    return plain(page.calls.spawn.filter((c) => c.argv[0] === HELPER && c.argv[1] === "menu")
        .map((c) => [c.argv.slice(1).join(" "), c.opts.superuser === undefined ? null : c.opts.superuser, c.opts.err]));
}
const SYSTEM_ORDER = ["systemd/menu/index", "systemd/menu/logs", "storaged/menu/index", "networkmanager/menu/index", "users/menu/index",
                      "systemd/menu/services", "host-settings/menu/index"];

t("the Cockpit tab: read once it opens, as the user", async () => {
    const page = await open();
    const d = page.d;
    assert.deepStrictEqual(menuCalls(page), [], "nothing before the tab opens");
    click(page, "hs-tab-btn-cockpit");
    await settle();
    assert.deepStrictEqual(plain(page.calls.go), [["cockpit"]], "a link to the tab");
    assert.deepStrictEqual(menuCalls(page), [["menu show", null, "message"]], "never with administrative access");
    assert.ok(!d.getElementById("hs-tab-cockpit").hidden && d.getElementById("hs-tab-notifications").hidden);
    assert.ok(d.getElementById("hs-status").hidden, "the messages of the notifications stay on their tab");
    assert.strictEqual(d.getElementById("hs-tab-btn-cockpit").getAttribute("aria-selected"), "true");
    click(page, "hs-tab-btn-notifications");
    click(page, "hs-tab-btn-cockpit");
    await settle();
    assert.strictEqual(menuCalls(page).length, 1, "read once");
    click(page, "hs-refresh");
    await settle();
    assert.strictEqual(menuCalls(page).length, 2, "and again with Refresh");
    // The link opens the tab, once the page is shown.
    const hiddenPage = boot({ hidden: true, location: ["cockpit"] });
    await settle();
    assert.deepStrictEqual(hiddenPage.calls.spawn, [], "nothing runs while Cockpit keeps the page hidden");
    hiddenPage.hint(false);
    await settle();
    assert.deepStrictEqual(helperCalls(hiddenPage).sort(), [["menu show", null], ["show", "try"]]);
});

t("the menu: Cockpit's three groups in the navigation's order, with what the override files do", async () => {
    const page = await open({ location: ["cockpit"] });
    const d = page.d;
    const card = text(d.getElementById("hs-menu"));
    assert.ok(card.includes("Applies to this host: server."), card);
    assert.ok(card.includes("Apps No entries on this host."), card);
    assert.deepStrictEqual(ids(page, "menu"), SYSTEM_ORDER, "by order, the overrides for all users taken in");
    assert.deepStrictEqual(ids(page, "tools"), ["systemd/tools/terminal"]);
    assert.ok(rowText(page, "systemd/menu/index").includes("Start page after login"));
    const logs = row(page, "systemd/menu/logs");
    assert.ok(logs.classList.contains("is-off"), "hidden entries stay listed, greyed");
    assert.ok(text(logs).includes("Hidden") && text(logs).includes("Changed for all users"), text(logs));
    assert.ok(logs.querySelector('[data-menu="show"]') && !logs.querySelector('[data-menu="hide"]'));
    assert.ok(logs.querySelector('[data-menu="up"]').disabled && logs.querySelector('[data-menu="rename"]').disabled);
    const terminal = rowText(page, "systemd/tools/terminal");
    ["Shell", "Originally “Terminal”", "systemd · terminal", "Renamed", "Changed for all users"].forEach((s) => assert.ok(terminal.includes(s), s + " in: " + terminal));
    assert.ok(rowText(page, "systemd/menu/services").includes("“Just for me” overrides this"));
    assert.ok(!rowText(page, "systemd/menu/services").includes("Changed for all users"));
    // keyboard: real buttons with names
    const up = row(page, "systemd/menu/services").querySelector('[data-menu="up"]');
    assert.strictEqual(up.tagName, "BUTTON");
    assert.strictEqual(up.getAttribute("aria-label"), "Move Services up");
    assert.ok(row(page, "systemd/menu/index").querySelector('[data-menu="up"]').disabled, "the first cannot move up");
    assert.ok(row(page, "host-settings/menu/index").querySelector('[data-menu="down"]').disabled, "the last cannot move down");
    // a file that is not JSON: a warning, and its package cannot be changed in that scope
    const storage = row(page, "storaged/menu/index");
    assert.strictEqual(storage.querySelectorAll("button").length, 0);
    assert.ok(text(storage).includes("Cannot be changed here while its override file is not valid"), text(storage));
    assert.ok(card.includes("An override file is not valid /etc/cockpit/storaged.override.json is not JSON. Cockpit ignores it, and the entries of storaged cannot be changed for all users"), card);
    // more in a file than the editor manages
    assert.ok(card.includes("/etc/cockpit/systemd.override.json holds 1 more setting the editor does not manage; it stays as it is."), card);
    // for all users by default; the user's own files can be chosen
    assert.strictEqual(d.getElementById("hs-menu-scope-system").getAttribute("aria-pressed"), "true");
    assert.strictEqual(d.getElementById("hs-menu-scope-user").getAttribute("aria-pressed"), "false");
    assert.ok(text(d.getElementById("hs-menu-scope-note")).includes("Saved in /etc/cockpit with administrative access"));
    assert.ok(d.getElementById("hs-menu-save").disabled && d.getElementById("hs-menu-discard").disabled, "nothing to save");
    assert.strictEqual(d.getElementById("hs-menu-count").textContent, "No changes.");
});

t("the draft: move, rename, hide and show; the dialog lists them and writes for all users, the plan on standard input", async () => {
    const page = await open({ location: ["cockpit"] });
    const d = page.d;
    press(page, rowButton("systemd/menu/services", "up"));
    assert.deepStrictEqual(ids(page, "menu").slice(3, 6), ["networkmanager/menu/index", "systemd/menu/services", "users/menu/index"]);
    assert.strictEqual(d.activeElement, row(page, "systemd/menu/services").querySelector('[data-menu="up"]'), "the focus moves with the entry");
    assert.ok(rowText(page, "systemd/menu/services").includes("Not saved"));
    assert.ok(d.getElementById("hs-menu-scope-user").disabled, "no switching while changes wait");
    press(page, rowButton("networkmanager/menu/index", "rename"));
    assert.ok(d.getElementById("hs-dialog").hasAttribute("open"));
    assert.strictEqual(d.getElementById("hs-f-label").value, "Networking");
    assert.ok(text(d.getElementById("hs-dialog-desc")).includes("A name set here is fixed text: Cockpit does not translate it."));
    assert.strictEqual(d.getElementById("hs-dialog-note").textContent, "Nothing is saved yet: the change is added to the changes of the menu.");
    d.getElementById("hs-f-label").value = "Network";
    click(page, "hs-dialog-confirm");
    assert.ok(!d.getElementById("hs-dialog").hasAttribute("open"), "a change of the draft closes the dialog");
    assert.ok(rowText(page, "networkmanager/menu/index").includes("Network Originally “Networking”"));
    press(page, rowButton("users/menu/index", "hide"));
    assert.ok(row(page, "users/menu/index").classList.contains("is-off"));
    press(page, rowButton("systemd/menu/logs", "show"));
    assert.ok(!row(page, "systemd/menu/logs").classList.contains("is-off"));
    assert.ok(!text(d.querySelector('#hs-menu tr[data-id="system/users/menu/people"]')).includes("Removed"),
        "the setting for a key without an entry stays in the file of users");
    assert.deepStrictEqual(menuCalls(page), [["menu show", null, "message"]], "nothing runs before Save");
    assert.strictEqual(d.getElementById("hs-menu-count").textContent, "4 changes not saved");
    press(page, "#hs-menu-save");
    assert.strictEqual(d.getElementById("hs-dialog-title").textContent, "Save the menu for all users");
    assert.deepStrictEqual(changeList(page), [
        "Show Logs",
        "Rename Networking to Network",
        "Services before Accounts",
        "Hide Accounts",
        "Other settings in /etc/cockpit/systemd.override.json stay as they are.",
    ]);
    assert.strictEqual(d.getElementById("hs-dialog-note").textContent, "Runs with administrator privileges via Cockpit.");
    click(page, "hs-dialog-confirm");
    await settle();
    assert.deepStrictEqual(changes(page), [["menu", "apply", "system"]], "for all users with administrative access");
    assert.deepStrictEqual(menuCalls(page)[1], ["menu apply system", "require", "out"]);
    assert.strictEqual(page.calls.inputs.length, 1);
    assert.deepStrictEqual(JSON.parse(page.calls.inputs[0]), {
        base: { networkmanager: "", systemd: P.MENU_SHA.systemd, users: P.MENU_SHA.users },
        set: {
            networkmanager: { menu: { index: { label: "Network" } } },
            // Logs shown again; the name of Terminal, set before and not touched, stays.
            systemd: { menu: { services: { order: 55 } }, tools: { terminal: { label: "Shell" } } },
            // The setting for people, a key without an entry, keeps its value.
            users: { menu: { index: null, people: { order: 75, label: "People" } } },
        },
    });
    assert.ok(!JSON.stringify(page.calls.spawn.map((c) => c.argv)).includes("Shell"), "the plan never in an argument");
    assert.strictEqual(d.getElementById("hs-dialog-result").textContent, "Done.");
    assert.deepStrictEqual(menuCalls(page).map((c) => c[0]), ["menu show", "menu apply system", "menu show"], "read again after saving");
    assert.strictEqual(helperCalls(page).filter(([v]) => v === "show").length, 1, "the notifications are not read again");
    assert.strictEqual(d.getElementById("hs-menu-count").textContent, "No changes.");
    assert.ok(text(d.getElementById("hs-menu-saved")).includes("reload Cockpit (F5) to see the change"));
    click(page, "hs-dialog-cancel");
    press(page, "#hs-menu-reload");
    assert.ok(page.calls.unimplemented.some((m) => /navigation/.test(m)), "the whole page reloads: " + page.calls.unimplemented);
    // Discard: everything as read.
    const other = await open({ location: ["cockpit"] });
    press(other, rowButton("users/menu/index", "hide"));
    press(other, "#hs-menu-discard");
    assert.ok(!row(other, "users/menu/index").classList.contains("is-off"));
    assert.ok(other.d.getElementById("hs-menu-save").disabled);
});

t("without administrative access: just for me, as the user; what is set for all users only shown", async () => {
    const page = await open({ admin: false, location: ["cockpit"] });
    const d = page.d;
    assert.deepStrictEqual(helperCalls(page).sort(), [["menu show", null], ["show", "try"], ["status --lang en", "try"]]);
    assert.strictEqual(d.getElementById("hs-menu-scope-system"), null, "only “Just for me”");
    assert.strictEqual(d.getElementById("hs-menu-scope-user"), null);
    const card = text(d.getElementById("hs-menu"));
    assert.ok(card.includes("Who sees the changes Just for me"), card);
    assert.ok(card.includes("Saved in /home/admin/.config/cockpit of your account (admin): only you see it"), card);
    assert.ok(card.includes("Changes for all users need administrative access."), card);
    assert.deepStrictEqual(ids(page, "menu"), ["systemd/menu/index", "systemd/menu/services", "systemd/menu/logs", "storaged/menu/index",
                                               "networkmanager/menu/index", "users/menu/index", "host-settings/menu/index"], "as this user sees it");
    assert.ok(rowText(page, "systemd/menu/services").includes("Changed just for you"));
    const logs = row(page, "systemd/menu/logs");
    assert.ok(text(logs).includes("Hidden for all users") && text(logs).includes("it can be shown again only there"), text(logs));
    assert.strictEqual(logs.querySelectorAll("button").length, 0, "hidden for all users: read only");
    assert.ok(row(page, "storaged/menu/index").querySelector('[data-menu="hide"]'), "the broken file is not this user's");
    assert.strictEqual(d.querySelector('#hs-menu tr[data-id="system/users/menu/people"] button'), null, "orphans for all users: read only");
    press(page, rowButton("systemd/menu/services", "up"));
    assert.ok(rowText(page, "systemd/menu/services").includes("Becomes the start page after login"));
    assert.ok(!rowText(page, "systemd/menu/index").includes("Start page"));
    press(page, "#hs-menu-save");
    assert.strictEqual(d.getElementById("hs-dialog-title").textContent, "Save the menu just for you");
    assert.strictEqual(d.getElementById("hs-dialog-note").textContent, "Runs as you, without administrative access.");
    assert.deepStrictEqual(changeList(page), ["Services before Overview: becomes the start page after login"]);
    click(page, "hs-dialog-confirm");
    await settle();
    assert.deepStrictEqual(menuCalls(page), [["menu show", null, "message"], ["menu apply user", null, "out"], ["menu show", null, "message"]]);
    assert.ok(page.calls.spawn.every((c) => c.opts.superuser !== "require"), "nothing with administrative access");
    assert.deepStrictEqual(JSON.parse(page.calls.inputs[0]), {
        base: { systemd: P.MENU_SHA.mine },
        // one less than the first; the null for a key that is gone stays
        set: { systemd: { menu: { services: { order: -3 }, gone: null } } },
    });
});

t("for all users or just for me: an administrator chooses, not while changes wait", async () => {
    const page = await open({ location: ["cockpit"] });
    const d = page.d;
    press(page, "#hs-menu-scope-user");
    assert.strictEqual(d.getElementById("hs-menu-scope-user").getAttribute("aria-pressed"), "true");
    assert.strictEqual(ids(page, "menu")[1], "systemd/menu/services", "the list as this user sees it");
    press(page, rowButton("storaged/menu/index", "hide"));
    assert.ok(d.getElementById("hs-menu-scope-system").disabled);
    assert.ok(text(d.getElementById("hs-menu")).includes("Save or discard the changes before switching."));
    press(page, "#hs-menu-save");
    click(page, "hs-dialog-confirm");
    await settle();
    assert.deepStrictEqual(menuCalls(page)[1], ["menu apply user", null, "out"], "the user's own files without administrative access");
    assert.deepStrictEqual(JSON.parse(page.calls.inputs[0]), { base: { storaged: "" }, set: { storaged: { menu: { index: null } } } });
});

t("settings for entries that do not exist: listed, removed on request", async () => {
    const page = await open({ location: ["cockpit"] });
    const d = page.d;
    const people = () => text(d.querySelector('#hs-menu tr[data-id="system/users/menu/people"]'));
    assert.ok(people().includes("Makes an entry without a page") && people().includes("For all users"), people());
    const gone = d.querySelector('#hs-menu tr[data-id="user/systemd/menu/gone"]');
    assert.ok(text(gone).includes("Hides nothing") && text(gone).includes("Just for me"), text(gone));
    assert.strictEqual(gone.querySelector("button"), null, "not in the scope being changed");
    press(page, '#hs-menu tr[data-id="system/users/menu/people"] [data-menu="drop"]');
    assert.ok(people().includes("Removed when saving"), people());
    assert.ok(!d.getElementById("hs-menu-save").disabled);
    press(page, "#hs-menu-save");
    assert.deepStrictEqual(changeList(page), ["Remove the setting for people (users, System)"]);
    click(page, "hs-dialog-confirm");
    await settle();
    assert.deepStrictEqual(JSON.parse(page.calls.inputs[0]), { base: { users: P.MENU_SHA.users }, set: {} });
    // A change elsewhere in the file keeps each such setting with its value: null, order and label,
    // never what else the file holds for it, which stays there anyway. Removed here, it goes.
    const menu = P.menuShow();
    menu.orphans.push({ scope: "system", dir: "users", section: "tools", key: "odd", phantom: false, value: { other: true } },
                      { scope: "system", dir: "users", section: "menu", key: "old", phantom: false, value: { hidden: true } },
                      { scope: "system", dir: "users", section: "menu", key: "more", phantom: true, value: { order: 4, other: true } });
    const keep = await open({ location: ["cockpit"], menu });
    press(keep, rowButton("users/menu/index", "hide"));
    press(keep, '#hs-menu tr[data-id="system/users/menu/old"] [data-menu="drop"]');
    press(keep, "#hs-menu-save");
    assert.deepStrictEqual(changeList(keep), ["Hide Accounts", "Remove the setting for old (users, System)"]);
    click(keep, "hs-dialog-confirm");
    await settle();
    assert.deepStrictEqual(JSON.parse(keep.calls.inputs[0]), {
        base: { users: P.MENU_SHA.users },
        set: { users: { menu: { index: null, people: { order: 75, label: "People" }, more: { order: 4 } } } },
    });
    // A key the helper does not take cannot be kept: the dialog says so.
    const odd = P.menuShow();
    odd.orphans.push({ scope: "system", dir: "users", section: "menu", key: "a.b", phantom: true, value: { order: 3 } });
    const lost = await open({ location: ["cockpit"], menu: odd });
    press(lost, rowButton("users/menu/index", "hide"));
    assert.ok(text(lost.d.querySelector('#hs-menu tr[data-id="system/users/menu/a.b"]')).includes("Removed with the other changes of this file"));
    press(lost, "#hs-menu-save");
    assert.deepStrictEqual(changeList(lost), ["Hide Accounts",
        "Also removes the setting for a.b (users, System): the editor cannot keep it when it writes this file"]);
});

t("a menu changed meanwhile: nothing written, read again, the changes kept", async () => {
    let tries = 0;
    const page = await open({ location: ["cockpit"], onSpawn: (verb, opts, box) => {
        if (verb !== "menu apply system" || tries++) return null;
        box.menu = P.menuShow();
        box.menu.files[0].sha256 = "e".repeat(64);
        return P.proc("", { chunks: ["/etc/cockpit/systemd.override.json has changed meanwhile. Reload the menu.\n"], fail: { exit_status: 75 } });
    } });
    const d = page.d;
    press(page, rowButton("systemd/menu/index", "hide"));
    press(page, "#hs-menu-save");
    click(page, "hs-dialog-confirm");
    await settle();
    assert.ok(d.getElementById("hs-dialog-result").textContent.startsWith("The menu was changed meanwhile"), d.getElementById("hs-dialog-result").textContent);
    assert.ok(d.getElementById("hs-dialog-log").textContent.includes("changed meanwhile"));
    assert.deepStrictEqual(menuCalls(page).map((c) => c[0]), ["menu show", "menu apply system", "menu show"]);
    assert.strictEqual(d.getElementById("hs-menu-count").textContent, "1 change not saved", "the change waits");
    click(page, "hs-dialog-cancel");
    press(page, "#hs-menu-save");
    click(page, "hs-dialog-confirm");
    await settle();
    assert.deepStrictEqual(JSON.parse(page.calls.inputs[0]).base, { systemd: "e".repeat(64) }, "made from the file as it is now");
});

t("moving where there is no room: the next whole numbers, as far as needed", async () => {
    const menu = P.menuShow({ entries: [P.menuEntry("tools", "index", "alpha", "Alpha", null), P.menuEntry("tools", "index", "beta", "Beta", null),
                                        P.menuEntry("tools", "index", "gamma", "Gamma", null)], orphans: [], files: [] });
    const page = await open({ location: ["cockpit"], menu });
    press(page, rowButton("gamma/tools/index", "up"));
    assert.deepStrictEqual(ids(page, "tools"), ["alpha/tools/index", "gamma/tools/index", "beta/tools/index"]);
    press(page, "#hs-menu-save");
    assert.deepStrictEqual(changeList(page), ["Gamma before Beta", "1 more entry gets a new number so that the order holds; it keeps its place."]);
    assert.ok(text(page.d.getElementById("hs-menu")).includes("No entries on this host."), "System is empty here");
    click(page, "hs-dialog-confirm");
    await settle();
    assert.deepStrictEqual(JSON.parse(page.calls.inputs[0]), {
        base: { beta: "", gamma: "" },
        set: { beta: { tools: { index: { order: 1002 } } }, gamma: { tools: { index: { order: 1001 } } } },
    });
    // Midway between two neighbours, at most three decimals; too close for that, the next whole numbers.
    const entries = (b, c) => [P.menuEntry("tools", "index", "alpha", "Alpha", 1), P.menuEntry("tools", "index", "beta", "Beta", b),
                               P.menuEntry("tools", "index", "gamma", "Gamma", c)];
    const cases = [[1.25, 1.2555, "alpha", "down", { alpha: { tools: { index: { order: 1.253 } } } }],
                   [1.001, 2, "gamma", "up", { gamma: { tools: { index: { order: 2 } } }, beta: { tools: { index: { order: 3 } } } }]];
    for (const [b, c, who, way, want] of cases) {
        const near = await open({ location: ["cockpit"], menu: P.menuShow({ entries: entries(b, c), orphans: [], files: [] }) });
        press(near, rowButton(who + "/tools/index", way));
        press(near, "#hs-menu-save");
        click(near, "hs-dialog-confirm");
        await settle();
        assert.deepStrictEqual(JSON.parse(near.calls.inputs[0]).set, want, who + " " + way);
    }
});

t("rename: fixed text, checked, empty is the original name again", async () => {
    const page = await open({ location: ["cockpit"] });
    const d = page.d;
    press(page, rowButton("systemd/tools/terminal", "rename"));
    assert.strictEqual(d.getElementById("hs-f-label").value, "Shell");
    assert.ok(text(d.getElementById("hs-dialog-fields")).includes("Empty: the original name, “Terminal”, again."));
    for (const bad of ["Shell" + String.fromCharCode(0x202E) + "x", "x".repeat(61), "a" + String.fromCharCode(7) + "b"]) {
        d.getElementById("hs-f-label").value = bad;
        click(page, "hs-dialog-confirm");
        assert.ok(d.getElementById("hs-dialog").hasAttribute("open"), JSON.stringify(bad));
        assert.ok(text(d.getElementById("hs-dialog-error")).includes("At most 60 characters, without control characters."));
    }
    d.getElementById("hs-f-label").value = "";
    click(page, "hs-dialog-confirm");
    assert.ok(!d.getElementById("hs-dialog").hasAttribute("open"));
    const terminal = rowText(page, "systemd/tools/terminal");
    assert.ok(terminal.startsWith("Terminal") && !terminal.includes("Renamed"), terminal);
    press(page, "#hs-menu-save");
    assert.deepStrictEqual(changeList(page).slice(0, 1), ["Shell: back to its original name, Terminal"]);
    click(page, "hs-dialog-confirm");
    await settle();
    // Logs stays hidden: the editor's part of the file is written whole.
    assert.deepStrictEqual(JSON.parse(page.calls.inputs[0]), { base: { systemd: P.MENU_SHA.systemd }, set: { systemd: { menu: { logs: null } } } });
});

t("the menu's texts stay text; entries the editor does not write have no buttons", async () => {
    const menu = P.menuShow();
    menu.entries.push(P.menuEntry("menu", "index", "evil", EVIL, 50), P.menuEntry("menu", "a.b", "odd", "Odd", 60, null, null, { editable: false }));
    menu.orphans.push({ scope: "system", dir: "systemd", section: "menu", key: EVIL, phantom: true });
    menu.files.push({ scope: "user", dir: "evil", path: "/home/admin/.config/cockpit/" + EVIL, sha256: "", valid: false, error: EVIL, foreign: 0, served: true });
    const page = await open({ location: ["cockpit"], menu });
    const d = page.d;
    const panel = d.getElementById("hs-tab-cockpit");
    assert.strictEqual(panel.querySelectorAll("img").length, 0);
    assert.ok(rowText(page, "evil/menu/index").startsWith(EVIL));
    assert.ok(text(panel).includes(EVIL + " is not JSON"), "an unknown error is told as not JSON");
    press(page, rowButton("evil/menu/index", "rename"));
    assert.ok(text(d.getElementById("hs-dialog-desc")).includes(EVIL));
    assert.strictEqual(d.querySelectorAll("dialog img").length, 0);
    click(page, "hs-dialog-cancel");
    const odd = row(page, "odd/menu/a.b");
    assert.strictEqual(odd.querySelectorAll("button").length, 0);
    assert.ok(text(odd).includes("its folder or key has characters the editor does not write"), text(odd));
    assert.strictEqual(page.w.__pwned, undefined);
});

t("the menu in German, with the labels as Cockpit translates them", async () => {
    const page = await open({ location: ["cockpit"], language: "de" });
    const d = page.d;
    const scripts = d.querySelectorAll("script");
    assert.strictEqual(scripts.length, 1, "Cockpit's translations of the manifests, asked for once");
    assert.strictEqual(scripts[0].getAttribute("src"), "../manifests-i18n.js");
    assert.ok(rowText(page, "systemd/menu/index").startsWith("Overview"), "the manifest's label until they are there");
    page.w.cockpit.gettext = (s) => ({ Overview: "Übersicht", Logs: "Protokolle", Terminal: "Terminal", Services: "Dienste" }[s] || s);
    scripts[0].dispatchEvent(new page.w.Event("load"));
    assert.ok(rowText(page, "systemd/menu/index").startsWith("Übersicht"));
    assert.ok(rowText(page, "systemd/tools/terminal").includes("Shell Ursprünglich „Terminal“"), "a name set in an override is not translated");
    assert.strictEqual(d.getElementById("hs-tab-btn-cockpit").textContent, "Cockpit");
    const card = text(d.getElementById("hs-menu"));
    ["Menü", "Gilt für diesen Host: server.", "Wer die Änderungen sieht", "Für alle Benutzer", "Nur für mich", "Werkzeuge",
     "Startseite nach der Anmeldung", "Für alle geändert", "„Nur für mich“ überdeckt das", "Erzeugt einen Eintrag ohne Seite",
     "Keine Änderungen."].forEach((s) => assert.ok(card.includes(s), s + " in: " + card));
    assert.strictEqual(row(page, "systemd/menu/services").querySelector('[data-menu="up"]').getAttribute("aria-label"), "Dienste nach oben");
    press(page, rowButton("systemd/menu/services", "hide"));
    press(page, "#hs-menu-save");
    assert.strictEqual(d.getElementById("hs-dialog-title").textContent, "Menü für alle Benutzer speichern");
    assert.deepStrictEqual(changeList(page), ["Dienste ausblenden", "Andere Angaben in /etc/cockpit/systemd.override.json bleiben, wie sie sind."]);
    // Without the translations (an older Cockpit), the manifest's label.
    const old = await open({ location: ["cockpit"], language: "de" });
    old.w.cockpit.gettext = () => "nie";
    old.d.querySelector("script").dispatchEvent(new old.w.Event("error"));
    assert.ok(rowText(old, "systemd/menu/index").startsWith("Overview"));
});

// A test that waits forever fails with its name instead of holding up the run.
function limit(name, promise, ms = 30000) {
    let timer;
    const timeout = new Promise((resolve, reject) => {
        timer = setTimeout(() => reject(new Error("no end after " + ms / 1000 + " s: " + name)), ms);
    });
    return Promise.race([promise, timeout]).finally(() => clearTimeout(timer));
}

(async () => {
    for (const [name, fn] of tests) {
        try {
            await limit(name, fn());
            passed++;
        } catch (e) {
            console.error("FAIL", name, "\n ", e.stack || e.message);
            process.exitCode = 1;
        } finally {
            P.closeAll();
        }
    }
    console.log(process.exitCode ? "THERE ARE FAILURES" : `all ${passed} passed`);
    process.exit(process.exitCode || 0);
})();
