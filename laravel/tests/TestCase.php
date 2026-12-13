<?php

namespace Tests;

use Illuminate\Foundation\Testing\TestCase as BaseTestCase;

abstract class TestCase extends BaseTestCase
{
    public function createApplication()
    {
        // Resolve the project explicitly when dependencies are on another filesystem.
        $_ENV['APP_BASE_PATH'] = dirname(__DIR__);
        return parent::createApplication();
    }
}
