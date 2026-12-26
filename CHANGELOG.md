# Changelog

## 0.4.1 – 2026-12-26

A target profile that gets lost is told instead of silently ending the watch over expected checks,
and the menu editor no longer writes over a change made while it reads.

- **Fix, a lost target profile:** when `profile.conf` was missing, empty, could not be read
  or had a damaged `roles` line, the notifier took the host for one without a profile: it forgot every
  expected add-on and check it had told about and said nothing, and a check that went missing
  after that was never told. Now one message says so ("Target profile missing" or "Target profile
  cannot be read", and that expected add-ons and checks are no longer watched), what was told
  stays remembered, and a run without a change is silent. With a valid profile again, one message
  says that too ("Target profile readable again"), and the coverage goes on from there: no gap
  told before is told again.
- **Taken away is not lost:** a server that never had a profile, and one whose profile was removed
  on the page or with `profile remove`, give no message, as before. Removing now also works for a
  profile that is lost, and lines of the file that do not count stay in it as comments, so that
  the file itself says there is no profile. Deleting the file by hand counts as lost.
- **Status and page:** while the profile is lost, the status has the item "Target profile" as a
  warning, so Status Board shows a task, and the page says why and what to do, with "Set up a
  profile" and "Remove the profile".
- **`last.json`** keeps format 1. A file of 0.4.0 or older is read on, its entries tell that the
  server had a profile. What those versions already forgot, in the first run after the profile
  got lost, stays forgotten. Going back to 0.4.0 works; it leaves out what it does not know.
- **Fix, the menu editor:** `menu show` read each override file twice, once for what the tab shows
  and once for the checksum that protects it. A change between the two got the new checksum, so
  saving could write over it. Now both come from the same read, and such a file is refused as
  changed meanwhile.
- **Tests:** the shared suite has a step for a lost profile (`profile-loss`), checked for a Host
  Settings that has the rule.

## 0.4.0 – 2026-12-25

A second tab, Cockpit, arranges Cockpit's own menu: the order and the names of its entries and
which of them it shows, for all users or just for yourself.

- **The Cockpit tab** (`#/cockpit`) lists the entries of Apps, System and Tools in the order and
  under the names Cockpit's navigation shows, translated as there. "Move up", "Move down",
  "Rename", "Hide" and "Show" collect changes; "Save changes" lists them in words and writes them
  in one go, and "Reload Cockpit" shows them. An entry moved before Overview becomes the page
  Cockpit opens after the login, and the tab says so. The tab bar shows now; without
  administrative access both tabs show, Cockpit with "Just for me" only.
- **For all users or just for me:** "For all users" needs administrative access and writes
  `/etc/cockpit/<folder>.override.json`. "Just for me" writes the user's own
  `~/.config/cockpit/<folder>.override.json`, as that user, and wins over the one for all users.
- **Only Cockpit's own override files**, and in them only the order, the name and "hidden" of the
  entries; everything else in a file stays as it is, also what an administrator or another tool
  wrote there. A file changed meanwhile is not written, and the tab reads the menu again; a file
  that is not valid JSON is shown and left alone; settings for entries that no longer exist are
  listed and can be removed.
- **Helper:** `host-settings.py menu show` (no root, as the user whose menu it is) reads the menu
  as Cockpit's bridge does. `menu apply system` (root) and `menu apply user` (never as root) take
  a plan on standard input and refuse it whole, writing nothing, when it holds anything else: an
  override file can also start programs in every Cockpit session (`bridges`) or loosen a page's
  protection (`content-security-policy`).
- **Backups:** before a change for all users, the files as they were are kept in
  `/var/lib/cockpit-host-settings/backup/menu/` (root only), the last five times. Removing the
  package removes them with its state. Cockpit's override files stay, as Cockpit's own: to give
  Cockpit its own menu back, undo the changes in the tab before uninstalling.
- **Limits:** the tab changes the entries of the menu, not what Cockpit's own pages show, and
  makes no headings or groups of its own: Cockpit has its three groups, and an entry stays in its
  group. With a Cockpit older than 332, such as Ubuntu 24.04's own (314) without the backports,
  it lists the entries under the names of their manifests, in English: only from 332 on does
  Cockpit's bridge serve the translations of the menu. Debian 13 (337), Ubuntu 26.04 (360), the
  RHEL family (356) and the backports show them translated. Cockpit's settings in `cockpit.conf`
  are not there yet.
- **Tested** with the bridge of Ubuntu's Cockpit 314 (job `e2e`) and of Rocky Linux 9 and 10 with
  SELinux enforcing (job `e2e-el`): what it serves after changes for all users and for one user,
  and an override file that stays when the package is removed. In the shared suite (workflow
  `e2e-suite`), with Cockpit from the backports in Chromium: the tab as an administrator in
  English and as a user without administrative access in German, and the navigation after
  "Reload Cockpit".
- **Update:** nothing to do. The notifier, `last.json` (format 1) and the status are as in 0.3.0,
  and Cockpit's menu stays as it is until it is changed in the tab. Going back to 0.3.0 leaves the
  menu as set, without the tab to change it.
- **README, AppStream and package description:** they name the Cockpit tab, and the README
  explains it in a section of its own, "Cockpit's menu". The pictures show this version, the tab
  bar and the Cockpit tab among them.

## 0.3.0 – 2026-11-01

A check that the target profile names counts only when its add-on reports it, a check that is not
supported is no longer possible, and a channel that failed stays a failure until it works again: a
run with nothing to send no longer makes it look fine.

- **Named checks:** where the profile expects a check (`security/exposure`) and its add-on answers
  without it, that check is a gap of its own: one message "Check no longer possible · Security
  Monitor · exposure" with "the expected check is not reported", and one "Check possible again"
  once the add-on reports it checked and in time. Until now such a check was taken as not
  applicable and told nothing. Two such checks of one add-on are two gaps. A check the add-on
  reports as not applicable keeps its reason, a skip that runs leaves the check out until its
  day, and an add-on that is not installed, cannot be read or answers without access keeps its own
  message, without a second one for its checks. An add-on expected alone is judged as before.
  Neither message resolves a finding or makes one new.
- **Not supported is no longer possible:** an expected check the add-on cannot run on this system
  ("the check is not supported on this system") and an expected add-on installed in a version
  without the status entry ("this version of the add-on reports no status") are told once as
  well; up to 0.2.0 they kept what was told. After the update each such gap is told once; nothing
  told before is told again, and the findings in `last.json` stay as they are.
- **Page:** the target profile shows below the coverage of a check why it is not checked: "Expected
  check is not reported", or the add-on's reason.
- **Tests:** the shared answers of Status Board for named checks (`ext-expect-*.json`), taken over
  byte for byte into `test/fixtures/board`, run through the notifier for every case.
- **Fix, a failure forgotten by the next run:** when ntfy took a message and e-mail did not, the
  watchdog heard of the failure once, and the next run, with nothing to send, signalled success
  again. Now each channel keeps its own health in `last.json` (`channels`), judged in every run
  whether it has something to send or not. A channel that did not accept a message or a test
  stays failing, in the status and in the watchdog's signal ("a channel has not worked since it
  failed"), until it accepts a message again or a test on the page ("Check connection", "Send a
  test message"). That ends it once, with one recovery in the journal, in the status and at the
  watchdog, and only for that channel. The channel that took the message does not get it twice.
- **A result belongs to its target:** each result keeps the target it was made with (ntfy's server
  and topic, the e-mail address; never the token). A test that ran with settings changed since, or
  a new address, ends no failure, and a channel not confirmed with its settings shows as not
  confirmed, never as working. A channel taken out of the settings no longer counts; that is
  recorded as a change, not as a repair.
- **Status:** the item "Last message" gives way to one item per channel, `ntfy` and `mail`. The
  page shows each channel's state in its card, the overview names a failing channel, and the page
  and the README tell a run, a channel accepting a message and a person reading it apart.
- **`last.json`** keeps format 1. A file of 0.2.0 or 0.1.0 is read on: a channel that did not take
  the last message stays failing, one that took it is not confirmed yet, since those versions
  kept no target. Going back to 0.2.0 keeps the new records, and what 0.2.0 sent is taken in when
  this version comes back. The update from 0.2.0, and back to it, is tested in CI as well.
- **README, AppStream and package description:** they name the target profile, the coverage
  messages and the watchdog besides the messages about findings, and say that neither a channel
  that accepted a message nor a quiet watchdog shows that someone read it. The pictures show this
  version, with each channel's state.
- **Releases:** the release workflow waits for the shared suite (workflow `e2e-suite`, the three
  products together) to pass for the commit it releases, and every pull request runs it too. CI
  also tests the update from 0.1.0.

## 0.2.0 – 2026-10-26

Each finding is told on its own, a target profile says what a server is expected to check, and an
external watchdog notices when the notifier itself stops.

- **Each finding on its own:** where an add-on lists single findings (Security Monitor 0.4.0 does
  for every port the internet reaches), the notifier compares them one by one, judged as Status
  Board does. A second dangerous port in an item that is a danger already gets its own message
  ("Danger · Security Monitor · 6379/tcp"). A finding is "OK again" only when a complete list,
  from a check done in full and in time, no longer has it; a check done in part, failed, without
  access or out of date resolves nothing. An accepted finding (`accepted_until`) stays quiet, the
  end of its acceptance is told once, and a finding back within 30 days is told as "again".
  Add-ons that list no findings are compared per item as before.
- **Target profile:** `/etc/cockpit-host-settings/profile.conf` names the server's roles (`web`,
  `database`, `build`, `bastion`), the add-ons and checks it is expected to have besides, and
  checks left out on purpose, each with a reason and perhaps an end date. It is set up in a new
  section of the Notifications tab (administrative access) or with the helper's `profile` verbs,
  written line by line with a backup. Host Settings sends it in its status, where Status Board
  0.3.0 reads it for this server.
