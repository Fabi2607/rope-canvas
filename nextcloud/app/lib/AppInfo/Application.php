<?php

declare(strict_types=1);

namespace OCA\RopeCanvas\AppInfo;

use OCA\Files\Event\LoadAdditionalScriptsEvent;
use OCA\RopeCanvas\Listener\FilesScript;
use OCP\AppFramework\App;
use OCP\AppFramework\Bootstrap\IBootContext;
use OCP\AppFramework\Bootstrap\IBootstrap;
use OCP\AppFramework\Bootstrap\IRegistrationContext;

class Application extends App implements IBootstrap {
	public const ID = 'ropecanvas';

	public function __construct() {
		parent::__construct(self::ID);
	}

	public function register(IRegistrationContext $context): void {
		$context->registerEventListener(LoadAdditionalScriptsEvent::class, FilesScript::class);
	}

	public function boot(IBootContext $context): void {
	}
}
