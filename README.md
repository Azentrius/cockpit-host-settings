# Host Settings

A [Cockpit](https://cockpit-project.org) add-on that sends a message through
[ntfy](https://ntfy.sh), e-mail or both when an Azentrius add-on on a server needs attention: when
a finding turns to a warning or a danger, when it is OK again, and when a check the server's
target profile expects can no longer be made. It reads what
[Cron Jobs](https://github.com/Azentrius/cockpit-cronjobs),
[Image Update Monitor](https://github.com/Azentrius/cockpit-image-update-monitor),
[Update Gaps](https://github.com/Azentrius/cockpit-update-gaps),
[Security Monitor](https://github.com/Azentrius/cockpit-security-monitor) and any other add-on with
the shared status contract report on the same server, the way
[Status Board](https://github.com/Azentrius/cockpit-status-board) shows them, and gives Status
Board the target profile. An external watchdog can get a signal after every run, so that a
notifier that stops is noticed.

Host Settings is installed on every server. Its notifier runs as a user of its own, never as
root. The page sets up the channels, the target profile and the watchdog, shows what the ntfy
server needs for this server and checks that the topic is closed to anyone without a login. A
channel that accepted a message, or a quiet watchdog, shows that the notifier works, not that
someone read the message (see [Messages](#messages)). A second tab, Cockpit, arranges Cockpit's
own menu for all users or just for yourself (see [Cockpit's menu](#cockpits-menu)); Cockpit's
other settings (`/etc/cockpit/cockpit.conf`) are to follow there.

![Overview with the regular check and the last message, ntfy with the channel's state and the last check of the connection](docs/img/overview.png)

| ![The same page in the dark theme](docs/img/overview-dark.png) | ![The page on a phone](docs/img/mobile.png) |
|---|---|
| ![ntfy: server, topic, token, the last check, the commands for the ntfy server](docs/img/ntfy.png) | ![The add-ons of the server as the notifier read them](docs/img/addons.png) |

**Contents**

- [What it does](#what-it-does)
- [What it does not do](#what-it-does-not-do)
- [Messages](#messages)
- [Cockpit's menu](#cockpits-menu)
- [How it works](#how-it-works)
- [Security model](#security-model)
- [Requirements](#requirements)
- [Install, update, uninstall](#install-update-uninstall)
- [Setting up](#setting-up)
- [Operation and troubleshooting](#operation-and-troubleshooting)
- [Translations](#translations)
- [Development](#development)
- [Releasing](#releasing)
- [Known limits](#known-limits)
- [License](#license)

---

## What it does

- **Reads every add-on's status** as Status Board does: the same checks of every answer, the same
  states; an item past its `stale_after` counts as a warning, and an add-on whose status cannot be
  read is a warning of its own.
- **Tells changes, finding by finding:** a finding that turns to a warning or a danger, a danger
  that becomes a warning, a finding that is OK again or no longer reported. A second finding in an
  add-on that is already a warning is told as well. Where an add-on lists the single findings
  behind an item (each port reachable from the internet, say), each one is told on its own, also
  while the item stays a danger, and again if it comes back; an accepted finding stays quiet until
  its acceptance ends, and one counts as resolved only when a complete check no longer finds it.
  What cannot be checked is never taken as OK:
  a finding the add-on cannot judge for now, or one missing from an answer that left items out,
  keeps what was told, and an add-on that is no longer installed is told as "no longer checked".
  The same change of the same finding comes at
  most once an hour, so a flapping finding does not flood the phone. The first run after setting
  up sends a summary of what the add-ons report then.
- **ntfy:** any ntfy server, with a token (recommended) or without. Danger comes with a high
  priority, warnings with the default one, "OK again" with a low one.
- **E-mail:** handed to the mail server of the server itself on `localhost:25` (postfix or exim,
  for example), which delivers or relays it.
- **Keeps each channel's health:** ntfy and e-mail are judged on their own, also in runs with
  nothing to send. A channel that did not accept a message or a test stays failing until it
  accepts a message again, or a test on the page ("Check connection", "Send a test message"),
  with the settings set now; neither a run with nothing to send nor a new address alone ends it.
  A channel not yet confirmed with its settings is shown as not confirmed, never as working; one
  taken out of the settings no longer counts.
- **Checks the way to ntfy** ("Check connection"): the server answers, the connection is
  encrypted, the token may publish, the topic is closed to anyone without a login for reading
  and, on request, for sending, and the token may not read.
- **Shows the commands for the ntfy server:** the user, its write access to the topic and the
  token this server needs, ready to copy. Host Settings does not set up the server itself.
- **Knows what the server is expected to check** (its target profile): its roles (`web`,
  `database`, `build`, `bastion`), the add-ons they expect, more add-ons if you add them, and
  single checks left out on purpose, with a reason and, if you like, an end. When an expected
  add-on or check can no longer be checked (not installed, failed, no access, not set up, not
  supported, status not readable), one message says so, and one more when it can again. A check
  the profile names (`security/exposure`) counts only when its add-on reports it: one it does not
  report, a misspelled one included, is told the same way ("the expected check is not reported");
  while the add-on itself cannot be read, its own message stands for its checks. Add-ons the
  profile does not expect give no such message, and neither message resolves a finding. A profile
  that gets lost (its file missing, unreadable or damaged) is told once itself, and so is its
  return.
- **Tells an external watchdog that it works** (optional): after every run a signal to
  [Healthchecks](https://healthchecks.io/) or a push monitor of
  [Uptime Kuma](https://github.com/louislam/uptime-kuma), success once the run is done and its
  state saved, failure when it could not run or a channel set up is failing, in every run until
  that channel accepts a message or a test again. The watchdog raises the alarm when a failure
  comes or the signals stop, so a notifier that hangs, fails or is switched off does not go
  unnoticed.
- **Reports its own state** through the status contract: Status Board shows whether messages are
  set up, whether each channel works (it accepted the last message or a test, it is failing since
  a given time, or it is not confirmed yet), whether the topic is closed, whether the watchdog
  took the last signal, whether the target profile is lost and when the notifier last ran, and reads the server's target profile from
  it; Cockpit's menu shows it as an icon.
- **Arranges Cockpit's menu** (tab Cockpit): the order and the names of the entries in Cockpit's
  navigation and which of them it shows, for all users or just for yourself, through Cockpit's own
  override files. See [Cockpit's menu](#cockpits-menu).

## What it does not do

- It makes no checks of its own: it says only what the add-ons say, and only on its own server.
- Nothing comes while the server is off or cannot reach the ntfy server or its mail server. A
  watchdog notices that its signals stop; Status Board on the bastion shows such a server as
  unreachable.
- It is no watchdog itself: one has to run elsewhere (Healthchecks, Uptime Kuma), outside what
  fails together with the server.
- It does not install, configure or run an ntfy server.
- E-mail needs a mail server that accepts mail on `localhost:25`. A `sendmail` command alone
  (nullmailer, msmtp, dma) is not used.
- It holds no settings of the other add-ons; each keeps its own.

## Messages

A message holds only what the add-ons report, their names and the server's name, in English or
German (a setting on the page). For example:

```
web1: Cron Jobs, Failed runs

Danger · Cron Jobs · Failed runs (2)
backup, mail

Host Settings on web1
```

Several changes in one run come as one message ("web1: 3 changes"). A message that could not go
out on any channel is sent again on the next run. One that a channel took is not sent again, also
not to a channel that failed: that channel misses it and stays failing until it accepts a message
or a test.

A run, a channel that accepts a message and a person who reads it are three different things. A
run reads the add-ons every 5 minutes and sends a message only when something changed. A channel
has accepted a message when the ntfy server or the mail server of this server took it. Whether
anyone read it, neither Host Settings nor the watchdog can tell: a quiet watchdog says that the
notifier runs and its channels accept messages, not that someone took note.

## Cockpit's menu

The tab **Cockpit** arranges the menu on the left of Cockpit, its navigation, on this server: the
order of the entries, their names, and which of them it shows. Every page has its entry there,
Cockpit's own (Overview, Logs, Services, Terminal and so on) and those of the add-ons, in Cockpit's
three groups Apps, System and Tools. The tab lists them under the names the navigation shows,
translated as there (with a Cockpit older than 332 in English, see [Known limits](#known-limits)).

![The Cockpit tab: who sees the changes, a broken override file named, and the entries of System with their state and the buttons to move, rename and hide them](docs/img/menu.png)

- **For all users, or just for me.** "For all users" needs administrative access and writes
  `/etc/cockpit/<folder>.override.json`: everyone on this server sees the change, unless their
  own setting says otherwise. "Just for me" writes `~/.config/cockpit/<folder>.override.json` in
  your own account and runs as you, without administrative access. A user without administrative
  access has only this choice and sees what is set for all users without being able to change
  it. Your own setting wins over the one for all users. `<folder>` is the page's folder below
  `/usr/share/cockpit`, which is not always its name: Overview, Logs, Services and Terminal are
  in `systemd`.
- **Only Cockpit's own override files.** Cockpit reads these files itself
  ([manifest overrides](https://cockpit-project.org/guide/latest/packages.html)). The tab writes
  into them only the order, the name and "hidden" of the entries in `menu`, `tools` and
  `dashboard`, and keeps everything else in a file as it is, also what an administrator or
  another tool wrote there. Nothing else of Cockpit changes.
- **Collected, then saved together.** "Move up" and "Move down" (buttons, also with the keyboard),
  "Rename", "Hide" and "Show" collect changes; "Save changes" lists them in words and writes them
  in one go. When a file was changed meanwhile, nothing is written and the tab reads the menu
  again. A file that is not valid JSON is shown and left alone. Settings for entries that no
  longer exist (an update renamed one, a page was removed) are listed and can be removed.
- **Backups.** Before a change for all users, the file as it was is kept in
  `/var/lib/cockpit-host-settings/backup/menu/<time>/` (root only), the last five times. A file
  that a change leaves empty is removed.
- **Reload.** Cockpit reads its menu when it loads: after saving, "Reload Cockpit" (or F5) shows
  the change. Nothing restarts, and logging in to Cockpit is not affected.
- Moving an entry before Overview makes it the page Cockpit opens after the login; the tab says
  so. A name set here is fixed text: Cockpit does not translate it.

What it cannot do:

- Change what Cockpit's own pages show: only their entries in the menu.
- Make headings or groups of its own: Cockpit has its three groups, and an entry stays in its
  group. Entries next to each other are a group only by their order.
- Show for one user what is hidden for all users.
- Change the menu of another server from here: the settings apply to the server the tab runs on.
  Open the tab on the other server (through Cockpit's host switcher, say) to change its menu.

The same on the console, for the scripts of an administrator: `host-settings.py menu show` as the
user whose menu it is, `sudo … menu apply system` and `… menu apply user` with the changes on
standard input ([docs/INTERNALS.md](docs/INTERNALS.md), "Cockpit's menu").

## How it works

- `cockpit-host-settings-notify.timer` starts the notifier every 5 minutes. It finds the add-ons in
  `/usr/share/cockpit/*/manifest.json` (section `azentrius.status`), runs each status command as
  `COMMAND status --lang en|de`, judges the answers with the rules of Status Board, compares every
  finding with what it told last, sends one message for the changes and writes its state to
  `/var/lib/cockpit-host-settings`.
- With a watchdog set up, each run that holds the notifier's lock ends with its signal: success
  only after the state is written, failure when the settings cannot be read, the add-ons cannot be
  collected, the state cannot be written or a channel set up is failing. A run that finds another
  one running sends nothing.
- "Check connection", "Send a test message" and "Send a test signal" run in
  `cockpit-host-settings-test@ntfy.service`, `@mail.service` and `@heartbeat.service`, as the same
  user as the notifier and under its lock. The result of the first two counts for the channel's
  health, for the address it was made with.
- The page calls only the fixed verbs of `/usr/lib/cockpit-host-settings/host-settings.py`: the
  settings in `/etc/cockpit-host-settings/notify.conf`, the token, the watchdog, the timer, a run
  now, the checks, the target profile in `/etc/cockpit-host-settings/profile.conf`.
- The Cockpit tab runs `host-settings.py menu show` as the user who is logged in: it reads the
  pages' manifests and the override files of both scopes the way Cockpit's bridge does. Saving
  runs `menu apply system` (through the dialog, with administrative access) or `menu apply user`
  (as the user), with the changes on standard input.
- Paths, verbs, formats and every step in detail: [docs/INTERNALS.md](docs/INTERNALS.md).

## Security model

- **The notifier never runs as root.** It runs as the system user `cockpit-host-settings`, hardened
  (`systemd-analyze security`: 1.5), and may write only its state. A status command runs only when
  it lies below `/usr/lib/cockpit-NAME/` and it and its folders belong to root and nobody else can
  change them.
- **The token** goes from the page to the helper on standard input, lands in
  `/etc/cockpit-host-settings/ntfy.token` (root, 0600), and reaches the notifier as a systemd
  credential (`LoadCredential=`). It leaves the server only as the `Authorization` header of a
  request to the ntfy server set up; redirects are not followed. The page never shows it.
- **The watchdog's address** is a secret as well: whoever knows the ping or push URL can report
  runs and keep the alarm quiet. It goes from the page (a password field) to the helper on
  standard input, lands in `/etc/cockpit-host-settings/heartbeat.conf` (root, 0600) and reaches
  the notifier as a systemd credential; it is in no output, log, state file, status or process
  argument, and the page shows only that it is set up. `https://` is checked as usual
  (certificate and host name); plain `http://` is taken only for an IP address of a private
  network (10/8, 172.16/12, 192.168/16, 100.64/10, fc00::/7, loopback), such as a watchdog reached
  through WireGuard, so that the address never crosses the internet in the clear. Redirects are
  not followed; a signal gets at most 3 tries of 10 seconds, 40 seconds in all.
- **The page** changes something only through its dialog, with administrative access. Everything an
  add-on reports reaches the page and the messages as text, cut and cleaned of control and
  bidirectional characters.
- **Sending without a login** is tried only when you press "Check connection" (the page says so
  first); should the topic accept it, that message itself is the warning.
- **The target profile** is readable by everyone (0644): Status Board and the status verb read it
  without root, and the notifier as well. It holds roles, add-on and check names and the reasons
  you write, nothing secret.
  Only root changes it, through the helper's fixed verbs; the page does so only through its dialog.
- **Cockpit's menu:** an override file can do more than the menu. Through `bridges` it can start
  programs in every Cockpit session, through `content-security-policy` loosen a page's
  protection. The helper therefore writes only the order, the name and "hidden" of menu entries,
  checks every folder, key, number and name, and refuses a plan that holds anything else. "For all
  users" goes only through the dialog with administrative access; "Just for me" runs as the user,
  changes only that user's own files, and follows the same rules.

## Requirements

- Cockpit 264 or newer, Python 3.8 or newer, systemd 247 or newer (`LoadCredential=`), `ss`
  (iproute2).
- For e-mail: a mail server listening on `localhost:25`. The RHEL rebuilds do not install one as
  they come: `sudo dnf install postfix && sudo systemctl enable --now postfix` delivers locally.
- For ntfy: an ntfy server the server can reach. With `auth-default-access: deny-all` on that
  server and a token for this server's user, nobody else can read or send to its topic.

### Supported systems

What CI really runs, and what is expected but not tested. A package that installs is not a tested
system by itself.

| | Systems | What is checked |
|---|---|---|
| **Tested** | Ubuntu 24.04 (GitHub runner) with systemd, ntfy 2.32 in Docker and postfix | the package with its real units, listed by Cockpit (job `e2e`): the page's commands on the ntfy server as shown, "Check connection" against a topic closed without a login and an open one, the first run's summary through ntfy and e-mail, a change told once, a run without a change silent, a target profile's gaps and an expected add-on that goes away told once each, e-mail failing while ntfy takes a message and staying a failure until a test message, the status as `nobody` with the profile, switching off, the token in no file but its own and in no log, Cockpit's menu as the bridge of Ubuntu's Cockpit 314 serves it after changes for all users and for one user, removing the package; the update from 0.1.0 and 0.2.0 and back to 0.2.0 (job `upgrade`) |
| **Tested** | Debian 13 with its Cockpit 337 and Ubuntu 26.04 with its Cockpit 360, in VMs, with ntfy 2.32 in the distribution's Docker and postfix | the same as job `e2e`, then the page in a Cockpit session in Chromium: as an administrator in English both tabs and a test message by e-mail, as a user without administrative access in German the summary and the Cockpit tab, the entries under the names Cockpit's navigation has, no JavaScript errors (job `e2e-vm`, `tools/vm.sh`, `test/e2e/session.py`) |
| **Tested** | Rocky Linux 9.8 and 10.2 (for RHEL 9 and 10) in a VM with SELinux enforcing, ntfy 2.32 in Podman and postfix | the same as job `e2e`, with the `.rpm` and the distribution's Cockpit, and no SELinux denial from before the install to after the removal; the update from 0.1.0 (job `e2e-vm`). The page itself is not opened there. |
| **Tested** | Ubuntu 24.04 (GitHub runner) with Cockpit from the backports, Security Monitor and Status Board, in Chromium | the notifier with the real findings of Security Monitor, and the Cockpit tab in a real Cockpit: as an administrator in English and as a user without administrative access in German, the changes in Cockpit's navigation after "Reload Cockpit", a change just for one user only in that user's navigation (workflow `e2e-suite`) |
| **Tested** | Python 3.8 and 3.12 | the notifier, the helper and the status against Status Board's own test answers (job `python-min` and `make check`) |
| **Checked** | four Ubuntu servers (24.04 and 26.04) | the status verbs of Cron Jobs, Image Update Monitor, Update Gaps and Security Monitor answer as an unprivileged user without network |
| **Package installs** | Debian 13 (`.deb`), Fedora 43 (`.rpm`) (job `test`); Rocky Linux and AlmaLinux 9 and 10 (`.rpm`, for RHEL 9 and 10; job `install`) | the package installs with the distribution's own dependencies, creates its user, runs the notifier as that user, answers the status as `nobody` and removes cleanly. No Cockpit or systemd runs there. |
| **Expected, untested** | Debian 12, Ubuntu 22.04 and the versions of Ubuntu between the tested ones, Fedora, RHEL 9 and newer, with Cockpit 264 or newer | the page in a real Cockpit there |

## Install, update, uninstall

Install it on every server that should send messages.

**From the Azentrius package repository** (Debian, Ubuntu, Fedora, RHEL). Set up
[packages.azentrius.com](https://packages.azentrius.com) once:

```bash
# Debian and Ubuntu
curl -fsSLO https://packages.azentrius.com/azentrius-repository.deb
sudo apt install ./azentrius-repository.deb
sudo apt update

# Fedora and RHEL
sudo rpm --import https://packages.azentrius.com/azentrius.asc
sudo dnf install https://packages.azentrius.com/azentrius-repository.rpm
```

Then install **Host Settings** in Cockpit under **Applications** (with administrative access), or
on the console with `sudo apt install cockpit-host-settings` or
`sudo dnf install cockpit-host-settings`. The system's updates keep it current. The repository
takes a package only after checking that this repository's release workflow built it, and signs
it. Which systems are tested how: [Supported systems](#supported-systems).

**From the files of a release.** Every
[release](https://github.com/Azentrius/cockpit-host-settings/releases) has the `.deb` and the
`.rpm`, `SHA256SUMS` and a signed build provenance. Download the package for your system and
`SHA256SUMS`, check that the download is complete and that this repository's release workflow
built it, then install it:

```bash
sha256sum --ignore-missing -c SHA256SUMS
gh attestation verify cockpit-host-settings_X.Y.Z-1_all.deb --repo Azentrius/cockpit-host-settings
sudo apt install ./cockpit-host-settings_X.Y.Z-1_all.deb    # or: sudo dnf install ./cockpit-host-settings-X.Y.Z-1.noarch.rpm
```

To update, install the package of a newer release the same way.

**From the source.** Build the packages yourself with `make packages` (needs dpkg-deb and rpmbuild)
and install the one for your system from `dist/`.

The package creates the user `cockpit-host-settings`, an empty token file and the state folder;
the regular check stays off until it is set up on the page.

**Uninstall:** `sudo apt remove cockpit-host-settings` or `sudo dnf remove cockpit-host-settings`.
Removing the package removes its state, the backups of Cockpit's menu among it, and keeps the
settings, the token and the user. Cockpit's menu stays as it was set: the override files in
`/etc/cockpit` and `~/.config/cockpit` are Cockpit's own. To give Cockpit its own menu back, undo
the changes in the Cockpit tab before uninstalling, for all users and in each user's "Just for
me".

## Setting up

1. **ntfy:** "Set up ntfy" with the server's address and a topic (the page suggests
   `cockpit-<server name>`). On the ntfy server, run the commands the page shows:

   ```bash
   ntfy user add cockpit-web1
   ntfy access cockpit-web1 cockpit-web1 write-only
   ntfy token add --label="Host Settings web1" cockpit-web1
   ```

   and set the token on the page. For the ntfy app, a user that may read the topics of every
   server: `ntfy access READER 'cockpit-*' read-only`. "Check connection" then shows whether
   everything is as it should be.
2. **E-mail:** "Set up e-mail" with a recipient, then "Send a test message".
3. **A watchdog** (optional, outside this server): in Healthchecks a check, or in Uptime Kuma a
   monitor of type Push, then "Set up a watchdog" with its ping or push URL and "Send a test
   signal". The notifier runs every 5 minutes, up to 40 seconds late, and signals at the end of a
   run; so that one late or missed run raises no alarm and two in a row do, set:

   | Watchdog | Setting |
   |---|---|
   | Healthchecks | Period 5 minutes, Grace 7 minutes |
   | Uptime Kuma (Push) | Heartbeat interval 720 seconds, Retries 0 (with Retries 1, a single failure waits for the next run) |

   The same on the console: `sudo /usr/lib/cockpit-host-settings/host-settings.py heartbeat set healthchecks`
   (or `uptime-kuma`), paste the URL, Enter and Ctrl-D (so that it stays out of the shell's
   history), then `sudo … heartbeat test`. A watchdog alone is enough for the regular
   check; ntfy and e-mail are not needed for it. The watchdog itself should be watched from
   somewhere else again.
4. **The regular check:** "Set up the regular check". The first run sends the summary.
5. **The target profile** (optional): "Set up a profile" under Target profile, and choose the
   server's roles. Every server is expected to have Host Settings, Update Gaps, Security Monitor
   and Cron Jobs; the roles add to that:

   | Role | Also expected |
   |---|---|
   | `web` | Image Update Monitor |
   | `database` | Image Update Monitor |
   | `build` | nothing more |
   | `bastion` | nothing more that reports a status (Status Board, which runs there, has no status of its own) |

   For example, four servers with their roles:

   | Server | Role | Expected |
   |---|---|---|
   | web1 | `web` | Host Settings, Update Gaps, Security Monitor, Cron Jobs, Image Update Monitor |
   | web2 | `web` | the same |
   | bastion | `bastion` | Host Settings, Update Gaps, Security Monitor, Cron Jobs |
   | ci1 | `build` | the same |

   The same on the console, with administrative access (each change keeps the file as it was in
   `profile.conf.bak`):

   ```bash
   sudo /usr/lib/cockpit-host-settings/host-settings.py profile roles web       # web1, web2
   sudo /usr/lib/cockpit-host-settings/host-settings.py profile roles bastion   # bastion
   sudo /usr/lib/cockpit-host-settings/host-settings.py profile roles build     # ci1
   # more than the roles expect: an add-on, or one check of an add-on (which the add-on must
   # report, else it is a gap of its own)
   sudo /usr/lib/cockpit-host-settings/host-settings.py profile expect add security/exposure
   # a check left out on purpose (always add-on/check, never an add-on alone), until a day if
   # you like; the reason on standard input
   echo "CrowdSec instead" | sudo /usr/lib/cockpit-host-settings/host-settings.py profile skip add security/fail2ban
   echo "network data off for now" | sudo /usr/lib/cockpit-host-settings/host-settings.py profile skip add update-gaps/cve 2026-12-31
   /usr/lib/cockpit-host-settings/host-settings.py profile show
   ```

   The next run of the notifier tells once what cannot be checked right now. Without a profile,
   Status Board counts every installed add-on as expected and says the server has no target
   profile.

![Check connection: reachable, encrypted, the test message, closed for reading and sending, the token may only write](docs/img/check-dialog.png)

## Operation and troubleshooting

- The state of the last run: the page, or `sudo /usr/lib/cockpit-host-settings/host-settings.py show`.
- The log: `journalctl -u cockpit-host-settings-notify.service`.
- A run now: "Run now" on the page, or `sudo systemctl start cockpit-host-settings-notify.service`.
- The status for the board: `/usr/lib/cockpit-host-settings/host-settings.py status --lang en`
  (with the target profile under `profile`).
- The target profile: the page, or `/usr/lib/cockpit-host-settings/host-settings.py profile show`;
  `sudo … profile remove` takes it away again. Do not delete the file itself: a missing
  `profile.conf` counts as lost.
- "Target profile missing" or "Target profile cannot be read": `/etc/cockpit-host-settings/profile.conf`
  is gone, cannot be read by the notifier (it runs without root: the file must be UTF-8 text with
  mode 0644) or has no valid line `roles` any more. Until that is repaired, expected add-ons and
  checks are not watched; what was told about them stays remembered, so nothing is told twice
  afterwards. Put the file back (the version before the last change made on the page is in
  `profile.conf.bak`), set the profile up again on the page, or remove it there: then nothing is
  expected any more, and the warning goes.
- Switching off: "Switch off" on the page (`host-settings.py remove timer`); Status Board then shows
  Host Settings as switched off. With a watchdog, pause its check there first: the signals stop,
  and it raises the alarm once its grace time is over. The same holds for removing the watchdog
  here (`heartbeat remove`) or the package.
- The watchdog: its last answer on the page and in Status Board (item "Watchdog"); "not taken"
  with the reason (the watchdog does not know the check, too many signals, a redirect, no answer,
  certificate not valid). It never changes what the messages tell, nor a channel's health.
- A channel shown as failing: fix the cause, then "Check connection" (ntfy) or "Send a test
  message" (e-mail), or `sudo … check ntfy` and `sudo … test mail`. A run with nothing to send
  does not end it, nor does a new address alone; until then the watchdog gets a failure after
  every run. Taking the channel out of the settings stops it from counting, without calling it
  repaired.
- A topic shown as open: set `auth-default-access: deny-all` on the ntfy server and give the
  server's user write access to its topic only, then "Check connection" again.

## Translations

The page, the messages and the status come in English and German (with "Sie"). The page follows
Cockpit's language; the messages follow the setting on the page. The texts are in
`plugin/i18n.js`, `lib/hsnotify.py` (messages) and `lib/hsstatus.py` (status); the tests check that
every key exists in both languages and that the English page contains no German.

## Development

See [CONTRIBUTING.md](CONTRIBUTING.md). In short:

```bash
pip install -r test/requirements.txt   # pinned check tools: shellcheck, ruff, playwright
make check                             # every offline test (installs jsdom in test/ first)
make lint                              # shellcheck, ruff, systemd-analyze for the units
make packages                          # .deb and .rpm in dist/
python3 tools/preview/build.py         # the page with made-up data: tools/preview/out/host-settings/index.html?scenario=ready
python3 tools/preview/shoot.py         # screenshots (light, dark, phone) to docs/img; needs Playwright
```

The screenshots in `docs/img` come from the CI artifact `screenshots` of the test workflow.

## Releasing

1. Set the new version in `plugin/settings.js` (`const VERSION`) and in every `?v=` in
   `plugin/index.html`, and give the section in `CHANGELOG.md` its date, `## X.Y.Z – YYYY-MM-DD`
   (`tools/check-version.sh` checks that the three agree).
2. Merge to `main`.
3. On GitHub: Actions › **release** › Run workflow (branch `main`). The workflow checks the version,
   waits for the test workflow and the shared suite (workflow `e2e-suite`, the three products
   together) of that commit to pass, runs the tests, builds the `.deb`, the `.rpm`
   and the source archive `cockpit-host-settings-X.Y.Z.tar.gz` with `SHA256SUMS` and a signed build
   provenance, and creates the tag `vX.Y.Z` with a release whose notes come from `CHANGELOG.md`.
4. packages.azentrius.com takes the packages from the release within an hour
   ([Azentrius/packages](https://github.com/Azentrius/packages)); it leaves pre-releases out.
5. Put the released commit into the shared suite's combination,
   `test/e2e-suite/suite-manifest.json` (a pull request here; the same after a release of Status
   Board or Security Monitor), then move the pin of `suite.yml` in their `e2e-suite.yml` to the
   merged commit (see `docs/INTERNALS.md`, "The shared suite").

## Known limits

- Only add-ons on the same server, and only those that report through the status contract.
- E-mail goes only to a mail server on `localhost:25`; a `sendmail` command alone is not used,
  because the notifier's sandbox ignores the setgid bit postfix' `postdrop` needs.
- An add-on that answers its status verb with exit 77 (nothing readable without root) gives no
  message, and what was told about it before stays as it was, since nothing of it can be checked.
  Status Board shows it as a warning, "No access". When the target profile expects that add-on,
  one message says its check is no longer possible.
- The roles are a fixed catalog; a role this version does not know makes the line `roles` not
  count (the page names it). Status Board on the bastion cannot be expected: it has no status of
  its own.
- "Check connection" is tested against ntfy 2.32 and was against 2.11 before; it reads a topic
  with `poll=1&since=1m`, which older and newer servers know as well.
- The watchdog is tested against Uptime Kuma 2.5.7 (in CI, its push monitor made through its own
  API) and against a stand-in for Healthchecks' pinging API, not against Healthchecks itself. For
  Uptime Kuma 1.x the push URL is the same and the signal a GET, as 1.x needs, but untested.
- A message that one channel accepted is not sent again to a channel that failed (there is no
  queue per channel): that channel misses it, and stays failing until it accepts a message or a
  test. Retries, grouping of alarms, quiet times for maintenance and escalation are not there.
- The Cockpit tab has only the menu so far: Cockpit's settings in `cockpit.conf` and its branding
  are not there yet.
- With a Cockpit older than 332, such as Ubuntu 24.04's own (314) without the backports, the
  Cockpit tab lists the entries under the names of their manifests, in English: only from 332 on
  does Cockpit's bridge serve a page the translations of the menu (`../manifests-i18n.js`). The
  navigation itself is translated. Debian 13 (337), Ubuntu 26.04 (360), the RHEL family (356) and
  Ubuntu 24.04 with the backports show the entries in the tab translated as well.

## License

Apache-2.0, see [LICENSE](LICENSE). Third-party material (the fonts DM Sans, DM Serif Display and
Red Hat Mono, the icons from Font Awesome Free) keeps its own license and is listed in
[NOTICE](NOTICE); the test answers in `test/fixtures/board` come from Status Board under the same
license. The page contains no code from Cockpit; it uses Cockpit's API `cockpit.js` at runtime,
which Cockpit itself ships.

Please report security issues privately, see [SECURITY.md](SECURITY.md).

Made by [Azentrius](https://azentrius.com).
