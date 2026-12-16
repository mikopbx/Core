# Call Flow Integration Tests

Integration tests for MikoPBX call scenarios using a separate Asterisk instance.

## Architecture

The framework runs a **second Asterisk process** (port 5062) alongside the production MikoPBX Asterisk (port 5060). Test endpoints register from the test Asterisk to the production PBX, place calls through it, and PHP scripts validate the resulting CDR records.

```
┌─────────────────┐         ┌─────────────────┐
│  Test Asterisk   │  SIP    │  Production PBX  │
│  Port 5062       │◄───────►│  Port 5060       │
│  AMI  5039       │         │  AMI  5038       │
│                  │         │                  │
│  Endpoints:      │         │  Routes calls,   │
│  201, 202, 203   │         │  generates CDR   │
└─────────────────┘         └─────────────────┘
```

### Three Layers

1. **`start.sh`** — Bash orchestrator: swaps production DB with test DB, starts test Asterisk, runs test scripts, restores DB on exit (protected by `trap`)
2. **`TestCallsBase.php`** — PHP base class: origination via `.call` files, CDR clearing, CDR validation with recording file checks via `ffprobe`
3. **`Scripts/XX-test-name/`** — Individual tests: each defines expected CDR and optional call rules

## Running Tests

```bash
# Run all tests (on the PBX system)
bash tests/Calls/start.sh

# Run specific test (by directory prefix) on a PBX that already has the test DB
bash tests/Calls/start.sh 04

# Run specific tests with the test DB swapped in and restored afterwards
SWAP_DB=1 bash tests/Calls/start.sh "1[2-9]"

# Run with post-test delay (seconds)
bash tests/Calls/start.sh "" 30
```

### Prerequisites

- MikoPBX running with Asterisk on port 5060
- At least 5 SIP peers and 2 providers configured
- Tools: `sqlite3`, `ffprobe`, `redis-cli`, `php`

## Test Scenarios

