<?php

declare(strict_types=1);

namespace MikoPBX\Tests\Unit\Core\Asterisk\Configs;

use PHPUnit\Framework\TestCase;

/**
 * A queue that answers a call to play music on hold is not a conversation yet: the call is marked
 * M_ANSWER_SOFT while it waits, so [interception-bridge] may still take it. As soon as an agent
 * answers, the call is marked M_ANSWER_HARD and is not intercepted any more.
 */
final class QueueAnswerMarkTest extends TestCase
{
    public function testQueueAnswerIsSoftOnlyWhileTheCallerWaits(): void
    {
        $queue = new QueueConfInterceptionFixture($this->queue('moh'));
        $conf = $queue->extensionGenInternal();

        $answer = strpos($conf, 'same => n,Answer()');
        $soft = strpos($conf, 'Gosub(set-answer-mark,s,1(ANSWER_SOFT,1))');
        $queueApp = strpos($conf, 'same => n,Queue(QUEUE-TEST,');
        $clear = strpos($conf, 'Gosub(set-answer-mark,s,1(ANSWER_SOFT,))');
        $redirect = strpos($conf, '?Goto(internal,200,1))');
        self::assertNotFalse($answer);
        self::assertNotFalse($soft);
        self::assertNotFalse($clear);
        self::assertNotFalse($redirect);
        self::assertGreaterThan($answer, $soft);
        self::assertLessThan($queueApp, $soft);
        self::assertGreaterThan($queueApp, $clear);
        self::assertLessThan($redirect, $clear);

        // An agent answering makes the call hard whatever its route.
        $contexts = $queue->extensionGenContexts();
        $hard = strpos($contexts, 'exten => s,1,Gosub(set-answer-mark,s,1(ANSWER_HARD,1))');
        self::assertNotFalse($hard);
        self::assertLessThan(strpos($contexts, 'Gosub(queue_answer,${EXTEN},1)'), $hard);
    }

    public function testRingingQueueDoesNotAnswerAndSetsNoMark(): void
    {
        $conf = (new QueueConfInterceptionFixture($this->queue('ringing')))->extensionGenInternal();

        self::assertStringNotContainsString('Answer()', $conf);
        self::assertStringNotContainsString('ANSWER_SOFT', $conf);
    }

    /**
     * @return array<string, mixed>
     */
    private function queue(string $callerHear): array
    {
        return [
            'uniqid' => 'QUEUE-TEST',
            'extension' => '2200',
            'strategy' => 'ringall',
            'caller_hear' => $callerHear,
            'callerid_prefix' => '',
            'redirect_to_extension_if_empty' => '',
            'timeout_to_redirect_to_extension' => '30',
            'timeout_extension' => '200',
            'agents' => [],
        ];
    }
}
