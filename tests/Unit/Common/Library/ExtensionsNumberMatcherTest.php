<?php

declare(strict_types=1);

namespace MikoPBX\Tests\Unit\Common\Library;

use MikoPBX\Common\Library\ExtensionsNumberMatcher;
use PHPUnit\Framework\TestCase;

final class ExtensionsNumberMatcherTest extends TestCase
{
    public function testInternalNumberMatchesItselfOnly(): void
    {
        self::assertSame(['233'], ExtensionsNumberMatcher::candidateNumbers('233'));
    }

    public function testLongDistancePrefixVariantsAreCandidates(): void
    {
        self::assertSame(
            ['79047159077', '89047159077', '9047159077'],
            ExtensionsNumberMatcher::candidateNumbers('79047159077')
        );
        self::assertSame(
            ['89047159077', '79047159077', '9047159077'],
            ExtensionsNumberMatcher::candidateNumbers('89047159077')
        );
    }

    public function testUnprefixedNumberGetsPrefixedCandidates(): void
    {
        self::assertSame(
            ['4952293042', '74952293042', '84952293042'],
            ExtensionsNumberMatcher::candidateNumbers('4952293042')
        );
    }

    public function testNonDigitsAreStripped(): void
    {
        self::assertSame(
            ['79047159077', '89047159077', '9047159077'],
            ExtensionsNumberMatcher::candidateNumbers('+7 (904) 715-90-77')
        );
    }

    public function testInputWithoutDigitsHasNoCandidates(): void
    {
        self::assertSame([], ExtensionsNumberMatcher::candidateNumbers(''));
        self::assertSame([], ExtensionsNumberMatcher::candidateNumbers('+---'));
    }

    public function testIdentifierIsMatchedExactlyNotByItsDigits(): void
    {
        // DID "user3" must not resolve to extension "3" (e.g. a call queue).
        self::assertSame(['user3'], ExtensionsNumberMatcher::candidateNumbers('user3'));
        self::assertSame(['user3'], ExtensionsNumberMatcher::candidateNumbers(' user3 '));
        self::assertSame(['*8'], ExtensionsNumberMatcher::candidateNumbers('*8'));
        self::assertSame(['sip:203@10.0.0.1'], ExtensionsNumberMatcher::candidateNumbers('sip:203@10.0.0.1'));
    }

    public function testSystemExtensionIsMatchedExactly(): void
    {
        self::assertSame(['voicemail'], ExtensionsNumberMatcher::candidateNumbers('voicemail'));
    }

    public function testSurroundingWhitespaceIsIgnored(): void
    {
        self::assertSame(['203'], ExtensionsNumberMatcher::candidateNumbers(' 203 '));
    }

    public function testNineDigitNumberMatchesItselfOnly(): void
    {
        // Must NOT produce a wildcard-style tail match: a stored extension sharing
        // the last digits of an unrelated number is a different party.
        self::assertSame(['904715907'], ExtensionsNumberMatcher::candidateNumbers('904715907'));
    }
}