- **Coverage messages:** with a profile, one message "Check no longer possible" when an expected
  add-on or one of its checks failed, has no access, is not set up, cannot be read or is not
  installed, and one "Check possible again" once it is checked again. The first run after a
  profile is set up names its gaps once. Without a profile nothing changes.
- **Watchdog:** optional and off by default. After every run, a signal to Healthchecks or to a
  push monitor of Uptime Kuma: success only once the run is done and its state saved, failure
  when a message did not reach a channel set up (the run still exits 0) or the run could not
  finish. A notifier that hangs, is killed or whose timer is off sends nothing, so the watchdog
  raises the alarm. A failed signal never resets a finding or sends a message again. The address
  is a secret: it goes to the helper on standard input, lives in
  `/etc/cockpit-host-settings/heartbeat.conf` (root, 0600), reaches the notifier as a systemd
  credential and is never shown. `https://` with the usual checks, plain `http://` only to a
  private address; no redirects; at most 3 tries within 40 seconds. A watchdog alone is enough to
  switch on the regular check, and the status has an item `heartbeat`. Tested against Uptime Kuma
  2.5.7; Healthchecks only against a stand-in that gives its documented answers.
- **Fix, OK again without a check:** an item in state `none`, exit 77 and an answer that left
  items out were told as "OK again". They now keep what was told. An add-on removed while it had
  told problems gives one "No longer checked" instead of an "OK again" per finding.
