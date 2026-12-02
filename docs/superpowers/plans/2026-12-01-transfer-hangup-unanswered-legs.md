# Transfer Hangup With Unanswered Legs: No Phantom Transfer Row — Implementation Plan

> **For agentic workers:** Execute this plan task-by-task; steps use checkbox (`- [ ]`) syntax for
> tracking. Read the root `AGENTS.md`, `src/Core/Workers/AGENTS.md` and `tests/Unit/AGENTS.md` first.
> Everything marked **Evidence** was verified on a live PBX or by replaying production events; do not
> re-derive it, but do re-run the verification steps when the code changes.

**Goal:** Stop `WorkerCallEvents` from inserting a phantom `transfer_<dst>_<dst>` CDR row (with a
`recordingfile` that never exists) when a caller that was blind-transferred into a queue hangs up while
two legs of the queue still ring. Apply the #1100 rule ("an unanswered leg is not a completed transfer")
to the `transfer_dial_hangup` event as well, not only to `hangup_chan`.

**Architecture:** Move the "what does this hangup do with the open transfer rows" decision out of
`CreateRowTransfer::execute()` into a pure, unit-testable policy class
(`TransferHangupRowPolicy`, same pattern as `AnsweredTransferLegPolicy` / `PickupTransferLegPolicy`).
The policy has no action parameter on purpose: the rule is identical for both hangup events, so there
is nothing left to gate on one of them. `CreateRowTransfer` keeps the dedup, the DB lookup and the two
row-writers unchanged.

**Tech Stack:** PHP 8.4, PHPUnit 9 (`tests/Unit/phpunit.xml`, `processIsolation="true"`), PHPStan 2
(level 0), PHP_CodeSniffer (PSR-12), Asterisk 22 with `cel_beanstalkd`, SQLite CDR storage.

**Production evidence:** PBX `sipmikoru` (`172.16.32.49`, MikoPBX `2026.10.11`), linkedid
`mikopbx-1796022243.119`, CDR `cdr_general.id = 787417`. Reproduced on the test stand `mpbx`
(`serber@boffart.miko.ru`, `2026.10.17`) by replaying the decoded events: row `cdr_general.id = 754518`.

---

## Global Constraints

