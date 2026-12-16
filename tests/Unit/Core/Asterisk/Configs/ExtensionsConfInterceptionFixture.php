<?php

declare(strict_types=1);

namespace MikoPBX\Tests\Unit\Core\Asterisk\Configs;

use MikoPBX\Core\Asterisk\Configs\ExtensionsConf;

/**
 * Skips the DI-backed constructor and module hooks of ExtensionsConf.
 */
final class ExtensionsConfInterceptionFixture extends ExtensionsConf
{
    public function __construct()
    {
    }

    public function hookModulesMethod(string $methodName, array $arguments = []): string
    {
        return '';
    }
}
