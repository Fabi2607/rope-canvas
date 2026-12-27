<?php

declare(strict_types=1);

namespace OCA\RopeCanvas\Listener;

use OCA\RopeCanvas\AppInfo\Application;
use OCP\EventDispatcher\Event;
use OCP\EventDispatcher\IEventListener;
use OCP\Util;

/**
 * Adds "Open in RopeCanvas" and "New rope drawing" to Files.
 *
 * @template-implements IEventListener<Event>
 */
class FilesScript implements IEventListener {
	public function handle(Event $event): void {
		Util::addInitScript(Application::ID, 'files');
	}
}
