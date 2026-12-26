#!/usr/bin/env python3
# SPDX-License-Identifier: Apache-2.0
"""The page in a real Cockpit session on the systems of job e2e-vm with a .deb (Debian 13 and Ubuntu
26.04), after test/e2e/run.sh in the same machine: the package installed once more, over the settings
that run left (ntfy, e-mail to hsmail@localhost, postfix running). Playwright drives Chromium on the
CI runner through Cockpit's own login; the machine's port 9090 is forwarded there.

  1. As ADMIN_USER with administrative access, in English: Host Settings in Cockpit's menu; the tab
     Notifications with this build's version and the settings of the server; "Send a test message" for
     e-mail through the dialog, taken by the mail server.
  2. The tab Cockpit (#/cockpit): each entry of Cockpit's navigation under the name it has there.
  3. As PLAIN_USER without administrative access, in German: the summary instead of the settings, no
     button of a channel; the tab Cockpit with the German names of the navigation.
  4. No JavaScript error and no failed request of the page's files.

What the menu editor changes in Cockpit's navigation is the shared suite's part (test/e2e-suite/ui.py).
Environment: ADMIN_USER, ADMIN_PW, PLAIN_USER, PLAIN_PW, NEW_VERSION, COCKPIT_URL. Writes screenshots
and session.md to the folder given; exit 1 if a check failed.

    python3 test/e2e/session.py OUT
"""
import json
import os
import re
import sys
import time

from playwright.sync_api import sync_playwright

E = os.environ
URL = E.get("COCKPIT_URL", "https://127.0.0.1:9090")
OUT = sys.argv[1] if len(sys.argv) > 1 else "e2e-session"
FRAME_NAME = "cockpit1:localhost/host-settings"
FRAME = 'iframe[name="%s"]' % FRAME_NAME
SERVICES = "systemd/menu/services"
os.makedirs(OUT, exist_ok=True)

lines = []
problems = []
failed = []
shots = [0]
LAST = {"page": None}


def check(ok, what, detail=""):
    detail = detail if isinstance(detail, str) else json.dumps(detail, ensure_ascii=False)
    if not ok:
        failed.append(what)
        if E.get("GITHUB_ACTIONS"):
            print("::error title=Host Settings in Cockpit::" + (what + ": " + detail).replace("\n", " ")[:900])
    line = "- %s: %s" % ("ok" if ok else "FAILED", what) + (" (%s)" % detail[:600] if detail else "")
    lines.append(line)
    print(line, flush=True)


def shot(page, name):
    shots[0] += 1
    page.screenshot(path=os.path.join(OUT, "session-%02d-%s.png" % (shots[0], name)), full_page=True)


def ours(where):
    return "/host-settings/" in (where or "")


def watch(page, who):
    """JavaScript errors and failed requests of the page's own files; Cockpit's are not this test's."""
    page.on("console", lambda m: problems.append([who, m.text, m.location.get("url")])
            if m.type == "error" and ours((m.location or {}).get("url")) else None)
    page.on("pageerror", lambda e: problems.append([who, "pageerror", str(e)]) if ours(e.stack) else None)
    page.on("response", lambda r: problems.append([who, "HTTP %d" % r.status, r.url])
            if r.status >= 400 and ours(r.url) else None)


def wait_js(target, expr, timeout=60):
    """True once expr holds (Cockpit's CSP blocks the eval behind wait_for_function: poll)."""
    end = time.monotonic() + timeout
    while time.monotonic() < end:
        try:
            if target.evaluate("() => !!(" + expr + ")"):
                return True
        except Exception:  # noqa: BLE001 - a frame that navigates answers again a moment later
            pass
        time.sleep(0.2)
    return False


def login(browser, user, pw, lang):
    ctx = browser.new_context(ignore_https_errors=True, locale="de-DE" if lang == "de-de" else "en-US",
                              viewport={"width": 1440, "height": 1000})
    ctx.add_cookies([{"name": "CockpitLang", "value": lang, "url": URL + "/"}])
    page = ctx.new_page()
    page.set_default_timeout(60000)
    watch(page, user)
    LAST["page"] = page
    page.goto(URL + "/", wait_until="domcontentloaded")
    page.fill("#login-user-input", user)
    page.fill("#login-password-input", pw)
    page.click("#login-button")
    page.wait_for_selector("iframe, #login-error-message:not(:empty)", state="attached")
    if not page.locator("iframe").count():
        raise RuntimeError("login of %s refused: %s" % (user, page.locator("#login-error-message").inner_text()))
    return ctx, page


def admin_access(page, pw):
    b = page.get_by_role("button", name=re.compile(r"^(Limited|Administrative) access$")).first
    b.wait_for()
    if "Limited" in b.inner_text():
        b.click()
        dlg = page.get_by_role("dialog")
        dlg.locator("input[type=password]").fill(pw)
        dlg.get_by_role("button", name="Authenticate").click()
    page.get_by_role("button", name="Administrative access").wait_for()