- **Fix, broken findings data:** a findings list that breaks the rules was left out and the item
  compared as a whole, so an open finding was closed and told as "OK again". Now broken or missing
  findings data, also the loss of the whole part or going back to an add-on version without
  findings, keeps the known findings as they are (open or accepted) until a readable list comes.
  An item with broken data can get worse, never better, and the other items of the answer are
  compared as usual.
- **Fix, complete lists:** a list of findings is complete only when its own `total` agrees, as on
  Status Board 0.3.0: `"complete": true, "total": 1, "list": []` is never complete. The shared
  answers of the board's tests are copied byte for byte.
- **`last.json`** keeps format 1. A file of 0.1.0 is read as before: no new summary and no message
  again after the update, and findings no more severe than what was told for their item are taken
  as told.
- **Menu:** the entry moves to the end of System, in one block with the other Azentrius add-ons.
  Searching the menu for "azentrius" finds them all, and Cockpit's Help menu links the README.
- **Systems:** the `.rpm` is installed and checked on Rocky Linux and AlmaLinux 9 and 10, and the
  end-to-end test runs in Rocky Linux 9 and 10 VMs with SELinux enforcing as well.
- **Install:** the README and the release notes name the package repository first again.
- **Tested together:** Status Board 0.3.0, Host Settings 0.2.0 and Security Monitor 0.4.0, with
  their real packages in the new end-to-end test of the suite (workflow `e2e-suite`): a real scan,
  the real notifier and ntfy, and a real Cockpit with a second host, on a throw-away machine.
  Single findings of exposed ports need Security Monitor 0.4.0 or newer, the target profile on the
  board Status Board 0.3.0 or newer.
- **Older add-ons:** the status contract stays at schema 1 and the new parts are optional. Add-ons
  in older versions still work and are compared per item as before; Status Board shows their items
  as "summary only".

## 0.1.0 – 2026-10-23

First version: messages through ntfy, e-mail or both when an Azentrius add-on on a server needs
attention.

- **The notifier** reads the status verbs of the Azentrius add-ons on its server every 5 minutes
  (`cockpit-host-settings-notify.timer`, off until set up from the page), judges every answer as
  Status Board does, and sends a message when a finding turns to a warning or a danger, when a
  danger becomes a warning, and when it is OK again. It compares every finding on its own, so a
  second finding in an add-on that is already a warning is told as well; the same change of the
  same finding comes at most once an hour. An add-on whose status cannot be read is a finding of
  its own. The first run after setting up sends a summary of what the add-ons report then.
- **Channels:** ntfy (any server; JSON to its root URL, the token as a header) and e-mail through
  the local mail server on `localhost:25`. A message that could not go out anywhere is sent
  again on the next run. Messages hold only what the add-ons report, their names and the
  server's name, in English or German.
- **The page** (tab Notifications) sets up the channels, the language and the regular check, and
  shows the add-ons as last read. For ntfy it shows the commands the ntfy server needs for this
  server's user, topic and token (Host Settings does not set up the server), and "Check
  connection": reachable, encrypted, the token may publish, the topic is closed to anyone
  without a login (read once a day by the timer as well; the try to send without a login only on
  request), and what the token may do.
- **No root for the notifier:** it runs as the system user `cockpit-host-settings` and gets the
  ntfy token from systemd as a credential (`LoadCredential=`, from
  `/etc/cockpit-host-settings/ntfy.token`, root, 0600). The page hands the token to the helper on
  standard input and never shows it.
- **Status contract:** Host Settings reports its own state (channels, last message, protection of
  the topic, last run) to Status Board and as the icon in Cockpit's menu.
- **Tested** in CI with the package and its real units against ntfy 2.32 and postfix, on Python
  3.8 and 3.12, installed on Debian 13 and Fedora 43, and the page in a browser in both themes,
  both languages and at phone width.
