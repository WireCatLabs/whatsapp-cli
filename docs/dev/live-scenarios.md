# Live scenarios

What a person checks on the real WhatsApp before a change ships. The suite never contacts WhatsApp
([TESTING.md](TESTING.md)), so these are the other half, run by hand. The `test-live` skill picks the ones a change
touches. They are also how [BACKLOG.md](BACKLOG.md) item 1, the live checks of the engine on the owner's number, gets
done. The rules for running them are shared with tg-cli and max-cli: cli-core's
[RELEASING.md, "Live checks"](https://github.com/WireCatLabs/cli-core/blob/main/docs/dev/RELEASING.md#live-checks).

**Nothing on this page names a real chat, person, number or id.** This repository is public. The scenarios name
roles. The owner pastes the results to an agent, who records them in [BACKLOG.md](BACKLOG.md) and in the release
report, `docs_ai/releases/whatsapp-cli/<version>.md` of the main checkout. `docs_ai/` is the private repository and
never part of this one.

## The rules on WhatsApp

- **Sends go to the owner's own chat**, the chat with the account's own LID (`…@lid`). The sole exception is
  the owner-run automatic one-shot regression below: two probes between two different accounts the owner
  explicitly confirms they control. No other chat is written to, including a group the owner runs.
  WhatsApp bans accounts for messages to strangers and for bulk sends.
- **The device is the main install's.** A worktree's `bin/wa` keeps its own `.wa/` folder with no device and its
  own store, and no worktree links one: a second linked device is a change to the owner's account. The main
  checkout's `bin/wa` keeps its device in `.wa/` but writes the shared WireCat store, so the scripts below read and
  count what tg and max search too. Live checks run the owner's
  installed `wa` against the owner's profile, by the owner or with the owner's yes for that run.
- **One connection per device.** The owner's `wa <profile> serve` holds it, and a command that connects goes
  through it (C1). W and C2 need `serve` stopped by the owner first and started again after; an agent never stops
  the owner's `serve`.
- **Read receipts only with the owner's yes.** `chats mark-read` tells the other side; in the own
  chat they tell no one, so that is where they run.
- **Record the shape, never the content**: exit codes, one JSON value on stdout, stderr empty or one diagnostic, the
  keys and the item counts.

## The cast, by role

| Role | What it is | May a scenario write there? |
|---|---|---|
| **Own** | the chat with the owner's own account, by its LID | yes: messages it sends itself, deleted for everyone after |
| **Owned peer** | a second, different account the same owner controls | only the two automatic one-shot probes, after confirmation |
| **Store** | the owner's local store, filled by `serve` | read only |

Only these. Never a real person's chat, not even to read it for a check.

## Scenarios

Every command runs with `--json` and a timeout.

### R — reads (no connection)

| Id | What | Commands | Puts back |
|---|---|---|---|
| R1 | reads answer from the store and exit, beside a running `serve` | `chats list --limit 3`, `messages list <Own> --limit 2`, `inbox`, `search messages`, `store status` | nothing changed |
| R2 | `doctor` reads the engine, the keys' modes and the lock | `doctor`; with `serve` running, `lock.running` is `true` and names `serve` | nothing changed |

### W — writes in the own chat (`serve` stopped)

| Id | What | Commands | Puts back |
|---|---|---|---|
| W1 | a send and its id | `messages send <Own> "<fixed test text>"`; the answer's message id | deleted for everyone in W4 |
| W2 | an edit within 20 minutes | `messages edit <Own> <id> "<fixed text>"` | deleted in W4 |
| W3 | a reaction on and off | `reactions add <Own> <id> 👍`, `reactions remove <Own> <id>` | removed |
| W4 | delete for everyone | `messages delete <Own> <id> --for-everyone` | gone |
| W5 | a read receipt, only with the yes | `chats mark-read <Own>` | cannot be unread; harmless in the own chat |
| W6 | delete for the owner only | a second send to Own, then `messages delete <Own> <id>`; the phone no longer shows it | gone from the owner's devices |
| W7 | a star on and off | `messages star <Own> <id>`; the phone shows the star; `messages unstar <Own> <id>` | unstarred |

### C — the one connection

| Id | What | Commands | Puts back |
|---|---|---|---|
| C1 | a write while `serve` runs goes through `serve` | with `serve` running, `messages send <Own> "<fixed text>"`; then `messages list <Own> --limit 1` has it, and `doctor` still shows `lock.running` naming `serve` | the message deleted for everyone |
| C2 | `serve` and `watch` end, and see a write | `watch --events` in the background, a send to Own from the phone, stop by PID; then the same with `serve` | the message deleted for everyone |
| C3 | the store from live receipt | after C2, `messages list <Own>` and `search messages` find it; `--offline` reads | the owner's store only |

### H — older history from the phone (WhatsApp open on the phone)

Record counts and yes/no only. The engine's log line per `ON_DEMAND` batch carries exactly that: how it was matched
(`session`, `session-other-chat`, `chat`, `late`, `none`), how many messages, the chunk and progress, and whether the
notification's `PeerDataRequestSessionID` and `OriginalMessageID` are the id of the request waiting at that moment. `session-other-chat` would
also say the phone answered the LID chat under another id, such as its phone number.

| Id | What | Commands | Puts back |
|---|---|---|---|
| H1 | one 50-message page comes as one `ON_DEMAND` notification or several, and the notification names the request by its id | with `WCWA_ENGINE_LOG` set to a file kept like `private.db`, `messages sync <Own> --limit 50 --no-catch-up` on an Own chat with more than 50 older messages on the phone; count the log's `on-demand history` lines for the one page, note each line's match and its two yes/no values (script: `bin/live-older-history`) | nothing: the store keeps the page; the log file is deleted after |

## Scripts the owner runs

These checks are scripts in `bin/`; most need a person at the phone. Only the owner runs them, from a terminal;
an agent never does (`WC-TEST-18`). Each takes the profile as its first argument and never picks one: without it, or
with a name that is not there, it stops and lists the profiles `session list` knows (`WC-ACCT-3`). Each runs the
main checkout's `bin/wa`, the one whose `serve` holds the device, with `--json`, `--no-input` and a `--timeout`
(`WC-LIFE-5`). Some calls differ: the restarted `serve` runs without a timeout, `live-fresh-link` runs
`session start` through `node` with a throwaway store, in human mode on the terminal so that wa draws the QR code
there, and `live-contact-write` starts the engine itself from the main checkout's build (below). Scripts ask before each step; automatic one-shot mode asks once for its complete two-send plan. They pass `--yes` only after confirmation. It prints exit
codes, counts and yes or no: never a message's text, an id or a phone number (`WC-SECR-1`). A failed `wa` call
shows only its command words, exit code and error code, since cli-core's JSON error names the chat and message it
was about (`WC-SECR-6`); `session start` is the exception, as it runs on the terminal for the owner to scan. A
closed terminal, Ctrl-C or Ctrl-\ ends a script through its `EXIT` trap. The shared helpers are in `bin/lib/live.sh`.

| Script | Covers | What it changes | How it is put back |
|---|---|---|---|
| `bin/live-oneshot-drop <receiver-profile> [--sender-profile <sender-profile>]` | one-shot queued-message persistence regression | stops receiver `serve`; two messages from the phone to Own, or automatically from Owned peer | starts `serve` again on every exit path; the owner deletes the two messages from the phone |
| `bin/live-poll-vote <profile>` | BACKLOG item 5, a vote cast by `wa`; W-style, own chat only | a poll and a vote in the own chat, through the running `serve` | the poll is deleted for everyone at the end; if the script stops early, it says to delete it from the phone |
| `bin/live-engine-smoke <profile>` | R2, W1, W4 after an engine-only change (a Go or Go-module update) | restarts `serve` on the current build; one marker sent to Own | starts `serve` again on every exit path; the marker is deleted for everyone, or the script says to delete it from the phone |
| `bin/live-older-history <profile>` | H1: one 50-message page as one `ON_DEMAND` notification or several, and whether it names the request by its id | restarts `serve` with the engine's log on; one history request from this device to the own phone | starts `serve` again as it was on every exit path; deletes the log |
| `bin/live-fresh-link <new-profile>`, or `<profile> --finish` | WA-5, a fresh `session start` keeping the history push and recording the own id | links a second device to the owner's account, after the owner types `yes`; `--finish` connects that device once more | not undone by the script: `bin/wa <new-profile> session end`, or the phone's Linked devices screen |
| `bin/live-chat-state <profile> [--sticker <file.webp>]` | BACKLOG item 5, the chat-state writes: privacy read back, mute, message pin, star (W7), chat pin, archive, mark-unread and mark-read, delete for the owner alone (W6), and a sticker from the owner's `.webp` file; own chat only | a 1-hour mute of the own chat, a marker message pinned for 24 hours and starred, the own chat pinned, archived and marked unread, and with `--sticker` one sticker, through the running `serve` | each undone in the script; the marker and the sticker deleted for the owner (the marker for everyone where that is not built); if it stops early, it says what to undo from the phone |
| `bin/live-album <profile> [--video <file.mp4>]` | WA-4, an album in the own chat, and WA-41, a sent photo's preview; own chat only | one album of a test photo and a short video in the own chat, through the running `serve` | not undone by the script, which keeps only the photo's message: the owner deletes the album from the phone |
| `bin/live-expired-file <profile> [<message-id>]` | BACKLOG item 5, a download of a file WhatsApp no longer keeps, through the phone's new upload; own chat only | one download into a throwaway folder, and a second one after the phone's new upload; if the file is gone from WhatsApp, a receipt from this device to the own phone | the folder is deleted at the end |
| `bin/live-chat-events <profile> <group>` | BACKLOG item 5, `chats events`: does the phone's history push carry a group's service messages, with their people, so the store lists them? | one history request from this device to the own phone, through the running `serve`; nothing anyone else sees | nothing to put back: the store keeps the page and its changes |
| `bin/live-forward-card <profile>` | BACKLOG item 5, forwarding a place and a contact card; own chat only | a place and a card the owner sends from the phone, and `wa`'s forward of each, all in the own chat, through the running `serve` | not undone by the script: the owner deletes the four messages from the phone |
| `bin/live-contact-write <spare-profile>` | WA-1, a contact name written from a linked device; a spare account only | one contact name in the spare account's address book, after the engine confirms the spare phone's number; no message to anyone | not undone by the script: the owner renames the contact back on the spare phone |
| `bin/fix-own-contact-name` | one-off repair of the 2026-11-08 WA-1 run: the main account's contact for its own number named `WA check …` | links the throwaway profile `fix-own` to the main account, after the engine confirms the typed main number; the account's own profile name as its own contact name, under `[lid_contact, <own LID>]` (version 1), the entry WhatsApp Web writes itself; no message to anyone | the device is unlinked and its keys and records deleted at the end, whatever happened; the throwaway history store too |

**`live-oneshot-drop`** checks whether a one-shot connection saves a queued message before `serve` restarts.
Use two linked profiles for different accounts you control to send and check automatically:

```sh
bin/live-oneshot-drop <receiver-profile> --sender-profile <sender-profile>
```

Confirm the plan once at the terminal. No phone typing is needed in this mode; opening WhatsApp on the phone
alone does not create the marker and control messages. Without `--sender-profile`, the script instead prompts
you to send both words from the phone's Message yourself chat. Both modes use the main checkout's installed build.

1. Read both accounts' LIDs from `session list`, without printing them. Automatic mode refuses missing profiles
   and profiles for the same account. Verify receiver `serve` and its engine by the device lock and process
   arguments; stop nothing if they cannot be restored the same way. For a persistent systemd user service,
   verify its MainPID and use the same service to stop and start. An implicit profile must be set by the unit's
   `WCWA_PROFILE`, with the main checkout's `WCWA_CONFIG_DIR` and `WCWA_STATE_DIR`; quoted or escaped environment
   values are refused. Transient services are refused because they may disappear when stopped.
2. Check that fresh marker and control words are absent using offline search and the selected chat's newest
   50 messages. Every read names the receiver profile and selected chat: sender rows in the shared store cannot
   count as receiver delivery. Manual mode selects Own; automatic mode selects the sender's chat.
3. After confirmation, recheck the lock and stop only the verified receiver `serve`. While it is disconnected,
   send the marker, automatically from the explicit sender or manually from the phone. Automatic sends use
   the usual CLI permissions and recipient checks; a refusal stops the check and restores `serve`.
4. Check that the receiver lock is free, run `doctor --online` once, and check again. Unknown lock metadata or
   an unexpected connection makes the result inconclusive. Count the marker **before** restarting `serve`.
5. Restore `serve` with the original arguments and diagnostic destination, then send the control. Wait 20 seconds
   and count both words again. The `EXIT` trap also restores `serve` on an early exit after stopping it, and
   restores a managed receiver through its original service; direct launches avoid starting a duplicate.

| Result | Script exit | Meaning |
|---|---|---|
| PASS | 0 | doctor succeeded; marker was present before restart and remains; control arrived |
| FAIL | 1 | marker is missing before or after restart despite a received control |
| INCONCLUSIVE / no verdict | 2 | marker appeared only after restart, control is missing, doctor/send/read failed, or receiver disconnection is unproven |

Restoration failure also returns nonzero. A pass proves this run's queued-marker persistence; it does not cover
every one-shot command or delivery timing. The final line checks that `serve` holds the lock again.
The owner deletes the two probe messages from the phone afterwards. The script changes no permissions or
recipient lists and sends no read receipts. While receiver `serve` is stopped, other incoming messages queue too.

**`live-poll-vote`** needs `serve` running, so its writes go through it and no one-shot connection takes the
device. It reads the own chat's id from `session list` (it must be in LID form) and never prints it. Then:
`polls create` with a question carrying a fresh run number and the answers `yes` and `no`; `polls show` for the
answer ids; `polls vote` for `yes`; `polls show` again after 10 s; `messages delete --for-everyone`. It prints the
votes per answer and whether the owner's vote is the chosen one, from the vote's answer and from the store.

**`live-older-history`** restarts `serve`, because the engine reads `WCWA_ENGINE_LOG` only when it starts. It finds
and checks `serve` as `live-oneshot-drop` does (the helpers are shared in `bin/lib/live.sh`), and stops nothing when
`serve` already runs with `WCWA_ENGINE_LOG` set. Then:

1. It creates the log file beside the device keys (the folder of `doctor`'s device path), mode 600, under a fresh
   run number.
2. After the owner's Enter it stops `serve` by its PID and starts it again the same way, with `WCWA_ENGINE_LOG` set
   to that file, and waits until `serve` holds the lock.
3. After a second Enter, `messages sync <Own> --limit 50 --no-catch-up` goes through `serve`: one page, which the
   engine asks the phone for with a peer message from this device to the own phone. It prints the exit code and
   `fetched`.
4. It waits 30 s for later notifications and reads the log. Then it stops the logging `serve` (only if the lock
   names the PID it started) and starts `serve` as it was, without the log. The `EXIT` trap does the same on any
   earlier exit. Signals are ignored while it puts `serve` back, so a second Ctrl-C cannot leave it half done. The
   result below is printed even when this fails.
5. It prints the log's `on-demand history` lines in order, one row each, then the totals: answers, how many of them
   were credited to the waiting ask (`session` or `chat`), messages credited, the count per match, both yes/no values
   as logged, and how many lines carry a session id equal to one of the request ids this device sent (`session`,
   `session-other-chat` and `late`). The logged yes/no compares only with the ask waiting at that moment, so a
   `late` line logs `false` although its session id is an earlier request's: one already answered (a second
   notification for it) or one that stopped waiting. Several notifications means a `late` or `none` line. Chunk order
   and progress are printed as the phone sent them, without a verdict, since their base is not known. No line at all
   is no verdict: the store may already hold the chat's start, or the phone was offline.
6. The `EXIT` trap deletes the log.

**`live-fresh-link`** refuses a profile that `session list` shows or that has device keys. It says plainly that it
links a second device and goes on only after `yes`. It runs `session start qr --timeout 15m` in human mode, with the
terminal attached and nothing redirected, so wa draws the QR code in the terminal as tg and max do; Ctrl+C there
ends the history wait, not the script. That run's own lines name the account, so only the result block is pasted.
The device keys go to the main checkout's `.wa/state`, like any profile there. The pushed history goes to a throwaway
store, removed at the end, because the store keys an account by its WhatsApp id and not by its profile: the push would
otherwise land in the owner's store. The result block holds `session start`'s exit code and the chats and messages in
that store, read afterwards with `doctor --json`: distinct rows, which can be fewer than the pushed batches held, and
whether `session list` recorded the profile's own id in LID form (the id itself is not printed). The last line is
`WA-5: PASS` only for exit 0, the own id and more than 0 chats and messages; the exit code follows it. On
every exit, Ctrl-C included, it removes the throwaway store and, while the new profile has device keys, says how to
unlink it. A store that was never created reads "nothing", not a count.

When `session start` fails but the device is linked, the result block says to run `--finish`. That refuses a profile
without device keys and one whose lock is held, and goes on only after `yes`. It asks for the device keys, not for
`session list`: a link that ended early may never have saved the account record, and the `watch` connection saves
it. It runs `watch --jsonl --timeout 5m` with stdout to `/dev/null` and the same throwaway store, so whatever the
phone still pushes, and whatever WhatsApp queued for that device, lands there and is counted the same way.
`--jsonl`, because a stdout that is not a terminal gets `--json`, which `watch` refuses. It is only for a profile
this script linked: the queued messages are gone with the throwaway store.

**`live-chat-state`** needs `serve` running, and works in the own chat only, by its LID id from `session list`,
never printed. After each step it asks the owner what the phone shows and records yes or no:

1. `account privacy show`, read only. It prints each setting that came back with its value (`everyone`,
   `contacts`, `true`, `false`: no person's data) and the phone screen to compare it with, under Settings >
   Privacy.
2. `chats mute --until 1h`, then `chats unmute`: muted on the phone, then not.
3. `messages send` of a marker with a fresh run number, `messages pin --expire-time 24h` on it, then
   `messages unpin`. 24 hours is the shortest pin, so a pin left by a stopped script ends by itself.
4. `messages star` on the marker, then `messages unstar`, scenario W7: the star on the phone, then not.
5. `chats pin` on the own chat, then `chats unpin`: at the top of the chat list with the pin icon, then not. It
   asks first, and leaves the step out (`kept`) when the own chat is pinned already, whose pin the unpin would take
   off, or when three chats are.
6. `chats archive`, then `chats unarchive`: in Archived, then back in the chat list. It comes after the chat pin,
   since whatsmeow's archive patch also unpins the chat.
7. `chats mark-unread`, then `chats mark-read`: the unread dot in the chat list, then whether it stays; the owner
   does not open the chat, which would clear the dot by itself. `wa` sends a read receipt
   only for someone else's message and the own chat has none, so `mark-read` sends nothing there.
8. `messages delete` of the marker without `--for-everyone`, scenario W6: gone from the owner's devices.
9. `messages send --sticker-file` of the `--sticker` file, then three questions: it shows as a sticker (no bubble,
   not a photo or a document), at a sticker's size, and in the file's shape, not stretched or squashed. Then
   `messages delete` of it for the owner only. Without `--sticker` the step is skipped with the line that says how
   to run it: the script ships no sticker and never picks a file. It checks only that the file exists and ends in
   `.webp`; cli-core checks the WebP header and the 500 KiB cap before anything is sent.

A step whose command the build lacks is skipped with "not built in this checkout yet". `chats mute`, `chats unmute`,
`account privacy show`, `messages star` and `unstar`, `chats pin` and `unpin`, `chats archive` and `unarchive`,
`chats mark-unread`, the `--expire-time` option of `messages pin` and the `--sticker-file` option of `messages send`
are looked up in `commands`. `messages pin`
and `messages delete` are listed in every build, so the script reads their refusal: cli-core's "this messenger
cannot pin a message", or wa's delete that is only for everyone so far, both exit 2 before anything is sent. Without delete for the owner, it deletes the marker
for everyone (W4) after an Enter. On a failure it prints the exit code and the error's code, never its message,
which can quote the chat. It ends with a table of step, answer (yes, no, failed or skipped) and the BACKLOG item 5
line a yes settles:

| Step | Settles, when yes |
|---|---|
| privacy show | "Live checks of `account privacy`", the `show` half; a match of `calls` says whether `calladd` `known` is the phone's "silence unknown callers" |
| mute, unmute | "Live checks of `chats mute`": a one-to-one chat addressed by its LID. How soon the settings keys arrive after a fresh link stays open |
| pin, unpin | "Message pins": the pin and unpin in the own chat. A group addressed by phone numbers stays open |
| star, unstar | "Live check of starring": the owner's own message in the own chat (W7). Someone else's message, in a group or a one-to-one chat, stays open |
| chats pin, unpin, archive, unarchive, mark-unread | "Live checks of `chats archive`, `unarchive`, `pin`, `unpin` and `mark-unread`": a one-to-one chat addressed by its LID. A fourth pinned chat, pinning an archived chat, and an archived chat that a newer message brings back stay open |
| mark-read | "`chats mark-read` after a `mark-unread`", for the own chat only. Yes is the pass: `mark-read` sends the read patch before the receipt. Whether a receipt in a chat with someone else clears it stays open |
| delete for you only | "Live check of delete for the owner alone": the owner's own message. Someone else's message in a group, a one-to-one chat with another person, and the saved files stay open |
| sticker, size, shape | "Stickers from a file: live check and the limits": the send to the own chat. A shape yes on a non-square file answers whether a phone shows one well; a still sticker over 100 KB answers the larger still sticker; an animated file, whether it plays without `isAnimated` |

**`live-album`** needs `serve` running, and works in the own chat only. It draws a 320×240 PNG of colour bands, so a
preview is easy to tell from a grey box. The video is the `--video` file (it must end in `.mp4`, `.m4v` or `.mov`,
since `wa` sends a file as a video by its extension), or else a 2-second H.264 test pattern made with `ffmpeg`;
without either it stops and names `--video`. Both go in one `messages send --photo … --file …` with a caption that
carries a fresh run number. The owner turns off photo auto-download on the phone first, so the photo is still
undownloaded when its preview is judged. Then it asks three questions: one album with two items; a preview on the
photo before it is opened; the photo opens and the video plays. A video with no preview is expected (BACKLOG item 5,
"No preview on a sent video"). The store keeps only the photo's message, so the owner deletes the album from the
phone. The result block ends with `WA-4: PASS` only when the album shows as one bubble and both files open; the
preview answer is reported on its own line, for WA-41. The exit code is 0 only on a pass.

**`live-contact-write`** is for a spare WhatsApp account linked as a profile in the main checkout, never the
owner's own: a bad contact change can stall contact names on every device of the account. Link the spare with
`bin/live-fresh-link <spare-profile>`, scanning with the spare phone: its history goes to the throwaway store, not
the owner's, and the device keys and account record stay. That run's `WA-5` line counts only if the spare has chats. It refuses a profile
whose lock is held, since it connects the device itself. On 2026-11-08 `spar` had been linked from the main phone,
and the name landed on the main account's contact for itself. A typed word cannot tell a spare from the main account, so the owner types the spare phone's
number, never printed, and the engine compares it with the linked account's, showing only its last four digits;
a mismatch writes nothing. The
owner types the phone number of one person the spare has a chat with but who is not saved in the spare phone's
Contacts app; it is never printed. A saved person is refused: the phone shows the Contacts app name for them, and this
write leaves that app alone. The script
starts the engine from the main checkout's build and calls `saveContact` with the name `WA check <run number>`, then
looks for that name in the contact store, which whatsmeow fills from the patch WhatsApp returns. The engine refuses
a number whose LID it does not know, and the account's own number or LID. The owner closes WhatsApp on the phone fully and opens it again, then answers
whether the chat list shows the new name, whether the contact info screen does, and whether the other contacts kept
theirs, and whether the account's own profile name changed. `WA-1: PASS` needs the write, the read-back, the chat
list answer, the other names, and the own name unchanged.

**`live-expired-file`** needs `serve` running, since the phone's answer reaches the connected engine. It downloads
one file of the own chat into a throwaway folder: the message id given as the second argument, or else the oldest
stored photo there (the oldest file when there is no photo), found with `attachments list "chat:<own>" --all`.
It prints the message's age in days, the number of files and bytes saved, the error code and reason and the time
taken, then whether the retry asked the phone, and the outcome. A download that fails per file still exits 0 with the
failure in `batch.failures`, so it reads the failure's registered reason (WC-OUT-15), never its words:

| Reason | The retry asked the phone | Outcome |
|---|---|---|
| none, a file saved, the engine's log gained a `media.reuploaded` line | yes | saved from the phone's new upload |
| none, a file saved, no new `media.reuploaded` line | no | WhatsApp still kept the file |
| none, a file saved, `serve` runs without `WCWA_ENGINE_LOG` | unknown | saved; nothing tells the two apart |
| `media.phone-timeout` | yes | the phone did not answer within 20 s |
| `media.not-on-phone` | yes | the phone no longer has it either; a path it gave anyway did not download |
| `media.phone-cannot-decrypt` | yes | the phone could not read the request; a path it gave anyway did not download |
| `media.phone-failed`, `media.phone-answer-unreadable` | yes | the phone answered with an error; a path it gave anyway did not download |
| `media.retry-failed` | yes | the phone uploaded it again, and the new copy did not download |

When the phone gave a path and the download from it failed, the message ends with why, in fixed words: the HTTP
status WhatsApp answered (`WhatsApp answered HTTP 404`), a checksum or key that did not match, a file too short, a
network error or the time running out, and whether the phone gave the expired path back. The script prints it as
"the engine said". With `WCWA_ENGINE_LOG` set, the engine also logs a `media.refetch-failed` line with the first
download's cause and the phone's result.
| `engine.stopped` | unknown | the engine stopped, while it waited or before |
| none, exit 6, `not_found` | no | no verdict: the message has no file to download |
| none, `validation_error` | no | no verdict: the store holds no keys for that file |

The `media.reuploaded` line is the engine's only sign that a saved file came from the phone's new upload: cli-core's
download answer has no field for it. The script reads `WCWA_ENGINE_LOG` from the running engine and counts those lines
before and after the download, never the log's other lines. After a download the phone's new upload served, it
downloads the file once more and prints whether that asked the phone again: it must not, since the store keeps the new
path. To see it, start `serve` with `WCWA_ENGINE_LOG` set to a
file kept like `private.db`.

**`live-forward-card`** needs `serve` running, which stores what the phone sends. It notes the newest place and
the newest single contact card in the own chat (`messages list --offline --limit 20`), then asks the owner to send
both from the phone: a place, not a live location, and one contact, not several, since `wa` refuses those two. It
looks for a new place and a new card in the store 30 times, a second apart, so an older one is never forwarded.
After an Enter each, it forwards the place and then the card with `messages forward <own> <id> --to <own>`, and asks whether each
shows marked Forwarded and opens on the phone at the same spot or with the same number. The owner deletes the four
messages from the phone.

Left out on purpose: each changes what other people see, or destroys history, so the owner checks it by hand if
wanted.

- `account update` changes the name everyone sees. By hand: `bin/wa <profile> account update --first-name
  "<the same first name>"`, and the phone's profile screen shows it.
- `chats delete` and `chats clear` destroy the own chat's history on the owner's devices. By hand, only on a chat
  the owner can lose: `bin/wa <profile> chats clear <chat>`, and the phone shows it empty.
- `account privacy set` changes who can reach the owner. By hand: set one setting to the value `privacy show`
  printed (`bin/wa <profile> account privacy set --calls contacts`), so nothing changes, and see the phone agree.

## Not run, and why

| What | Why |
|---|---|
| `session start`, `setup` on a new profile | links a new device to the owner's account; only the owner runs it, through `bin/live-fresh-link`, and the result goes to `docs_ai` |
| `session end` | unlinks the owner's device and deletes its keys |
| anything in a chat other than Own | a real person's chat |
| a send to a number the owner has not written to | the pattern WhatsApp bans for |