def open_page(page):
    """Host Settings through its entry in Cockpit's menu: the entry's label and the page's frame."""
    link = page.locator('#host-apps a[href$="/host-settings"]').first
    link.wait_for()
    name = link.locator(".nav-item-name")
    text = (name if name.count() else link).first.inner_text().strip()
    link.click()
    page.wait_for_selector(FRAME + "[data-loaded]")
    f = page.frame(name=FRAME_NAME)
    if not wait_js(f, "document.getElementById('hs-loading').hidden && !document.getElementById('hs-refresh').disabled", 90):
        raise RuntimeError("Host Settings did not finish loading: " + f.evaluate("() => document.body.innerText")[:600])
    return text, f


def cockpit_tab(page, f, who):
    """The tab Cockpit: what it lists against the navigation next to it."""
    f.click("#hs-tab-btn-cockpit")
    listed = wait_js(f, "document.querySelector('tr[data-id=\"%s\"]')" % SERVICES, 90)
    check(listed and f.locator("#hs-tab-cockpit").is_visible() and not f.locator("#hs-tab-notifications").is_visible(),
          "%s: the tab Cockpit lists the entries of Cockpit's menu" % who)
    nav = dict(page.evaluate("""() => Array.from(document.querySelectorAll('#host-apps li a[href]')).map((a) => [
        a.getAttribute('href').split('#')[0].replace('/@localhost/', '/'),
        ((a.querySelector('.nav-item-name') || a).textContent || '').trim()])"""))
    # A row names its package and key: "system · services" is /system/services, "system · index" is /system.
    compare = """() => Array.from(document.querySelectorAll('#hs-tab-cockpit tr[data-id]')).map((r) => {
        const subs = r.querySelectorAll('td .hs-sub');
        const where = (subs.length ? subs[subs.length - 1].textContent : '').split(' · ');
        return ['/' + where[0] + (where[1] === 'index' ? '' : '/' + where[1]),
                ((r.querySelector('td strong') || {}).textContent || '').trim()]; })"""
    # The translated names arrive a moment after the list.
    end = time.monotonic() + 30
    while True:
        rows = [r for r in f.evaluate(compare) if r[0] in nav]
        differ = [[p, label, nav[p]] for p, label in rows if label != nav[p]]
        if (len(rows) >= 3 and not differ) or time.monotonic() > end:
            break
        time.sleep(0.5)
    check(len(rows) >= 3 and not differ, "%s: each entry under the name the navigation has" % who,
          {"entries": len(rows), "differ": differ, "services": nav.get("/system/services")})
    return nav


def main():
    with sync_playwright() as p:
        browser = p.chromium.launch()
        ctx, page = login(browser, E["ADMIN_USER"], E["ADMIN_PW"], "en-us")
        admin_access(page, E["ADMIN_PW"])
        name, f = open_page(page)
        version = f.inner_text("#hs-sig-version")
        check(name == "Host Settings" and version == "Host Settings " + E["NEW_VERSION"],
              "administrator: the page through Cockpit's menu, this build's version", "%s, %s" % (name, version))
        channels = f.inner_text("#hs-tab-notifications")
        check(f.locator("#hs-ntfy-check").is_visible() and "hsmail@localhost" in channels and "http://127.0.0.1:8090" in channels,
              "administrator: the tab Notifications shows the ntfy server and the e-mail address set on this server")
        shot(page, "notifications")
        f.click("#hs-mail-test")
        f.locator("#hs-dialog-confirm").wait_for()
        f.click("#hs-dialog-confirm")
        wait_js(f, "document.querySelector('#hs-dialog-result.is-ok, #hs-dialog-result.is-error')", 90)
        result = f.inner_text("#hs-dialog-result")
        check(f.locator("#hs-dialog-result.is-ok").count() == 1,
              "administrator: a test message by e-mail from the page, taken by the mail server",
              result or f.inner_text("#hs-dialog"))
        shot(page, "test-message")
        f.click("#hs-dialog-cancel")
        english = cockpit_tab(page, f, "administrator")
        shot(page, "cockpit")
        ctx.close()

        ctx, page = login(browser, E["PLAIN_USER"], E["PLAIN_PW"], "de-de")
        name, f = open_page(page)
        check(f.locator("#hs-summary").is_visible() and f.locator("#hs-mail-test, #hs-ntfy-check").count() == 0
              and f.inner_text("#hs-tab-btn-notifications") == "Benachrichtigungen",
              "without administrative access, in German: the summary, no button of a channel", f.inner_text("#hs-summary")[:300])
        shot(page, "no-admin")
        german = cockpit_tab(page, f, "without administrative access")
        check(german.get("/system/services") not in (None, "", english.get("/system/services")),
              "without administrative access: Cockpit's own names in German",
              "%s, %s" % (english.get("/system/services"), german.get("/system/services")))
        shot(page, "no-admin-cockpit")
        ctx.close()
        browser.close()


try:
    main()
except Exception as e:  # noqa: BLE001 - a step that could not run counts as failed
    check(False, "the session ran to its end", "%s: %s" % (type(e).__name__, str(e)[:500]))
    try:
        if LAST["page"] is not None:
            shot(LAST["page"], "failed")
    except Exception:  # noqa: BLE001
        pass
check(not problems, "no JavaScript error and no failed request of the page's files", problems or "")
with open(os.path.join(OUT, "session.md"), "w", encoding="utf-8") as out:
    out.write("\n## The page in a real Cockpit session\n\n" + "\n".join(lines) + "\n")
sys.exit(1 if failed else 0)