| # | Test | Scenario |
|---|------|----------|
| 00 | make-config-pjsip | Setup: generate PJSIP config, register test endpoints |
| 01 | call-A-to-B | Simple answered call |
| 02 | call-A-to-B-attended-B-to-C | Attended transfer initiated by B (##) |
| 03 | call-A-to-B-attended-A-to-C | Attended transfer initiated by A (##) |
| 04 | call-A-to-B-blind-B-to-C | Blind transfer initiated by B (**) |
| 05 | call-A-to-B-blind-A-to-C | Blind transfer initiated by A (**) |
| 06 | call-A-to-B-pickup-C-to-B | Call pickup by C (*8) |
| 07 | originate-A-to-B | Originate via production PBX |
| 08 | originate-A-to-74952293042 | External originate via production PBX |
| 09 | call-A-to-B-attended-B-to-offNum | Attended transfer to a registered phone that does not answer (hung phone); B leaves while it rings |
| 10 | A-to-conf-B-to-conf | Conference room with two participants |
| 11 | call-A-to-B-attended-B-cancel | Attended transfer cancelled by B |
| 12 | call-A-to-B-redirect-B-to-C | B's phone forwards by itself (SIP 302) to C |
| 13 | call-A-to-B-attended-B-to-C-redirect-C-to-D | Attended transfer to C, C's phone forwards (302) to D |
| 14 | call-A-to-B-blind-B-to-C-redirect-C-to-D | Blind transfer to C, C's phone forwards (302) to D |
| 15 | call-A-to-B-attended-B-to-C-redirect-C-to-busy-D | Attended transfer to C, 302 to a busy D: B returns, recording resumes |
| 16 | call-A-to-B-attended-B-to-C-redirect-C-to-external | Attended transfer to C, 302 to an external number (test provider) |
| 17 | call-A-to-B-blind-B-to-C-redirect-C-to-external | Blind transfer to C, 302 to an external number (test provider) |
| 18 | call-A-to-B-attended-B-to-queue-C-answers | Attended transfer to a ring-all queue: D rejects, C answers (#1084) |
| 19 | call-A-to-B-attended-B-to-queue-cancel | Attended transfer to a queue, nobody answers, B cancels: recording resumes (#1125) |
| 20 | call-A-to-B-attended-B-to-queue-retry-B-leaves | Attended transfer to a queue with a retry, B leaves before C answers the retry (#1100) |
| 21 | call-A-to-B-attended-B-to-queue-B-leaves-before-retry | Attended transfer to a queue, B leaves in the pause before the retry: the retry rings the agents for A |
| 22 | call-B-to-A-attended-B-to-queue-B-leaves-before-retry | As 21, but B placed the call: the transferee is found through the queue caller, B's own row ends with B |
| 23 | call-A-to-B-attended-B-to-C-redirect-C-to-external-B-leaves | Attended transfer to C, 302 to an external number that answers after B left: one A->external row |
| 24 | originate-A-to-B-pickup-by-A | Originate A->B, A's phone rings and A answers it with `*8A` (push softphone): one A->B row |
| 25 | originate-A-to-74952293042-pickup-by-A | As 24 to an external number through the test provider |
| 26 | originate-A-to-B-pickup-by-C | Originate A->B, colleague C takes A's ringing phone with `*8A`: one C->B row |
| 27 | originate-module-goto-A-to-B-pickup-by-A | As 24 through a CTI / PT1C-style after-answer context that hangs up the originate leg: B is still called |
| 28 | originate-module-goto-A-to-B | As 07 through the same module-style context, A answers directly |
| 29 | originate-interception-cid-name | CTI interception of a ringing call: `origCidName` names the caller, the AMI CallerID names the operator. Asserts the leg's `src_name`/`dst_name` do not swap the two |
| 30 | originate-A-to-B-cid-name | click2call (07) with a CallerID name: asserts the leg's `src_name`/`dst_name` come from the answering phones' endpoint callerid |
| 31 | call-A-to-B-blind-B-to-queue-A-hangs-up | Blind transfer by B into the ring-all queue, nobody answers, A hangs up while both agents ring: two `aNum->agent` NOANSWER rows and no `agent->agent` transfer row with a recording that never existed |
| 32 | call-A-to-B-blind-B-to-queue-C-answers-C-attended-D-C-leaves | As 31 but C answers the queue (so C carries ISTRANSFER), consults D and hangs up while D rings: no `aNum->dNum` transfer row billed from C's hangup time with a `transfer_*` recording |
| 33 | call-A-to-B-call-A-to-C-refer-A-to-C | A's phone calls B, then C, and transfers B to C itself (SIP REFER with Replaces on the call with B, not `##`): two linkedids with A the caller in both. Expects a `cNum->bNum` row (B, from the earlier call, keeps its side, as with `##` in 03) with the recording of the conversation after the transfer |
| 34 | call-A-to-B-call-A-to-C-refer-A-to-B | As 33 with the REFER sent on the call with C: CEL names C the transferee, yet the CDR must be the same as in 33, under the linkedid of the earlier call that Asterisk keeps |
| 35 | call-B-to-A-call-C-to-A-refer-A-to-C | B calls A, then C calls A (A has call waiting), and A's phone transfers by REFER: A is the callee in both. Expects `bNum->cNum` |
| 36 | call-B-to-A-call-A-to-C-refer-A-to-C | B calls A, A calls C and transfers by REFER: the mixed case that worked before 33-35 were fixed; its `bNum->cNum` row must not change |
| 37 | call-A-to-queue-C-answers-refer-A-to-B | A calls the ring-all queue, agent C answers and transfers A to B by REFER: the transferee is C's queue leg (a Local channel outside the worker's active channels). Expects an `aNum->bNum` row that names A's channel, with the recording |
| 38 | call-A-to-queue-C-answers-C-attended-B-C-hangs-up | The same with `##`: C consults B and hangs up. The row is created by the CEL handler like in 18-22, no longer by the hangup path |
| 39 | originate-module-goto-A-to-B-call-B-to-C-refer-B-to-A-to-C | A click2call through a module after-answer context (as the customer PBX did), then B's phone calls C and transfers by REFER: one `aNum->cNum` row with the recording |
| 40 | call-A-to-B-call-A-to-C-refer-A-to-C-while-C-rings | The REFER goes while C still rings: Asterisk refuses it, the call with B goes on to its end with its recording, the consultation is dropped |
| 41 | call-A-to-B-blind-refer-A-to-C | A blind transfer made by the phone (REFER without Replaces): the `aNum->bNum` row ends at the transfer with its recording, `bNum->cNum` gets its own row and recording |
| 42 | originate-A-to-B-pickup-by-C-call-C-to-D-refer-C-to-B-to-D | Click2call A -> B taken by C with `*8A` (CTI pickup), then C's phone calls D and transfers by REFER: one `dNum->bNum` row with the recording |
| 43 | call-B-to-C-call-A-to-busy-C-call-A-to-off | A calls C while C talks to B (busy, no Dial), then the unregistered offNum (no contacts, no Dial): both missed rows still carry the employee's `dst_name`, the busy one stays `BUSY` |
| 44 | interception-wait-ivr-dials-the-same-extension | A CTI interception leg rings B and the customer's call dials B from the IVR meanwhile: `[internal-users]` waits for the leg instead of forwarding the call as busy, B's answer joins the customer and B. The busy forwarding of B leads to a queue that answers: without the wait it took the call and the answered leg was dropped |
| 45 | interception-declined-forwards-as-busy | As 44, but B declines the leg: the waiting call follows the busy forwarding of B and B is not dialled again |
| 46 | interception-takes-call-waiting-in-a-moh-queue | The customer waits in a queue that answered for music on hold; B answers the interception leg and the call is taken out of the queue |
| 47 | interception-leg-on-a-really-busy-extension | B talks to D when an interception leg rings B and the customer's IVR dial reaches B too: B is busy for real, the dial ends with Busy() as in 43 |
| 48 | interception-after-voicemail-answered | Voicemail has answered the call: the interception leg B answered is hung up and the recording goes on |
| 49 | interception-after-queue-agent-answered | As 46, but the agent answers the queue first: the answered leg is hung up and the customer keeps talking to the agent |
| 50 | interception-cancelled-then-dials-the-extension | As 44, but the leg is cancelled before B answers: the waiting call dials B for the time left and B answers |
| 51 | interception-wait-timeout-forwards-unanswered | As 44, but B never answers and the ring timeout runs out: the call follows the forwarding on no answer |
| 52 | interception-leg-outlives-the-call | The customer hangs up before B answers the interception leg; B answers it afterwards. The attempt is closed with the result of its leg, no second, empty row of it is left |
| 53 | interception-cancelled-after-the-call | As 52, but B's phone drops the leg after the customer has gone |
| 55 | interception-of-originate-call-ended-first | As 52 for a click2call originate: the row of the attempt leaves the temporary table with the originate call before the leg is over, and is closed with its result |
| 56 | interception-wait-timeout-forwards-to-extension | As 51, but the forwarding on no answer leads to another extension C, which answers: what the wait for B left on the channel must not keep C from ringing |

Tests 44-56 call dialplan application 10000101 of the test database (`db/updateDb.php`), which
dials `${ICPT_TEST_DST}@internal` after 3 s the way SmartIVR does: the customer's call arrives on a
real channel of the PBX, as it does when the IVR dials from an AGI. A test sets the destination with
`TestCallsBase::setPbxGlobal('ICPT_TEST_DST', <ext>)`; the same helper replaces a forwarding
(`FW_BUSY_<ext>`, `FW_UNAV_<ext>`). It puts the previous value back when the script ends, in a
shutdown function: `executeTest()` leaves by `exit()`, which skips `finally` blocks.
Queue 2201 of the test database answers and plays music on hold; tests 46 and 49 send a call to it
through the forwarding on unavailable of `offNum`. The interception is started with
`ACTION_INTERCEPTION_ORIGINATE` naming `aNum` as the owner of the intercepted channel.


Test 09 registers `offNum` on the PBX for the duration of the call with `Scripts/hung-phone.php`: a
contact that answers OPTIONS but never an INVITE (a phone that lost its network after registering). Any
test whose sample or rules reference `'offNum'` gets it; it unregisters when the call ends.

Tests 18-22 use the ring-all queue 2200 with agents C (241) and D (242), created in the test DB
by `db/updateDb.php`; reference it as `'queueNum'` in samples and as `${QUEUE_NUM}` in dialplans.

Tests 27-28 add the context `calls-test-module-goto` to the tested PBX at runtime
(`TestCallsBase::addPbxContext()`, removed when the test exits; a dialplan reload drops it too). It
follows the contract of the module originate contexts (`[miko-cti2-goto]`, `[miko-ajam-goto]`): redirect
`ORIGINATE_SRC_CHANNEL` to the destination, then hang up unconditionally. Pass it as the fourth element of
an `ACTION_GENERAL_ORIGINATE` rule. A core originate (`all_peers`) survives a missing
`ORIGINATE_SRC_CHANNEL` by dialing from the originate leg, so only 27 catches a pickup regression.

A phone that forwards by itself is simulated in the test Asterisk with `Transfer()` on the
unanswered incoming channel, which answers `302 Moved Temporarily`. Use the endpoint name
(`Transfer(PJSIP/${D_NUM})`) or a full URI for other numbers
(`Transfer(PJSIP/sip:74952293042@127.0.0.1)`): a bare number is rejected as an invalid URI.

A transfer made by the phone itself (tests 33-42) is `Transfer()` on an answered channel, which sends a
REFER. For an attended transfer its Refer-To carries `?Replaces=` for the other call of the same phone,
taken from `CHANNEL(pjsip,call-id)`, `CHANNEL(pjsip,remote_tag)` (the PBX's tag, `to-tag`) and
`CHANNEL(pjsip,local_tag)` (`from-tag`), escaped as `%3B`/`%3D`. The subroutines live in
`asterisk/refer-replaces.conf`: `publish-dialog` on the call to be replaced, `refer-when-ready` on the
call the REFER goes on, `refer-blind` for a blind transfer. A failed REFER is logged as an ERROR in the
test Asterisk log and hangs up. The new row of 33-39 and 42 carries each party's name from the leg it came
from. `db/updateDb.php` gives A (111) call waiting for test 35; no other test relies on A being busy.

In a queue the agent's leg is a Local channel (`Local/<agent>@internal-...;2`), which CEL names as the
transferee when the agent transfers the caller (tests 37, 38). The worker does not track Local channels,
so their linkedid is read from the channel itself.

Asterisk joins a confirmed dialog only: a REFER whose Replaces names a call that still rings is refused
(test 40). The rows of a consultation dialed with `##`, and of a transfer leg, carry no `dst_name`.

## Adding a New Test

1. Create directory `Scripts/XX-test-name/`
2. Create `configs/extensions.conf` with test-specific dialplan (use `#include orgn-wait-common.conf` for standard origination context)
3. Create `start.php`:

```php
<?php
use MikoPBX\Tests\Calls\Scripts\TestCallsBase;
require_once __DIR__.'/../TestCallsBase.php';

$sampleCDR = [];
$sampleCDR[] = ['src_num'=>'aNum', 'dst_num'=>'bNum', 'duration'=>'7', 'billsec'=>'5', 'fileDuration'=>'5'];

// Simple test (originateWait):
TestCallsBase::executeTest($sampleCDR);

// Or with rules:
$rules = [
    [TestCallsBase::ACTION_ORIGINATE, 'aNum', 'bNum'],
    [TestCallsBase::ACTION_WAIT, 5],
    [TestCallsBase::ACTION_ORIGINATE, 'cNum', '8'],
];
TestCallsBase::executeTest($sampleCDR, $rules);
```

### CDR Sample Fields

- `src_num`, `dst_num` — Use `'aNum'`, `'bNum'`, `'cNum'`, `'dNum'`, `'offNum'` as placeholders (resolved at runtime).
  `dNum` is the fourth registered peer; a test that references it fails when there is none.
- `disposition` — Optional, compared exactly (`ANSWERED`, `NOANSWER`, ...)
- `src_chan`, `dst_chan` — The number of the party whose channel it must be (`'aNum'`, `'queueNum'`):
  the row's channel has to be that party's own (`PJSIP/111-...`, `Queue:2200`), not a Local leg
  standing between two other parties.
- `duration`, `billsec`, `fileDuration` may be a `[min, max]` range instead of a value. The recording of a
  conversation that ends at a transfer uses `['4', '6']`: depending on when the recording is stopped
  relative to the transferer leaving the bridge, Asterisk writes or drops its last ~1.3 s (the transfer
  prompt), on any code version
- `duration` — Total call duration (±1s tolerance)
- `billsec` — Billed seconds (±1s tolerance)
- `fileDuration` — Recording file duration (±1s tolerance)

### Rule Actions

- `ACTION_ORIGINATE` — Place call via test Asterisk spool
- `ACTION_GENERAL_ORIGINATE` — Place call via production PBX spool (`Local/<src>@internal-originate`; optional 4th element: after-answer context, default `all_peers`)
- `ACTION_WAIT` — Sleep N seconds

## Feature Codes

| Code | Function |
|------|----------|
| `##` | Attended transfer |
| `**` | Blind transfer |
| `*8` | Call pickup |
| `*0` | Disconnect |
| `*2` | Park call |

## Framework Improvements

**Reliability Enhancements:**
- Exit code propagation: Tests return proper exit codes (0 for pass, 1 for failure)
- Database protection: `trap cleanup EXIT INT TERM` ensures production DB is always restored
- Firewall safety: Test DB disables firewall/fail2ban to prevent SSH lockout
- Schema compatibility: Dynamic column intersection in `m_LanInterfaces` copy handles schema drift

**Recording Validation:**
- WebM format support: Uses `ffprobe` instead of `soxi` for duration measurement
- Async conversion handling: Polls for converted files (up to 30s) before validation
- Tolerant comparison: ±1 second tolerance for duration, billsec, fileDuration fields

**Test Execution:**
- Polling instead of fixed delays: CDR readiness check (30s timeout), dialplan reload verification
- Static factory method: `TestCallsBase::executeTest()` eliminates boilerplate in test scripts
- Rules-based tests: Support for complex scenarios with ACTION_ORIGINATE, ACTION_GENERAL_ORIGINATE, ACTION_WAIT

**Database Handling:**
- Dynamic schema sync: ATTACH DATABASE with PRAGMA table_info for column intersection
- Network preservation: Copies `m_LanInterfaces` from production to maintain connectivity
- Test isolation: Flushes Redis, disables firewall, clears iptables before tests

## Troubleshooting

- **"Need 3 SIP account"** — Test endpoints failed to register. Check that test 00 completed and PJSIP endpoints have matching `USER_AGENT`
- **CDR count mismatch** — Calls may not have completed. A failed test prints every CDR row (`CDR: ...`)
  with its recording duration; check test Asterisk logs in `logs/`
- **Peers registered late** — Right after the DB swap the PBX may answer the first REGISTER with 403 before
  it has loaded the test endpoints; test 00 re-sends the registrations every 10 s while it waits
- **PBX config generated from the old DB** — A PHP worker that still holds the replaced `mikopbx.db` open
  keeps reading the old file and regenerates `pjsip.conf`/`extensions.conf` from it (`services restart-all`
  does not restart the workers). `start.sh` stops everything holding the DB before swapping it; when
  swapping by hand, do the same (`lsof /cf/conf/mikopbx.db`, kill the workers, they are respawned)
- **Recording file not found** — Verify recording is enabled for test extensions in the test database. Wait for WAV→WebM conversion to complete (automatic)
- **Database not restored** — The `trap cleanup` in `start.sh` handles EXIT/INT/TERM signals. If the system was killed with SIGKILL, manually restore from `/storage/usbdisk1/mikopbx/tmp/mikopbx.db`
- **Schema mismatch errors** — The dynamic column intersection in `start.sh` handles this automatically. If issues persist, check that test DB has been updated with `updateDb.php`
