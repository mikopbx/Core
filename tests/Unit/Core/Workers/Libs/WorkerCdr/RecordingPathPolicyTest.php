<?php

declare(strict_types=1);

namespace MikoPBX\Tests\Unit\Core\Workers\Libs\WorkerCdr;

use MikoPBX\Core\Workers\Libs\WorkerCdr\RecordingPathPolicy;
use PHPUnit\Framework\TestCase;

final class RecordingPathPolicyTest extends TestCase
{
    private const string BASE = '/monitor/2026/11/30/10/transfer_236_236_mikopbx-1796022243.119';

    private const string PATH = self::BASE . '.webm';

    public function testEmptyPathHasNoRecording(): void
    {
        self::assertFalse(RecordingPathPolicy::hasRecording('', self::sizes([]), self::offloaded(false)));
        self::assertFalse(RecordingPathPolicy::hasRecording('   ', self::sizes([]), self::offloaded(false)));
    }

    public function testConvertedFileItselfCounts(): void
    {
        self::assertTrue(RecordingPathPolicy::hasRecording(
            self::PATH,
            self::sizes([self::PATH => 61334]),
            self::offloaded(false)
        ));
    }

    public function testMonoSourceWithAudioCounts(): void
    {
        foreach (['wav', 'wav16', 'wav48'] as $ext) {
            self::assertTrue(
                RecordingPathPolicy::hasRecording(
                    self::PATH,
                    self::sizes([self::BASE . '.' . $ext => 16000]),
                    self::offloaded(false)
                ),
                $ext
            );
        }
    }

    public function testStereoTracksWithAudioCount(): void
    {
        self::assertTrue(RecordingPathPolicy::hasRecording(
            self::PATH,
            self::sizes([self::BASE . '_in.wav' => 16000, self::BASE . '_out.wav' => 16000]),
            self::offloaded(false)
        ));
        // WorkerWav2Webm discards stereo only when BOTH tracks are header-sized.
        self::assertTrue(RecordingPathPolicy::hasRecording(
            self::PATH,
            self::sizes([self::BASE . '_in.wav' => 44, self::BASE . '_out.wav' => 16000]),
            self::offloaded(false)
        ));
    }

    public function testHeaderOnlySourcesAreNotAudio(): void
    {
        // The production phantom: MixMonitor could not attach, no file at all.
        self::assertFalse(RecordingPathPolicy::hasRecording(self::PATH, self::sizes([]), self::offloaded(false)));
        // The stand variant: the spy attached to a channel dying milliseconds later, 44-byte headers.
        self::assertFalse(RecordingPathPolicy::hasRecording(
            self::PATH,
            self::sizes([self::BASE . '.wav' => 44, self::BASE . '_in.wav' => 44, self::BASE . '_out.wav' => 44]),
            self::offloaded(false)
        ));
    }

    public function testOffloadedCopyKeepsThePathWhenTheLocalFileIsGone(): void
    {
        self::assertTrue(RecordingPathPolicy::hasRecording(self::PATH, self::sizes([]), self::offloaded(true)));
    }

    public function testOffloadIsNotConsultedWhenLocalAudioExists(): void
    {
        $calls = 0;
        $isOffloaded = static function (string $path) use (&$calls): bool {
            ++$calls;
            return true;
        };
        self::assertTrue(RecordingPathPolicy::hasRecording(
            self::PATH,
            self::sizes([self::BASE . '.wav' => 16000]),
            $isOffloaded
        ));
        self::assertSame(0, $calls);
    }

    /**
     * @param array<string, int> $map
     * @return callable(string):int|false
     */
    private static function sizes(array $map): callable
    {
        return static fn(string $path): int|false => $map[$path] ?? false;
    }

    /**
     * @return callable(string):bool
     */
    private static function offloaded(bool $value): callable
    {
        return static fn(string $path): bool => $value;
    }
}
