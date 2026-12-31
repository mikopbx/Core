<?php

/*
 * MikoPBX - free phone system for small business
 * Copyright © 2017-2023 Alexey Portnov and Nikolay Beketov
 *
 * This program is free software: you can redistribute it and/or modify
 * it under the terms of the GNU General Public License as published by
 * the Free Software Foundation; either version 3 of the License, or
 * (at your option) any later version.
 *
 * This program is distributed in the hope that it will be useful,
 * but WITHOUT ANY WARRANTY; without even the implied warranty of
 * MERCHANTABILITY or FITNESS FOR A PARTICULAR PURPOSE.  See the
 * GNU General Public License for more details.
 *
 * You should have received a copy of the GNU General Public License along with this program.
 * If not, see <https://www.gnu.org/licenses/>.
 */

declare(strict_types=1);

namespace MikoPBX\AdminCabinet\Providers;

use MikoPBX\Common\Providers\PBXConfModulesProvider;
use MikoPBX\Modules\Config\WebUIConfigInterface;
use Phalcon\Di\DiInterface;
use Phalcon\Di\ServiceProviderInterface;
use Phalcon\Mvc\View\Engine\Volt as VoltEngine;
use Phalcon\Mvc\View\Engine\Volt\Compiler;
use Phalcon\Tag;

/**
 * The VoltProvider class is responsible for registering the Volt template engine service.
 *
 * @package MikoPBX\AdminCabinet\Providers
 */
class VoltProvider implements ServiceProviderInterface
{
    public const string SERVICE_NAME = 'volt';

    /**
     * Register volt service provider
     *
     * @param DiInterface $di The DI container.
     */
    public function register(DiInterface $di): void
    {
        $view = $di->getShared('view');
        $appConfig = $di->getShared('config')->adminApplication;
        $di->setShared(
            self::SERVICE_NAME,
            function () use ($view, $di, $appConfig) {
                $voltCacheDir = $appConfig->voltCacheDir . '/';
                // The engine has no setter for its compiler
                $volt = new class ($view, $di) extends VoltEngine {
                    public function getCompiler(): Compiler
                    {
                        if ($this->compiler === null) {
                            $this->compiler = new VoltCompiler($this->view);
                            $this->compiler->setDI($this->container);
                            $this->compiler->setOptions($this->options);
                        }
                        return $this->compiler;
                    }
                };
                $volt->setOptions(
                    [
                        'path' => $voltCacheDir,
                    ]
                );

                $compiler = $volt->getCompiler();
                $compiler->addFunction('in_array', 'in_array');
                $compiler->addFunction('is_a', 'is_a');
                $compiler->addFunction('count', function ($key) {
                    return "count($key)";
                });
                $compiler->addFunction('link_to', function ($resolvedArgs) {
                    return '\\' . self::class . '::linkTo([' . $resolvedArgs . '])';
                });

                if ($appConfig->debugMode === true) {
                    $cacheFiles = glob($appConfig->voltCacheDir . '/*.php');
                    if ($cacheFiles !== false) {
                        array_map(
                            'unlink',
                            $cacheFiles
                        );
                    }
                    $volt->setOptions(
                        [
                            'compileAlways' => true,
                        ]
                    );
                }

                // Allows use isAllowed within volt templates
                // Usage: isAllowed('action') - checks current controller
                // Usage: isAllowed('action', 'ControllerClass') - checks specific controller
                $compiler->addFunction(
                    'isAllowed',
                    function ($resolvedArgs, $exprArgs) {
                        // Parse arguments from Volt expression
                        $action = $exprArgs[0]['expr']['value'] ?? 'index';

                        // Check if second argument (controller) is provided
                        if (isset($exprArgs[1])) {
                            // Use provided controller class
                            $controller = $exprArgs[1]['expr']['value'];
                            return '$this->di->get("' . SecurityPluginProvider::SERVICE_NAME . '",[\'' . $controller . '\',\'' . $action . '\'])';
                        }

                        // Default: use current controller from dispatcher
                        return '$this->di->get("' . SecurityPluginProvider::SERVICE_NAME . '",[$this->dispatcher->getHandlerClass(),\'' . $action . '\'])';
                    }
                );

                // Allows use hookVoltBlock within volt templates
                $compiler->addFunction(
                    'hookVoltBlock',
                    function ($blockName) use ($view) {
                        $controller = $view->getControllerName();
                        $blockNameWithoutQuotes = str_replace(['"', '\''], '', $blockName);
                        $modulesVoltBlocks = PBXConfModulesProvider::hookModulesMethod(WebUIConfigInterface::ON_VOLT_BLOCK_COMPILE, [$controller, $blockNameWithoutQuotes, $view]);
                        $string = '[';
                        foreach ($modulesVoltBlocks as $key => $value) {
                            $string .= "'$key'=> '$value', ";
                        }
                        $string = rtrim($string, ', '); // Remove trailing comma and space
                        $string .= ']';
                        return $string;
                    }
                );

                return $volt;
            }
        );
    }

    /**
     * Tag::linkTo with the link text left raw, as before Phalcon 5.23:
     * templates put icon markup into it.
     */
    public static function linkTo(array $params): string
    {
        $placeholder = '__MIKO_LINK_TEXT__';
        $key = array_key_exists(1, $params) ? 1 : 'text';
        $text = (string)($params[$key] ?? '');
        $params[$key] = $placeholder;
        return str_replace($placeholder, $text, Tag::linkTo($params));
    }
}
