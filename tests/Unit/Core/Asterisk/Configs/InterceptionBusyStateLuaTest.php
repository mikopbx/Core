<?php

declare(strict_types=1);

namespace MikoPBX\Tests\Unit\Core\Asterisk\Configs;

use PHPUnit\Framework\TestCase;

/**
 * Runs lua interception_busy_state() on a channel with canned variables: the function decides
 * whether [internal-users] waits for an interception leg instead of handling the extension as busy.
 * The leg is recognised by the call it intercepts (the linkedid of its INTECEPTION_CNANNEL), not by
 * the master channel of the call, which is not always the channel the interception was started on.
 *
 * Needs a Lua interpreter; skipped where there is none.
 */
final class InterceptionBusyStateLuaTest extends TestCase
{
    private const CALL = 'mikopbx-1797370783.0';

    private const CALLER = 'PJSIP/SIP-PROVIDER-AAA880B194BA809EA72C0FCC4D6363AB-00000573';

    private const LEG = 'PJSIP/233-WS-00000574';

    private const OTHER_LEG = 'PJSIP/233-00000580';

    /**
     * @dataProvider channelStates
     *
     * @param array<string, string> $variables
     */
    public function testRecognisesOnlyInterceptionLegsOfThisCall(array $variables, string $state, string $owner): void
    {
        $result = $this->busyState($variables);

        self::assertSame($state, $result['STATE'] ?? null);
        self::assertSame($owner, $result['OWNER'] ?? null);
    }

    /**
     * @return array<string, array{array<string, string>, string, string}>
     */
    public function channelStates(): array
    {
        $channels = 'CHANNELS(^PJSIP/233(-WS|-TLS)?-[0-9a-f]+$)';
        $legTarget = 'IMPORT(' . self::LEG . ',INTECEPTION_CNANNEL)';

        return [
            'the only channel is a leg of this call' => [
                array_merge($this->base(), [$channels => self::LEG, $legTarget => self::CALLER]),
                'legs',
                self::CALLER,
            ],
            // The master channel of the call is a Local channel here, not the intercepted one.
            'a leg of this call whose intercepted channel is not the master' => [
                array_merge($this->base(), [
                    'MASTER_CHANNEL(CHANNEL)' => 'Local/111@internal-originate-00000000;1',
                    $channels => self::LEG,
                    $legTarget => self::CALLER,
                ]),
                'legs',
                self::CALLER,
            ],
            'legs on two endpoints of the extension' => [
                array_merge($this->base(), [
                    $channels => self::LEG . ' ' . self::OTHER_LEG,
                    $legTarget => self::CALLER,
                    'IMPORT(' . self::OTHER_LEG . ',INTECEPTION_CNANNEL)' => self::CALLER,
                ]),
                'legs',
                self::CALLER,
            ],
            // After a completed interception the leg talks to the caller: the extension is busy.
            'an answered leg of this call' => [
                array_merge($this->base(), [
                    $channels => self::LEG,
                    $legTarget => self::CALLER,
                    'IMPORT(' . self::LEG . ',CHANNEL(state))' => 'Up',
                ]),
                'foreign',
                '',
            ],
            'a leg beside a channel of another call' => [
                array_merge(
                    $this->base(),
                    [$channels => self::LEG . ' ' . self::OTHER_LEG, $legTarget => self::CALLER]
                ),
                'foreign',
                '',
            ],
            'a leg of another call' => [
                array_merge($this->base(), [
                    $channels => self::LEG,
                    $legTarget => 'PJSIP/SIP-PROVIDER-AAA880B194BA809EA72C0FCC4D6363AB-00000574',
                    'IMPORT(PJSIP/SIP-PROVIDER-AAA880B194BA809EA72C0FCC4D6363AB-00000574,CHANNEL(linkedid))'
                        => 'mikopbx-1797370790.0',
                ]),
                'foreign',
                '',
            ],
            'a leg whose intercepted channel is gone' => [
                array_merge($this->base(), [$channels => self::LEG, $legTarget => self::CALLER . '1']),
                'foreign',
                '',
            ],
            'a channel that is not an interception leg' => [
                array_merge($this->base(), [$channels => self::LEG]),
                'foreign',
                '',
            ],
            'no channel at all' => [array_merge($this->base(), [$channels => '']), 'none', ''],
            'an extension that is not a number' => [array_merge($this->base(), ['EXTEN' => 'h']), 'none', ''],
        ];
    }

    /**
     * @return array<string, string>
     */
    private function base(): array
    {
        return [
            'EXTEN' => '233',
            'CHANNEL(linkedid)' => self::CALL,
            // The linkedid is read from the intercepted channel itself.
            'IMPORT(' . self::CALLER . ',CHANNEL(linkedid))' => self::CALL,
            'MASTER_CHANNEL(CHANNEL)' => self::CALLER,
        ];
    }

    /**
     * @param array<string, string> $variables
     * @return array<string, string>
     */
    private function busyState(array $variables): array
    {
        $interpreter = $this->interpreter();
        if ($interpreter === null) {
            self::markTestSkipped('A Lua interpreter is needed to run lua interception_busy_state()');
        }

        $lines = [];
        foreach ($variables as $name => $value) {
            self::assertStringNotContainsString(']==]', $name . $value);
            $lines[] = '[ [==[' . $name . ']==] ] = [==[' . $value . ']==],';
        }
        $script = tempnam(sys_get_temp_dir(), 'icpt') . '.lua';
        $source = dirname(__DIR__, 5) . '/src/Core/Asterisk/Configs/lua/extensions.lua';
        file_put_contents($script, <<<LUA
            local vars = {
            {$this->indent($lines)}
            }
            local function quote(value)
                return function()
                    return value
                end
            end
            channel = setmetatable({}, {
                __index = function(_, name)
                    local value = vars[name]
                    if value == nil then
                        return nil
                    end
                    return { get = quote(value) }
                end,
                __newindex = function(_, name, value)
                    vars['SET:' .. name] = value
                end
            })
            app = setmetatable({}, { __index = function()
                return function()
                end
            end })
            dofile([==[{$source}]==])
            interception_busy_state()
            print('STATE=' .. tostring(vars['SET:ICPT_STATE']))
            print('OWNER=' .. tostring(vars['SET:ICPT_OWNER']))
            LUA);
        exec(escapeshellarg($interpreter) . ' ' . escapeshellarg($script) . ' 2>&1', $output, $code);
        unlink($script);

        self::assertSame(0, $code, implode("\n", $output));
        $result = [];
        foreach ($output as $line) {
            [$key, $value] = explode('=', $line, 2) + [1 => ''];
            $result[$key] = $value;
        }

        return $result;
    }

    private function interpreter(): ?string
    {
        static $path = false;
        if ($path === false) {
            $path = null;
            exec('command -v luajit 2>/dev/null; command -v lua 2>/dev/null', $found);
            if ($found !== [] && trim($found[0]) !== '') {
                $path = trim($found[0]);
            }
        }

        return $path;
    }

    /**
     * @param string[] $lines
     */
    private function indent(array $lines): string
    {
        return implode("\n            ", $lines);
    }
}
