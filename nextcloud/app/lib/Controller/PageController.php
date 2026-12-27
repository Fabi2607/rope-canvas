<?php

declare(strict_types=1);

namespace OCA\RopeCanvas\Controller;

use OCA\RopeCanvas\AppInfo\Application;
use OCP\AppFramework\Controller;
use OCP\AppFramework\Http\Attribute\FrontpageRoute;
use OCP\AppFramework\Http\Attribute\NoAdminRequired;
use OCP\AppFramework\Http\Attribute\NoCSRFRequired;
use OCP\AppFramework\Http\ContentSecurityPolicy;
use OCP\AppFramework\Http\TemplateResponse;
use OCP\IRequest;
use OCP\IURLGenerator;
use OCP\Util;

/** The only page: RopeCanvas itself. It reads and writes files through Nextcloud's WebDAV, so nothing else is needed here. */
class PageController extends Controller {
	public function __construct(
		IRequest $request,
		private IURLGenerator $urls,
		private ?string $userId,
	) {
		parent::__construct(Application::ID, $request);
	}

	#[NoAdminRequired]
	#[NoCSRFRequired]
	#[FrontpageRoute(verb: 'GET', url: '/')]
	public function index(): TemplateResponse {
		$manifest = json_decode((string)file_get_contents(__DIR__ . '/../../js/manifest.json'), true, 512, JSON_THROW_ON_ERROR);
		$entry = $manifest['src/main.tsx'];
		$asset = fn (string $file): string => $this->urls->linkTo(Application::ID, 'js/' . $file);

		// Without Nextcloud's own frame: its styles and the app's would disturb each other.
		$page = new TemplateResponse(Application::ID, 'main', [
			'script' => $asset($entry['file']),
			'styles' => array_map($asset, $entry['css'] ?? []),
			'icon' => $this->urls->imagePath(Application::ID, 'app-dark.svg'),
			'user' => $this->userId,
			'dav' => Util::linkToRemote('dav') . 'files/' . rawurlencode((string)$this->userId),
			'token' => $this->urls->linkToRoute('core.CSRFToken.index'),
			'files' => $this->urls->linkToRoute('files.view.index'),
		], TemplateResponse::RENDER_AS_BLANK);
		$policy = new ContentSecurityPolicy();
		// The forces are reckoned in a worker.
		$policy->addAllowedWorkerSrcDomain('\'self\'');
		$page->setContentSecurityPolicy($policy);
		return $page;
	}
}
