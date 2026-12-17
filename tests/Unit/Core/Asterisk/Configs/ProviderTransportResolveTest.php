<?php

declare(strict_types=1);

namespace MikoPBX\Tests\Unit\Core\Asterisk\Configs;

use MikoPBX\Common\Models\Sip;
use MikoPBX\Core\Asterisk\Configs\SIPConf;
use PHPUnit\Framework\TestCase;

/**
 * Issue #1109: a provider transport maps to an emitted transport-* / provider-endpoint-* section.
 */
final class ProviderTransportResolveTest extends TestCase
{
    /**
     * @dataProvider transportProvider
     */
    public function testResolve(string $stored, bool $ipv6Enabled, string $expected): void
    {
        self::assertSame($expected, SIPConf::resolveProviderTransport($stored, $ipv6Enabled));
    }

    public static function transportProvider(): array
    {
        return [
            'auto → udp'                   => [Sip::TRANSPORT_AUTO, true, 'udp'],
            'empty → udp'                  => ['', false, 'udp'],
            'tls unchanged'                => [Sip::TRANSPORT_TLS, false, 'tls'],
            'udp-ipv6 with IPv6'           => [Sip::TRANSPORT_UDP_IPV6, true, 'udp-ipv6'],
            'tcp-ipv6 with IPv6'           => [Sip::TRANSPORT_TCP_IPV6, true, 'tcp-ipv6'],
            'tls-ipv6 with IPv6'           => [Sip::TRANSPORT_TLS_IPV6, true, 'tls-ipv6'],
            'udp-ipv6 without IPv6 → udp'  => [Sip::TRANSPORT_UDP_IPV6, false, 'udp'],
            'tcp-ipv6 without IPv6 → tcp'  => [Sip::TRANSPORT_TCP_IPV6, false, 'tcp'],
            'tls-ipv6 without IPv6 → tls'  => [Sip::TRANSPORT_TLS_IPV6, false, 'tls'],
            'whitespace trimmed'           => [' udp-ipv6 ', true, 'udp-ipv6'],
        ];
    }
}