- Never bill or insert a transfer row for legs where at least one side has not answered (#1100).
- Never call `MixMonitor`/`StopMixMonitor` from the path that decided "nothing happened".
- Do not change the `Local;2` path (`ActionTransferDialHangup::fillNotAnsweredCdr()`), the
  `checkChanHangupTransfer` dedup, or `hangupChanEndCalls()`.
- No dead code: when the policy replaces `isUnansweredTransferLeg()` / `isFailRedirect()`, delete them.
- Unit tests extend plain `TestCase` (no DI, no DB, no AMI, no mocks of services).
- On any PBX host: read-only unless explicitly doing the hot-patch of step "Stand verification";
  never `module reload pbx_lua.so` (see "Stand rules").
- Do not commit or stage; the owner does. Do not touch `vendor/`, `node_modules/`, `*.min.*`.

---

## Background (what an executor must know)

### 1. Event flow in `WorkerCallEvents`

- Asterisk dialplan (`extensions.lua`) emits CDR events twice per action: `CELGenUserEvent(...)`
  (→ `cel_beanstalkd` → beanstalk tube `asterisk-cel` → `WorkerCallEvents::callEventsWorker()`,
  body `{"EventName":"USER_DEFINED","AppData":"<base64 JSON>"}`) and `UserEvent(CdrConnector,…)`
  (for modules). The worker consumes **only** the CEL tube.
- `otherEvents()` dispatches `action` to `Action<Camelized>::execute()` classes
  (`src/Core/Workers/WorkerCallEvents.php:762-784`).
- Rows live in the tmp table `cdr` of `/storage/usbdisk1/mikopbx/astlogs/asterisk/cdr.db`
  (model `CallDetailRecordsTmp`) while the call is open; `LINKEDID_END` finalizes them into `cdr_general`.

### 2. Production timeline (all timestamps MSK, 2026-11-30, linkedid `mikopbx-1796022243.119`)

Decoded from `asterisk/verbose` (`CELGenUserEvent` payloads, base64):

| Time | Event | Channel | Note |
|---|---|---|---|
| 10:04:13 | `dial_answer` | `PJSIP/233-WS-0000001e` | operator 233 intercepts the caller (`*8`), ANSWERED 16 s |
| 10:04:29 | `queue_start` | **provider** `PJSIP/SIP-PROVIDER-…-0000001b` | `dst_chan=Queue:7`, `transfer=1` — the operator **blind-transferred the caller into queue 7**; `Queue()` runs on the provider channel |
| 10:04:29 … 10:10:35 | `transfer_dial` ×7 (`is_queue=1`) | `Local/236@internal-…;2` | queue rounds; each round creates two `transfer_dial_create_chan` rows (`PJSIP/236-…` and `PJSIP/236-…`: contacts `236` and `236-WS`), both closed `NOANSWER` by the round's `transfer_dial_hangup` on the Local leg |
| 10:10:35 | `transfer_dial` (last round) | `Local/236@internal-00000021;2` | rows for `PJSIP/236-00000039`, `PJSIP/236-0000003a` |
| **10:11:13.404** | **`transfer_dial_hangup`** | **provider** | `agi_channel=PJSIP/SIP-PROVIDER-…-0000001b`, `transfer_UNIQUEID=""`, `ANSWEREDTIME=""`, `agi_threadid=…_W6b33A` — emitted by `h@internal` (`ExecIf(${ISTRANSFER}x != x ? Goto(transfer_dial_hangup,h,1))`) **before** the hangup handlers |
| 10:11:13.405 | `hangup_chan` | `PJSIP/236-00000039` | |
| 10:11:13.433 | `hangup_chan` | `PJSIP/236-0000003a` | |
| 10:11:13.432 | `hangup_chan` | provider | `dialstatus=ANSWERED` |

Why the provider channel carries `ISTRANSFER`: `TRANSFER_CONTEXT=internal-transfer`
(`src/Core/Asterisk/Configs/ExtensionsConf.php:86`); a blind transfer (`**7`, SIP REFER) makes Asterisk
run `[internal-transfer]` **on the caller's channel**: `Set(__ISTRANSFER=transfer_)`
(`QueueConf.php:128`, `SIPConf.php:1166`, `IVRConf.php:242`, `ExternalPhonesConf.php:90`) then
`Goto(internal,7,1)`. `event_queue_start` / `event_transfer_dial` flag the rows `transfer=1` when
`ISTRANSFER` is set (`extensions.lua:1695-1697`, `:1299-1303`). Hence every caller that arrives in a
queue/IVR/app through a blind transfer is in this population.

### 3. Root-cause chain (code)

1. `ActionTransferDialHangup::execute()` — channel is not `Local/` → `fillLocalChannelCdr()`
   (`src/Core/Workers/Libs/WorkerCallEvents/ActionTransferDialHangup.php:44-51`).
2. `fillLocalChannelCdr()` → `CreateRowTransfer::execute($worker, 'transfer_dial_hangup', $data)`
   (`:66`). `initCallsData()` (`CreateRowTransfer.php:76-90`) selects
   `linkedid=:linkedid: AND endtime = "" AND transfer=1 AND (src_chan=:chan: OR dst_chan=:chan:)` for the
   provider channel → **exactly two** rows of the last round, both `answer=""` (confirmed by a tmp-table
   dump on the stand at the moment of the event).
3. The #1100 guard (`CreateRowTransfer.php:55`, `feede0292`) is `if ($action === 'hangup_chan' && self::isUnansweredTransferLeg($calls_data)) return;` → skipped for `transfer_dial_hangup`.
4. `count($calls_data) === 2` → `fillRedirectCdrData()` (`:101-155`): `src=236` from one row's `dst_num`,
   `dst=236` from the other's, `start = answer = $data['end']`, then
   `MixMonitor($insert_data['dst_chan'], 'transfer_236_236_<linkedid>', …, 'fillLocalChannelCdr')` on the
   leg that is already being torn down.
5. Asterisk: `WARNING app_mixmonitor.c: Unable to add 'MixMonitor' spy to channel 'PJSIP/236-00000039'`.
   `WorkerCallEvents::MixMonitor()` (`WorkerCallEvents.php:210-256`) checks the empty target (`:224-235`)
   and `GetChannels` (`:236-239`) but ignores the AMI response (`:242`) and returns
   `…/transfer_236_236_<linkedid>.webm`. Upstream `mixmonitor_exec()` returns `0` even when the spy
   fails, so the AMI response is `Success` anyway; only a vanished channel yields `Response: Error / No such channel`.
6. `insertTransferRow()` persists the row → `WorkerWav2Webm: No source file found with supported extensions
   (.wav, .wav16, .wav48): transfer_236_236_…` → `ModuleSpeechRecognize: File not found…` every 5 s.
   `WorkerCdr::checkBillsecMakeRecFile()` (`src/Core/Workers/WorkerCdr.php:346-410`) keeps the path: the
   sibling row with the same `dst_chan` has an empty `recordingfile`.

### 4. Why this is not a code regression

The `count === 2 → fillRedirectCdrData` path exists since 2021 (`af47988bc`); `feede0292` did not touch it.
January–October 2026: 0 of 275 `transfer_*` rows were `NOANSWER/billsec=0`; November: 7 of 17. The
change is exposure (blind transfers into queues plus agents with two contacts). Testable hypothesis from
review: the second `-WS` contact is only generated when certificates exist (`InternalContexts.php:117-128`,
`hasCertificates()`), which makes `count === 2` reachable for a single-agent queue.

### 5. Behaviour changes (must be listed in the PR)

| # | `transfer_dial_hangup` from a non-Local channel finds | Before | After |
|---|---|---|---|
| 1 | two unanswered legs (caller blind-transferred into a queue hangs up) | phantom `transfer_<dst>_<dst>` + `MixMonitor` on a dying leg | nothing; both rows are closed by `fillLocalChannelCdr()` (`ActionTransferDialHangup.php:69-86`) as `NOANSWER` |
| 2 | answered conversation + unanswered consultation leg; the transferer carries `ISTRANSFER` (took the call from a queue it was transferred into) and hangs up while the target rings | `A↔C` row with `answer` = the operator's hangup time (bills the ringing time) + `MixMonitor` on a ringing channel | nothing at this event; a later answer is billed by `TransferLegAnsweredAfterTransfererLeft` (`:30-58`, `findClosedLeg` `:115-144`) from the real answer — the #1100 semantics |
| 3 | answered conversation + unanswered `Queue:`/`App:` row (queue consultation between rounds) | `B→2200` row with empty `recordingfile` | nothing |

---

## File Map

- Create `src/Core/Workers/Libs/WorkerCallEvents/TransferHangupRowPolicy.php`: the pure decision.
- Modify `src/Core/Workers/Libs/WorkerCallEvents/CreateRowTransfer.php`: dispatch through the policy; delete
  `isUnansweredTransferLeg()` and `isFailRedirect()`.
- Create `tests/Unit/Core/Workers/Libs/WorkerCallEvents/TransferHangupRowPolicyTest.php`.
- Verify on the stand by replaying the production events into `asterisk-cel` (tooling recreated in Task 4).
- Follow-up (separate PR): `WorkerCdr` dangling `recordingfile` guard — see "Follow-ups".

---

## Task 1: `TransferHangupRowPolicy`

**Files:** Create `src/Core/Workers/Libs/WorkerCallEvents/TransferHangupRowPolicy.php`.

**Interface:** `TransferHangupRowPolicy::resolve(array $rows): string` → one of `NONE`, `SKIP_UNANSWERED`,
`REDIRECT`, `FAIL_REDIRECT`. `$rows` = open `transfer=1` rows of the hanging-up channel as returned by
`initCallsData()` / `hangupChanEndCalls()` (arrays from `toArray()`).

- [x] **Step 1: Create the class**

```php
<?php

declare(strict_types=1);

namespace MikoPBX\Core\Workers\Libs\WorkerCallEvents;

/** Decides what CreateRowTransfer does with the open transfer rows found at a channel's hangup. */
final class TransferHangupRowPolicy
{
    public const string NONE = 'none';

    public const string SKIP_UNANSWERED = 'skip_unanswered';

    public const string REDIRECT = 'redirect';

    public const string FAIL_REDIRECT = 'fail_redirect';

    /**
     * Two open transfer rows with at least one not answered are never a completed transfer: either
     * the transferer's conversation plus a destination leg that still rings (#1100), or two
     * unanswered legs of one dial (a caller blind-transferred into a queue hangs up while its legs
     * still ring). Nothing is billed at this hangup; a later answer is billed by
     * TransferLegAnsweredAfterTransfererLeft. The rule is the same for hangup_chan and
     * transfer_dial_hangup because the h-extension of the dialling context emits the latter
     * before the hangup handler's former, so the action is deliberately not an input.
     *
     * @param array<int, array<string, mixed>> $rows Open transfer=1 rows of the hanging-up channel.
     */
    public static function resolve(array $rows): string
    {
        if (count($rows) === 2) {
            foreach ($rows as $row) {
                if (empty($row['answer'])) {
                    return self::SKIP_UNANSWERED;
                }
            }
            return self::REDIRECT;
        }
        if (count($rows) === 1 && empty($rows[0]['answer'])) {
            return self::FAIL_REDIRECT;
        }
        return self::NONE;
    }
}
```

- [x] **Step 2: Lint** — `php -l src/Core/Workers/Libs/WorkerCallEvents/TransferHangupRowPolicy.php`

## Task 2: Dispatch `CreateRowTransfer` through the policy

**Files:** Modify `src/Core/Workers/Libs/WorkerCallEvents/CreateRowTransfer.php` (`execute()` at `:48-68`,
`isUnansweredTransferLeg()` at `:215-232`, `isFailRedirect()` at `:234-243`).

- [x] **Step 1: Replace the body of `execute()` after the dedup block**

Current:

```php
        $worker->checkChanHangupTransfer[$data['agi_channel']] = $action;
        self::initCallsData($data, $calls_data);
        if ($action === 'hangup_chan' && self::isUnansweredTransferLeg($calls_data)) {
            // The transferer hung up while the destination still rings: Asterisk connects the
            // transferee to the ringing leg, but nobody talks yet. The conversation is billed
            // from the real answer (TransferLegAnsweredAfterTransfererLeft), or not at all.
            return;
        }
        if (count($calls_data) === 2) {
            // Normal transfer.
            self::fillRedirectCdrData($worker, $action, $data, $calls_data);
        } elseif (self::isFailRedirect($calls_data)) {
            // Failed transfer.
            self::fillFailRedirectCdrData($worker, $data, $calls_data);
        }
```

New:

```php
        $worker->checkChanHangupTransfer[$data['agi_channel']] = $action;
        self::initCallsData($data, $calls_data);
        $rows = $calls_data ?? [];
        switch (TransferHangupRowPolicy::resolve($rows)) {
            case TransferHangupRowPolicy::SKIP_UNANSWERED:
                // Nothing has been transferred yet: a leg still rings. The conversation is billed
                // from the real answer (TransferLegAnsweredAfterTransfererLeft), or not at all (#1100).
                return;
            case TransferHangupRowPolicy::REDIRECT:
                // Completed transfer.
                self::fillRedirectCdrData($worker, $action, $data, $rows);
                return;
            case TransferHangupRowPolicy::FAIL_REDIRECT:
                // Failed transfer.
                self::fillFailRedirectCdrData($worker, $data, $rows);
        }
```

- [x] **Step 2: Delete `isUnansweredTransferLeg()` and `isFailRedirect()`** (no other callers: `grep -rn
  'isFailRedirect\|isUnansweredTransferLeg' src tests` must return nothing after the edit).
- [x] **Step 3: Update the `execute()` docblock** `@param array|null $calls_data` → describe "open transfer
  rows when the caller already looked them up (`ActionHangupChan`), null to look them up here".
- [x] **Step 4: Lint** — `php -l` on the file.

## Task 3: Unit test

**Files:** Create `tests/Unit/Core/Workers/Libs/WorkerCallEvents/TransferHangupRowPolicyTest.php`.
Style: `AnsweredTransferLegPolicyTest.php` (`declare(strict_types=1)`, `final class extends TestCase`,
realistic production values in comments).

- [x] **Step 1: Write the test**

```php
<?php

declare(strict_types=1);

namespace MikoPBX\Tests\Unit\Core\Workers\Libs\WorkerCallEvents;

use MikoPBX\Core\Workers\Libs\WorkerCallEvents\TransferHangupRowPolicy;
use PHPUnit\Framework\TestCase;

final class TransferHangupRowPolicyTest extends TestCase
{
    public function testSkipsTwoRingingLegsOfACallerBlindTransferredIntoAQueue(): void
    {
        // mikopbx-1796022243.119: the caller hung up while queue 7 still rang both contacts of
        // 236; the provider channel's transfer_dial_hangup found exactly these two open rows.
        $rows = [
            self::leg('PJSIP/236-00000039', ''),
            self::leg('PJSIP/236-0000003a', ''),
        ];

        self::assertSame(TransferHangupRowPolicy::SKIP_UNANSWERED, TransferHangupRowPolicy::resolve($rows));
        self::assertSame(TransferHangupRowPolicy::SKIP_UNANSWERED, TransferHangupRowPolicy::resolve(array_reverse($rows)));
    }

    public function testSkipsConversationPlusRingingConsultationLeg(): void
    {
        // #1100: the transferer hangs up while the destination still rings.
        self::assertSame(
            TransferHangupRowPolicy::SKIP_UNANSWERED,
            TransferHangupRowPolicy::resolve([
                self::leg('PJSIP/205-00003a', '2026-10-29 13:24:31.002'),
                self::leg('PJSIP/236-00000039', ''),
            ])
        );
    }

    public function testSkipsConversationPlusUnansweredQueueConsultation(): void
    {
        // A queue consulted between its rounds is an unanswered leg as well; pseudo channels
        // are not exempted here on purpose.
        self::assertSame(
            TransferHangupRowPolicy::SKIP_UNANSWERED,
            TransferHangupRowPolicy::resolve([
                self::leg('PJSIP/205-00003a', '2026-10-29 13:24:31.002'),
                self::leg('Queue:2200', ''),
            ])
        );
    }

    public function testBillsACompletedTransfer(): void
    {
        self::assertSame(
            TransferHangupRowPolicy::REDIRECT,
            TransferHangupRowPolicy::resolve([
                self::leg('PJSIP/205-00003a', '2026-10-29 13:24:31.002'),
                self::leg('PJSIP/236-00000039', '2026-10-29 13:24:40.517'),
            ])
        );
    }

    public function testTreatsASingleUnansweredRowAsAFailedTransfer(): void
    {
        self::assertSame(
            TransferHangupRowPolicy::FAIL_REDIRECT,
            TransferHangupRowPolicy::resolve([self::leg('PJSIP/236-00000039', '')])
        );
        self::assertSame(
            TransferHangupRowPolicy::NONE,
            TransferHangupRowPolicy::resolve([self::leg('PJSIP/236-00000039', '2026-10-29 13:24:40.517')])
        );
    }

    public function testTreatsMissingAnswerAsUnanswered(): void
    {
        $nullAnswer = self::leg('PJSIP/236-00000039', 'x');
        $nullAnswer['answer'] = null;
        $noAnswerKey = self::leg('PJSIP/236-0000003a', 'x');
        unset($noAnswerKey['answer']);

        self::assertSame(TransferHangupRowPolicy::SKIP_UNANSWERED, TransferHangupRowPolicy::resolve([$nullAnswer, $noAnswerKey]));
    }

    public function testDoesNothingWithoutRowsOrWithThreeRows(): void
    {
        self::assertSame(TransferHangupRowPolicy::NONE, TransferHangupRowPolicy::resolve([]));
        self::assertSame(
            TransferHangupRowPolicy::NONE,
            TransferHangupRowPolicy::resolve([self::leg('a', ''), self::leg('b', ''), self::leg('c', '')])
        );
    }

    /**
     * @return array<string, mixed>
     */
    private static function leg(string $dstChan, string $answer): array
    {
        return [
            'src_chan' => 'PJSIP/SIP-PROVIDER-AAA880B194BA809EA72C0FCC4D6363AB-0000001b',
            'dst_chan' => $dstChan,
            'src_num' => '79912923381',
            'dst_num' => '236',
            'answer' => $answer,
            'endtime' => '',
            'transfer' => '1',
        ];
    }
}
```

- [x] **Step 2: Run it** (see "Running the unit tests").
- [x] **Step 3: Run the whole `WorkerCallEvents` test folder** to be sure nothing else loaded the deleted methods.
- [x] **Step 4: `vendor/bin/phpstan analyse` and `composer phpcs`.**

### Running the unit tests

Preferred (inside the dev container, sources at `/usr/www`):

```bash
docker exec mikopbx-php83 sh -c 'cd /usr/www && vendor/bin/phpunit -c tests/Unit/phpunit.xml tests/Unit/Core/Workers/Libs/WorkerCallEvents'
```

Fallback on a macOS host with PHP 8.4 + `ext-phalcon` + `vendor/` (works on this machine): the Homebrew
`php.ini` loads Xdebug twice, and PHPUnit's `processIsolation` turns the child's stderr into an error, so
point `PHPRC` at a copy of `php.ini` without the `zend_extension="xdebug.so"` line:

```bash
mkdir -p /tmp/mikopbx-ini && grep -v 'zend_extension="xdebug.so"' /opt/homebrew/etc/php/8.4/php.ini > /tmp/mikopbx-ini/php.ini
export PHPRC=/tmp/mikopbx-ini/php.ini PHP_INI_SCAN_DIR=/opt/homebrew/etc/php/8.4/conf.d XDEBUG_MODE=off
vendor/bin/phpunit -c tests/Unit/phpunit.xml tests/Unit/Core/Workers/Libs/WorkerCallEvents
```

Never commit `tests/Unit/.phpunit.result.cache`.

## Task 4: Stand verification by replay

**Why a plain replay is enough:** the policy decision runs before any AMI call (`CreateRowTransfer.php:55`
precedes `StopMixMonitor`/`MixMonitor` at `:131-143`), and the phantom row is inserted even when no channel
exists (`MixMonitor()` returns `''` from the `GetChannels` check, `insertTransferRow()` runs anyway). So the
discriminator "row with `src_num = dst_num` exists / does not exist" needs neither live channels nor dialplan
changes. Do **not** use `live-repro.php` for this task.

**Stand:** `ssh serber@boffart.miko.ru` (`mpbx`, MikoPBX `2026.10.17`, Asterisk 22.12, beanstalkd `127.0.0.1:4229`,
AMI `phpagi/phpagi` from localhost). Any process may be restarted there (owner's permission), but follow
"Stand rules". The replay tooling is **not** kept on the stand; recreate it in a fresh working dir:

```bash
mkdir -p /tmp/replay-transfer && cd /tmp/replay-transfer
```

**1. Extract the events.** Decode the `CdrConnector` `UserEvent` payloads (base64 in `CELGenUserEvent` /
`UserEvent` lines) of the target linkedid from `asterisk/verbose*`, in log order. Pick the rotated files that
cover the call date (for `mikopbx-1796022243.119`, 2026-11-30, that was `verbose.0` + `verbose`):

```bash
cd /storage/usbdisk1/mikopbx/log/asterisk
{ cat verbose.0 verbose; } | grep -E 'AgiData:[A-Za-z0-9+/=]{40,}' | php -r '
$target = "mikopbx-1796022243.119";
while (($l = fgets(STDIN)) !== false) {
    if (!preg_match("/^\[([^]]+)\].*Executing \[([^]]+)\] (UserEvent|CELGenUserEvent)\(\"([^\"]+)\", \"(?:CdrConnector,)?AgiData:([A-Za-z0-9+\/=]+)\"/", $l, $m)) continue;
    $j = json_decode(base64_decode($m[5]), true);
    if (!is_array($j) || ($j["linkedid"] ?? "") !== $target || $m[3] !== "UserEvent") continue;
    $o = ["ts" => $m[1], "ctx" => $m[2], "chan" => $m[4]];
    foreach ($j as $k => $v) { $o[$k] = $v; }
    echo json_encode($o, JSON_UNESCAPED_SLASHES), PHP_EOL;
}' > /tmp/replay-transfer/replay-1796022243.119.jsonl
wc -l /tmp/replay-transfer/replay-1796022243.119.jsonl   # 67 for this call
```

**2. The replay script** (`/tmp/replay-transfer/replay-transfer-hangup.php`). It re-encodes each event exactly
as `extensions.lua` does — `base64(JSON)` in `AppData` of a `USER_DEFINED` CEL record, the body `cel_beanstalkd`
puts on tube `asterisk-cel` — preserving production order with `--speed` time compression:

```php
<?php
declare(strict_types=1);
const TUBE = 'asterisk-cel';
$options = [];
$file = null;
// Parse options anywhere on the command line (getopt() would stop at the filename, silently
// dropping --dry/--speed/--map placed after it). --dry must never open a socket.
$args = array_slice($argv, 1);
for ($i = 0, $n = count($args); $i < $n; $i++) {
    $a = $args[$i];
    if ($a === '--dry') { $options['dry'] = true; continue; }
    if (str_starts_with($a, '--')) {
        $eq = strpos($a, '=');
        $name = substr($a, 2, $eq === false ? strlen($a) - 2 : $eq - 2);
        $val = $eq === false ? ($args[++$i] ?? '') : substr($a, $eq + 1);
        $options[$name][] = $val;
        continue;
    }
    $file = $a;
}
if ($file === null || !is_file($file)) {
    fwrite(STDERR, "usage: php replay-transfer-hangup.php <events.jsonl> [--dry] [--speed=N] [--map FROM=TO]... [--from=TS] (options may follow the filename)\n");
    exit(1);
}
$map = [];
foreach ($options['map'] ?? [] as $pair) { [$from, $to] = explode('=', $pair, 2); $map[$from] = $to; }
$speed = (float)($options['speed'][0] ?? 0.05);
$dry = isset($options['dry']);
$host = $options['host'][0] ?? '127.0.0.1';
$port = (int)($options['port'][0] ?? 4229);
$fromTs = $options['from'][0] ?? null;
$events = [];
foreach (file($file, FILE_IGNORE_NEW_LINES | FILE_SKIP_EMPTY_LINES) as $line) {
    $e = json_decode($line, true);
    if (is_array($e)) { $events[] = $e; }
}
if ($fromTs !== null) {
    $events = array_values(array_filter($events, static fn(array $e): bool => ($e['ts'] ?? '') >= $fromTs));
}
$remap = static function (string $value) use ($map): string {
    foreach ($map as $from => $to) { $value = str_replace($from, $to, $value); }
    return $value;
};
$sock = null;
if (!$dry) {
    $sock = stream_socket_client("tcp://$host:$port", $errno, $errstr, 5);
    if ($sock === false) { fwrite(STDERR, "beanstalkd connect failed: $errstr\n"); exit(1); }
    fwrite($sock, "use " . TUBE . "\r\n");
    fread($sock, 1024);
}
$prevTs = null; $n = 0;
foreach ($events as $e) {
    $ts = $e['ts'] ?? ''; $chan = $e['chan'] ?? '';
    unset($e['ts'], $e['ctx'], $e['chan']);
    foreach ($e as $k => $v) { if (is_string($v)) { $e[$k] = $remap($v); } }
    $action = ($e['action'] ?? '') . (isset($e['action_extra']) ? '/' . $e['action_extra'] : '');
    if ($prevTs !== null && $ts !== '') {
        $gap = strtotime($ts) - strtotime($prevTs);
        if ($gap > 0) { usleep((int)(min($gap, 70) * 1_000_000 * $speed)); }
    }
    $prevTs = $ts !== '' ? $ts : $prevTs;
    $json = json_encode($e, JSON_UNESCAPED_UNICODE | JSON_UNESCAPED_SLASHES);
    $body = json_encode(['EventName' => 'USER_DEFINED', 'AppData' => base64_encode($json)], JSON_UNESCAPED_SLASHES);
    printf("%s %-24s %-62s %s\n", $ts, $action, $remap($chan), $dry ? '' : '-> ' . TUBE);
    if (!$dry) { fwrite($sock, "put 1 0 60 " . strlen($body) . "\r\n$body\r\n"); fread($sock, 1024); }
    $n++;
}
fwrite(STDERR, "sent=$n dry=" . ($dry ? '1' : '0') . "\n");
```

A plain replay needs no live channels and no dialplan changes; do **not** recreate `live-repro.php` (the
live-channel variant) for this task — it is what triggered the `pbx_lua` deadlock when misused.

- [x] **Step 1: Baseline (unpatched worker).** Record the next `cdr_general.id` and a full dump of the
  replay linkedid:

  ```bash
  db=/storage/usbdisk1/mikopbx/astlogs/asterisk/cdr.db
  sqlite3 -readonly "$db" "select coalesce(max(id),0) from cdr_general;"            # note as BASE_ID
  sqlite3 -readonly -header "$db" "select id,start,answer,endtime,src_num,dst_num,src_chan,dst_chan,disposition,duration,billsec,transfer,a_transfer,recordingfile,\"UNIQUEID\" from cdr_general where linkedid='mikopbx-1796022243.119' order by id;" > /tmp/replay-transfer/baseline-before.tsv
  ```

  The earlier unpatched runs left rows with `src_num = dst_num = '236'` and `recordingfile like '%transfer_236_236%'`
  (e.g. id 754518). They stay as the "before" reference; do not delete them until the PR is merged.
- [x] **Step 2: Hot-patch.** Keep byte-exact backups, lint **before** killing the worker (a syntax error
  puts the core worker into a crash loop; after 50 crashes in 30 min it is silently not respawned until
  the Redis TTL expires — `src/Core/Workers/AGENTS.md`):

  ```bash
  src=/offload/rootfs/usr/www/src/Core/Workers/Libs/WorkerCallEvents
  busybox mount -o remount,rw /offload
  cp -n $src/CreateRowTransfer.php $src/CreateRowTransfer.php.orig
  # copy the new TransferHangupRowPolicy.php and the patched CreateRowTransfer.php from the repo
  # (scp to /tmp first, then cp), then:
  php -l $src/TransferHangupRowPolicy.php && php -l $src/CreateRowTransfer.php
  php -r 'require "/offload/rootfs/usr/www/src/Core/Config/Globals.php"; var_dump(class_exists("MikoPBX\\Core\\Workers\\Libs\\WorkerCallEvents\\TransferHangupRowPolicy"));'
  redis-cli --scan --pattern 'core:crashes:*'
  ```

  The `class_exists` line must print `bool(true)` (the MikoPBX class loader resolves new files by namespace;
  if it prints `false`, the autoloader needs a cache reset — stop and investigate before continuing).
- [x] **Step 3: Restart the worker and confirm a new PID** (events are consumed by whichever process
  holds the tube subscription; the old process would still run the old code):

  ```bash
  old=$(pgrep -f WorkerCallEvents); pkill -TERM -f WorkerCallEvents
  for i in $(seq 1 30); do sleep 1; new=$(pgrep -f WorkerCallEvents); [ -n "$new" ] && [ "$new" != "$old" ] && break; done; echo "old=$old new=$new"
  ```
- [x] **Step 4: Replay** (plain, no channels):

  ```bash
  cd /tmp/replay-transfer && php replay-transfer-hangup.php replay-1796022243.119.jsonl --speed=0.02 | tail -3
  sleep 8   # LINKEDID_END debounce + WorkerCdr finalization
  ```
- [x] **Step 5: Compare.**

  ```bash
  sqlite3 -readonly -header "$db" "select id,start,answer,endtime,src_num,dst_num,src_chan,dst_chan,disposition,duration,billsec,transfer,a_transfer,recordingfile,\"UNIQUEID\" from cdr_general where linkedid='mikopbx-1796022243.119' and id>BASE_ID order by id;" > /tmp/replay-transfer/after.tsv
  ```

  Expected:
  - no row with `src_num = dst_num` and no `recordingfile like '%transfer_236_236%'`;
  - the two rows of the last round (`dst_chan` `PJSIP/236-00000039`, `PJSIP/236-0000003a`) have
    `endtime = '2026-11-30 10:11:13.404'`, `disposition = NOANSWER`, `billsec = 0`, `transfer = 0`, empty `recordingfile`;
  - every other row equals its baseline counterpart (`disposition`, `endtime`, `transfer`, `UNIQUEID`), i.e. the only
    difference to a baseline run is the vanished phantom row;
  - `grep -E 'No source file found|Source files too small' /storage/usbdisk1/mikopbx/log/system/messages | grep transfer_236_236`
    shows nothing newer than the replay start;
  - `redis-cli --scan --pattern 'core:crashes:*'` unchanged.
- [x] **Step 6: Mail precaution.** `WorkerCdr::checkNoAnswerCall()` (`WorkerCdr.php:498-546`) publishes missed-call
  mails (`MailEnableNotifications=1`, real SMTP on `mpbx`). The replay linkedid contains an ANSWERED row, which
  suppresses notifications (`:500-503`); verify after the run that no `WorkerNotifyByEmail` job ran
  (`/storage/usbdisk1/mikopbx/log/system/messages`, no `PHPMailer`/`SMTP` lines for the replay time).
- [x] **Step 7: Restore the stand.** Byte-exact:

  ```bash
  mv -f $src/CreateRowTransfer.php.orig $src/CreateRowTransfer.php
  rm -f $src/TransferHangupRowPolicy.php
  php -l $src/CreateRowTransfer.php && md5sum $src/CreateRowTransfer.php   # equals the repo's develop file
  pkill -TERM -f WorkerCallEvents; sleep 6; pgrep -f WorkerCallEvents
  busybox mount -o remount,ro /offload; busybox mount | grep ' /offload '
  ```

  Clean replay artifacts if desired: `cdr_general` rows of the linkedid with `id > BASE_ID`,
  `/storage/usbdisk1/mikopbx/astspool/monitor/conversion-tasks/*.json` mentioning `transfer_236_236`,
  44-byte `transfer_236_236_*_in.wav`/`_out.wav`. Keep `/tmp/replay-transfer/`.
- [x] **Step 8: Record the result** (ids, diff, log lines) in the PR description under "Verified on a test stand".

### Stand rules (learned the hard way on 2026-12-01)

- Never run `module reload pbx_lua.so` on MikoPBX: it deadlocks the loader (the #1076 class the
  `asterisk_health_check` script exists for); monit then restarts Asterisk with `core stop now`, and the
  deadlocked process ignores SIGTERM while holding every port (5038/5060/5061/8088/8089/1720), so the new
  instance boots without AMI/HTTP until the old one is `kill -9`-ed and `monit restart asterisk` is run.
- Only `dialplan reload` is safe, and it is not needed for this task.
- Never delete a file under `/etc/asterisk/extensions-lua/` while channels still run in its context.
- `/offload` is remounted read-write only for the hot-patch window and put back to `ro` afterwards.
- The replay uses production numbers/names; it never dials anything (no channels are created).

## Task 5: Integration coverage (`tests/Calls`) — scenarios 31 and 32 done

Both are in place and listed in `tests/Calls/README.md`; they are the mutation checks the unit test cannot be:
- `31-call-A-to-B-blind-B-to-queue-A-hangs-up`: with the fix reverted it fails with the phantom
  `241 -> 242 … rec=transfer_241_242_….webm` row (`Count:5, need:4`).
- `32-call-A-to-B-blind-B-to-queue-C-answers-C-attended-D-C-leaves`: C answers the queue (inherits ISTRANSFER),
  consults D and hangs up while D rings (the attended transfer is aborted, D never answers). With the fix reverted
  it fails with `Count:6, need:5` and the phantom `111 -> 242 ANSWERED billsec=2 rec=transfer_111_242_….webm`
  (bills the ringing seconds). With the fix: 5 rows, no `transfer_*` row.

The unit test cannot detect someone re-adding an action gate in `CreateRowTransfer` (no DB in unit tests).
The harness can: queue `2200` (ring-all, agents C `241` and D `242`) exists in the test DB;
`TestCallsBase.php:705` requires an exact CDR row count and `:735` flags a missing `recordingfile`.

- `31-call-A-to-B-blind-B-to-queue-A-hangs-up`: A→B, B `SendDTMF(**${QUEUE_NUM})`, C/D `Ringing();Wait()`,
  A `Set(TIMEOUT(absolute)=N)`. Expect `aNum→bNum ANSWERED`, the queue row, `aNum→cNum NOANSWER`,
  `aNum→dNum NOANSWER`, and **no** `cNum→dNum`/`dNum→cNum` row.
- `32-…-queue-agent-attended-B-leaves-before-answer`: A→2200, C answers, C `SendDTMF(##${D_NUM})`, C hangs up
  before D answers, D answers — covers behaviour change #2.

Before the PR, run `tests/Calls` 05, 18–22 (the #1100 set). Estimate for 31 (+32): 1–2 h including a dry run.

## Commit message

```
fix(cdr): skip the transfer row for unanswered legs on transfer_dial_hangup

The h-extension of the context that ran Queue/Dial emits transfer_dial_hangup before
hangup_chan. For a caller blind-transferred into a queue that hung up while two legs
still rang (two ring-all agents or two contacts of one agent), the two open rows were
taken for a completed transfer: CreateRowTransfer inserted a transfer_<dst>_<dst> row
(NOANSWER, billsec=0) with a recordingfile for a MixMonitor that could not attach to the
dying leg, and WorkerWav2Webm/ModuleSpeechRecognize then retried a file that never existed.

The #1100 guard covered hangup_chan only. The decision moves to TransferHangupRowPolicy
and applies to both actions; a later answer is still billed by
TransferLegAnsweredAfterTransfererLeft. Also changes the transferer-with-ISTRANSFER case
(#1100 semantics) and drops the empty consultation-to-queue row.

Refs #1100, #<issue>
```

Do not use the word "regression" in the PR: the code path dates from 2021 and the November increase is exposure.

## Risks and rollback

- Exactly the three behaviour changes in the table above; #2 brings the `ISTRANSFER` transferer in line with
  #1100 but is not covered by `tests/Calls` today → scenario 32 or an explicit note in the PR.
- Rollback: revert the single commit. No migrations, settings or translations involved.

## Follow-ups (separate PRs)

1. **Dangling `recordingfile` guard in `WorkerCdr` — IMPLEMENTED (second change set, same working tree).**
   - New `src/Core/Workers/Libs/WorkerCdr/RecordingPathPolicy.php`: `hasRecording(string $path, callable $sizeOf,
     callable $isOffloaded): bool` — true when the converted file exists, any source (mono or stereo `_in`/`_out`,
     `wav`/`wav16`/`wav48`) is ≥ `MIN_SOURCE_BYTES = 100` (the `WorkerWav2Webm` threshold; a 44-byte header is not
     audio), or the path is offloaded to S3 (`RecordingStorage::findByPath()->isInS3()`, local copy removed after
     upload). File sizes and the S3 lookup are injected so the policy is pure and unit-tested without FS/DB.
   - `WorkerCdr::setDisposition()`: the recovery block now triggers on "no audio behind the path" (size-aware,
     S3-aware) instead of plain `file_exists`, and after recovery a path still without audio is cleared.
   - `WorkerCdr::checkBillsecMakeRecFile()`: a path without audio is cleared and **no conversion task** is published
     (previously a task was written for absent/header-only sources, making `WorkerWav2Webm` retry a file that never
     existed). The docblock's false "billsec ≤ 0 → no recording" claim is replaced by the real rule (a NOANSWER
     IVR/app row can legitimately have audio, so billsec alone is not the criterion).
   - `WorkerCdr::rowHasRecording()` private helper wires the closures (`is_file`/`filesize`, `RecordingStorage`).
   - Unit test `tests/Unit/Core/Workers/Libs/WorkerCdr/RecordingPathPolicyTest.php` (7 tests): empty path, converted
     file, mono/stereo sources with audio, header-only sources (both variants of the defect), S3 offload keeps the
     path, offload not consulted when local audio exists.
   - Note: `tests/Unit/Core/Workers/WorkerCdrTerminalFinalizationTest.php` needs the PBX runtime
     (`/etc/inc/mikopbx-settings.json`, `Globals.php` on `include_path`) and cannot run on the macOS host or in the
     `mikopbx-calls` image (no phpunit there); regression coverage for this change is the `tests/Calls` set with real
     recordings (05, 18–22, 31, 32), which exercises finalize + conversion end to end.
2. `WorkerCallEvents::MixMonitor()`: honour `Response: Error` (catches only "No such channel" between
   `GetChannels` and `MixMonitor`; upstream answers `Success` on a failed spy — check the MikoPBX fork). Not done.
3. Seven historical phantom rows on the production PBX (784034, 786704, 787051, 787058, 787417, 787430,
   787543): leave as is or clean once — owner's decision.

## Progress

- [x] Task 1 `TransferHangupRowPolicy` — created, `php -l` OK, phpcs clean, phpstan OK
- [x] Task 2 `CreateRowTransfer` dispatch — done, both private helpers removed, no other callers
- [x] Task 3 unit test — 7 tests / 10 assertions OK; whole `WorkerCallEvents` folder 74 tests OK; phpstan
  (changed files) OK, full `phpstan analyse` reports 14 pre-existing errors in `PBXCoreREST/*` and
  `Common/Providers/PBXCoreRESTClientProvider.php` (Guzzle missing locally, baseline notes, PHP 8.4
  deprecation) — none in `Core/Workers`; phpcs on the changed files: new files clean, `CreateRowTransfer.php`
  has the same 8 errors / 3 warnings as HEAD (pre-existing header/line-length style, not touched)
- [x] Task 4 stand replay verification — passed, see "Verification results"
- [x] Task 5 `tests/Calls` scenarios 31 and 32 — added; each passes with the fix and fails without it
  (31: `Count:5, need:4`; 32: `Count:6, need:5`); 05, 18–22 pass with the fix.
- [x] Follow-up 1 (second change set): `RecordingPathPolicy` + `WorkerCdr` guard + unit test (7 tests) — see Follow-ups.

## Verification results (2026-12-01)

**Unit:** `tests/Unit/Core/Workers/Libs/WorkerCallEvents` — OK (74 tests, 119 assertions), including the new
`TransferHangupRowPolicyTest` (7 tests).

**Stand replay (`mpbx`, patched worker PID 26314, 67 production events, `BASE_ID=754519`):**
20 rows finalized, 0 with `src_num = dst_num`, 0 with a `transfer_236_236` recordingfile; rows 754538/754539
(last round, `PJSIP/236-00000039` / `…3a`): `endtime=2026-11-30 10:11:13.404`, `NOANSWER`, `duration=38`,
`billsec=0`, `transfer=0`, no recording. Normalized diff against the production `cdr_general` rows of the same
linkedid (21 rows incl. phantom 787417): exactly one line — the vanished phantom. No `WorkerNotifyByEmail` job,
no `core:crashes:*` key. Stand restored byte-exact (`CreateRowTransfer.php` md5 `a63ece50…` = HEAD, policy file
removed, `/offload` ro, worker respawned PID 30701, Asterisk 18649 healthy).

**Integration (`mikopbx-calls` container, repo code synced, `SWAP_DB=1 bash tests/Calls/start.sh 31`):**
- Patched: PASSED in 27 s — `111 -> 233 ANSWERED 8/7 rec 4.3 s`, `111 -> 2200 NOANSWER`,
  `111 -> 242 NOANSWER 11/0`, `111 -> 241 NOANSWER 11/0`.
- Mutation (container's `CreateRowTransfer.php` reverted to HEAD): FAILED —
  `Call history compromised. Count:5, need: 4`, extra row `241 -> 242 NOANSWER duration=0 billsec=0
  rec=transfer_241_242_mikopbx-1796150721.0.webm` — the production defect reproduced.
- Regression set with the fix: 05, 18, 19, 20, 21, 22 — all PASSED.
- Container left with the patched files (same as the working tree), temporary `/tmp` copies removed, DB restored.

**Second change set (`RecordingPathPolicy` + `WorkerCdr` guard), both patches in `mikopbx-calls`:**
- Unit: `RecordingPathPolicyTest` — OK (7 tests, 13 assertions); phpcs clean; phpstan OK on the changed files.
  `WorkerCdr.php` phpcs: 8 errors / 5 warnings vs HEAD's 8 / 6 (nothing added).
- Integration with BOTH patches: 05, 18, 19, 20, 21, 22, 31, 32 — all PASSED; recordings present with real
  durations (ffprobe 3.2–9.1 s), i.e. the guard does not drop legitimate recordings.
- Scenario 32 mutation (HEAD `CreateRowTransfer`): FAILED `Count:6, need:5`, phantom
  `111 -> 242 ANSWERED billsec=2 rec=transfer_111_242_….webm`; with the fix: 5 rows, PASSED.
- `WorkerCdrTerminalFinalizationTest` is environment-bound (needs `/etc/inc/mikopbx-settings.json` and
  `Globals.php` on `include_path`; no phpunit in the `mikopbx-calls` image) — not runnable on the host; the
  integration set above covers finalize + conversion end to end.
- Container src md5 matches the repo for all four changed files; workers and monit healthy; `/tmp` artifacts removed.
