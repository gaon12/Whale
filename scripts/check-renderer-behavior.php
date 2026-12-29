<?php

/** Validate presentation delegation and structured optional personal tools. */
require_once __DIR__ . '/../tests/phpstan/mediawiki-stubs.php';
$manifest = json_decode( file_get_contents( __DIR__ . '/../skin.json' ), true, 512, JSON_THROW_ON_ERROR );
spl_autoload_register( static function ( string $name ) use ( $manifest ): void {
	if ( isset( $manifest['AutoloadClasses'][$name] ) ) {
		require_once __DIR__ . '/../' . $manifest['AutoloadClasses'][$name];
	}
} );

$skin = ( new ReflectionClass( SkinWhale::class ) )->newInstanceWithoutConstructor();
$logoSkin = new class extends SkinWhale {
	public array $logoSettings = [];

	public function getConfig(): Config {
		return new class( $this->logoSettings ) extends Config {
			public function __construct( private array $settings ) {
			}

			public function get( string $name ): mixed {
				return $this->settings[$name] ?? null;
			}
		};
	}
};
$logoMethod = new ReflectionMethod( WhaleRenderer::class, 'getNavBarLogoUrl' );
$logoRenderer = new WhaleRenderer( $logoSkin );
$wgResourceBasePath = '/wiki';
$wgWhaleNavBarLogoImage = null;
foreach ( [
	[ [ 'Logos' => [ 'wordmark' => [ 'src' => '/brand.svg' ], 'svg' => '/square.svg' ] ], '/brand.svg' ],
	[ [ 'Logos' => [ 'svg' => '//cdn.example/logo.svg', '1x' => '/small.png' ] ], '//cdn.example/logo.svg' ],
	[ [ 'Logos' => [ '1x' => '/small.png' ], 'Logo' => '/large.png' ], '/small.png' ],
	[ [ 'Logo' => 'https://other.example/logo.png' ], 'https://other.example/logo.png' ],
	[ [ 'Logos' => [ 'wordmark' => false, 'svg' => [], '1x' => '' ] ], '/wiki/skins/Whale/img/logo.png' ],
] as [ $settings, $expected ] ) {
	$logoSkin->logoSettings = $settings;
	if ( $logoMethod->invoke( $logoRenderer ) !== $expected ) {
		throw new RuntimeException( 'Use the configured site logo without a site-specific skin profile.' );
	}
}
$wgWhaleNavBarLogoImage = '/custom-logo.svg';
if ( $logoMethod->invoke( $logoRenderer ) !== '/custom-logo.svg' ) {
	throw new RuntimeException( 'Keep an explicit navbar logo override.' );
}
unset( $wgWhaleNavBarLogoImage );
$feedSkin = new class extends SkinWhale {
	public User $reader;

	public function __construct() {
		$this->reader = new User();
	}

	public function getUser(): User {
		return $this->reader;
	}
};
$wgWhaleEnableLiveRC = true;
$wgWhaleLiveRecentFixedHeight = true;
$feedRenderer = new WhaleRenderer( $feedSkin );
foreach ( [ [ true, true ], [ false, false ], [ '0', false ], [ '1', true ] ] as [ $preference, $fixedHeight ] ) {
	$feedSkin->reader->testOptions['whale-live-recent-fixed-height'] = $preference;
	$data = $feedRenderer->getLiveRecentData();
	if ( str_contains( $data['classes'], 'live-recent-fixed-height' ) !== $fixedHeight ) {
		throw new RuntimeException( 'Reserve recent feed space while respecting an explicit reader opt-out.' );
	}
}
$wgWhaleLiveRecentFixedHeight = false;
$feedSkin->reader->testOptions['whale-live-recent-fixed-height'] = true;
if ( str_contains( $feedRenderer->getLiveRecentData()['classes'], 'live-recent-fixed-height' ) ) {
	throw new RuntimeException( 'The site must be able to keep variable-height recent feeds.' );
}
$fontSkin = new class extends SkinWhale {
	public bool $useFonts = false;

	public function getConfig(): Config {
		return new class( $this->useFonts ) extends Config {
			public function __construct( private bool $enabled ) {
			}

			public function get( string $name ): mixed {
				return $name === 'WhaleUseWebFonts' && $this->enabled;
			}
		};
	}
};
foreach ( [ false, true ] as $enabled ) {
	$fontSkin->useFonts = $enabled;
	$fontModules = $fontSkin->getDefaultModules();
	$expectedStyles = $enabled ? [ 'skins.whale.styles', 'skins.whale.fonts' ] : [ 'skins.whale.styles' ];
	if ( $fontModules['styles']['skin'] !== $expectedStyles || $fontModules['core'] !== [ 'site', 'mediawiki.page.ready' ] ) {
		throw new RuntimeException( 'Load web font styles only when the site enables them.' );
	}
}
$revisionSkin = new class extends SkinWhale {
	public ?string $timestamp = null;

	public function getOutput(): OutputPage {
		return new class( $this->timestamp ) extends OutputPage {
			public function __construct( private ?string $timestamp ) {
			}

			public function getMetadata(): MediaWiki\Parser\ParserOutput {
				return new class( $this->timestamp ) extends MediaWiki\Parser\ParserOutput {
					public function __construct( private ?string $timestamp ) {
					}

					public function getRevisionTimestamp(): ?string {
						return $this->timestamp;
					}
				};
			}
		};
	}

	public function getLanguage(): Language {
		return new class extends Language {
			public function userTimeAndDate( string $timestamp, User $user ): string {
				return 'Formatted <' . $timestamp . '>';
			}
		};
	}

	public function msg( string $key, mixed ...$params ): Message {
		if ( $key !== 'whale-last-modified' ) {
			throw new RuntimeException( 'Revision metadata must use the localized last-modified message.' );
		}
		return new class( $params[0] ) extends Message {
			public function __construct( private string $formatted ) {
			}

			public function escaped(): string {
				return htmlspecialchars( $this->formatted, ENT_QUOTES, 'UTF-8' );
			}
		};
	}
};
foreach ( [ null, '', '20261210090000', '20240101000000' ] as $timestamp ) {
	$revisionSkin->timestamp = $timestamp;
	$expected = $timestamp ? 'Formatted &lt;' . $timestamp . '&gt;' : '';
	if ( $revisionSkin->getWhaleRevisionMetadata() !== $expected ) {
		throw new RuntimeException( 'Revision metadata must format the displayed timestamp and omit missing timestamps.' );
	}
}
$moduleSkin = new class extends SkinWhale {
	public string $testAction = 'view';
	public bool $testDiff = false;
	public bool $testExists = true;
	public bool $testArticle = true;

	public function getTitle(): ?MediaWiki\Title\Title {
		return new class( $this->testExists ) extends MediaWiki\Title\Title {
			public function __construct( private bool $present ) {
			}

			public function exists(): bool {
				return $this->present;
			}
		};
	}

	public function getOutput(): MediaWiki\Output\OutputPage {
		return new class( $this->testArticle ) extends MediaWiki\Output\OutputPage {
			public function __construct( private bool $article ) {
			}

			public function isArticle(): bool {
				return $this->article;
			}
		};
	}

	public function getRequest(): WebRequest {
		return new class( $this->testAction, $this->testDiff ) extends WebRequest {
			public function __construct( private string $action, private bool $diff ) {
			}

			public function getVal( string $name, ?string $default = null ): ?string {
				return $name === 'action' ? $this->action : $default;
			}

			public function getCheck( string $name ): bool {
				return $name === 'diff' && $this->diff;
			}
		};
	}
};
foreach ( [ 'view', 'edit', 'submit' ] as $action ) {
	$moduleSkin->testAction = $action;
	$modules = $moduleSkin->getWhaleClientModules();
	foreach ( [ 'skins.whale.references', 'skins.whale.codeCopy' ] as $module ) {
		if ( !in_array( $module, $modules, true ) ) {
			throw new RuntimeException( "The $action action must load $module for previews." );
		}
	}
	if ( in_array( 'skins.whale.articlejs', $modules, true ) !== ( $action === 'view' ) ) {
		throw new RuntimeException( 'Edit previews must not load unrelated view-only article behavior.' );
	}
	if ( !in_array( 'skins.whale.revisionNotice', $modules, true ) ) {
		throw new RuntimeException( 'Reading and editing must both load revision checks.' );
	}
}
$moduleSkin->testAction = 'history';
foreach ( [ 'skins.whale.references', 'skins.whale.codeCopy' ] as $module ) {
	if ( in_array( $module, $moduleSkin->getWhaleClientModules(), true ) ) {
		throw new RuntimeException( "Page history does not need $module." );
	}
}
$moduleSkin->testAction = 'view';
$moduleSkin->testDiff = true;
foreach ( [ 'skins.whale.articlejs', 'skins.whale.headingAnchors', 'skins.whale.revisionNotice' ] as $module ) {
	if ( in_array( $module, $moduleSkin->getWhaleClientModules(), true ) ) {
		throw new RuntimeException( "Diff views must not load $module." );
	}
}
$moduleSkin->testDiff = false;
$sectionTools = new ReflectionMethod( SkinWhale::class, 'shouldRenderSectionTools' );
foreach ( [ [ false, true ], [ true, false ] ] as [ $exists, $article ] ) {
	$moduleSkin->testExists = $exists;
	$moduleSkin->testArticle = $article;
	$modules = $moduleSkin->getWhaleClientModules();
	if ( array_intersect( $modules, [ 'skins.whale.articlejs', 'skins.whale.headingAnchors' ] ) ||
		$sectionTools->invoke( $moduleSkin )
	) {
		throw new RuntimeException( 'Missing pages and error output must not load article scripts or section tools.' );
	}
}
$moduleSkin->testExists = true;
$moduleSkin->testArticle = true;
$missingSkin = new class extends SkinWhale {
	public bool $present = false;
	public bool $article = true;
	public int $namespace = 0;
	public array $params = [];

	public function getTitle(): ?MediaWiki\Title\Title {
		return new class( $this->present, $this->namespace ) extends MediaWiki\Title\Title {
			public function __construct( private bool $present, private int $namespace ) {
			}

			public function exists(): bool {
				return $this->present;
			}

			public function getNamespace(): int {
				return $this->namespace;
			}
		};
	}

	public function getOutput(): MediaWiki\Output\OutputPage {
		return new class( $this->article ) extends MediaWiki\Output\OutputPage {
			public function __construct( private bool $article ) {
			}

			public function isArticle(): bool {
				return $this->article;
			}
		};
	}

	public function getRequest(): WebRequest {
		return new class( $this->params ) extends WebRequest {
			public function __construct( private array $params ) {
			}

			public function getVal( string $name, ?string $default = null ): ?string {
				return $this->params[$name] ?? $default;
			}

			public function getCheck( string $name ): bool {
				return array_key_exists( $name, $this->params );
			}
		};
	}
};
$missingData = new ReflectionMethod( SkinWhale::class, 'getNotFoundPageData' );
$sidebar = new ReflectionMethod( SkinWhale::class, 'shouldRenderSidebar' );
$mobileRecent = new ReflectionMethod( SkinWhale::class, 'shouldRenderMobileLiveRecent' );
if ( !$missingData->invoke( $missingSkin )['has-not-found'] || !$sidebar->invoke( $missingSkin ) ||
	!$mobileRecent->invoke( $missingSkin, false ) ||
	!in_array( 'skins.whale.liverc', $missingSkin->getWhaleClientModules(), true ) ||
	!in_array( 'skins.whale.revisionNotice', $missingSkin->getWhaleClientModules(), true )
) {
	throw new RuntimeException( 'A normal missing page must keep the sidebar and recent feeds.' );
}
foreach ( [ [ 'handheld' => '1' ], [ 'useformat' => 'mobile' ], [ 'mobileaction' => 'toggle_view_mobile' ] ] as $params ) {
	$missingSkin->params = $params;
	if ( $sidebar->invoke( $missingSkin ) || !$mobileRecent->invoke( $missingSkin, false ) ) {
		throw new RuntimeException( 'Mobile missing pages must keep the mobile feed without a desktop sidebar.' );
	}
}
foreach ( [
	[ true, true, 0, [] ], [ false, false, 0, [] ],
	[ false, true, NS_SPECIAL, [] ], [ false, true, NS_MEDIAWIKI, [] ],
	[ false, true, 0, [ 'action' => 'edit' ] ], [ false, true, 0, [ 'action' => 'submit' ] ],
	[ false, true, 0, [ 'action' => 'history' ] ], [ false, true, 0, [ 'oldid' => '12' ] ],
	[ false, true, 0, [ 'diff' => '0' ] ], [ false, true, 0, [ 'veaction' => 'edit' ] ],
] as [ $present, $article, $namespace, $params ] ) {
	$missingSkin->present = $present;
	$missingSkin->article = $article;
	$missingSkin->namespace = $namespace;
	$missingSkin->params = $params;
	if ( $missingData->invoke( $missingSkin )['has-not-found'] ) {
		throw new RuntimeException( 'The missing-page notice must not replace core messages, permission errors, or editing views.' );
	}
	if ( !$present && in_array( 'skins.whale.revisionNotice', $missingSkin->getWhaleClientModules(), true ) ) {
		throw new RuntimeException( 'Creation checks must skip system messages, errors, historical views, and editors.' );
	}
}
$missingSkin->present = true;
$missingSkin->params = [ 'veaction' => 'edit' ];
if ( !in_array( 'skins.whale.revisionNotice', $missingSkin->getWhaleClientModules(), true ) ) {
	throw new RuntimeException( 'VisualEditor must load revision checks for existing pages.' );
}
$renderer = new WhaleRenderer( $skin );
$GLOBALS['wgWhaleEnableExternalLinkWarning'] = true;
$GLOBALS['wgWhaleExternalLinkTrustedDomains'] = [ 'allowed.test', '*.children.test', false ];
$warningData = $renderer->getExternalLinkWarningData();
if ( json_decode( $warningData['trusted-domains'], true ) !== [ 'allowed.test', '*.children.test' ] ||
	!in_array( 'skins.whale.externalLinkWarning', $moduleSkin->getWhaleClientModules(), true )
) {
	throw new RuntimeException( 'Enabled warnings must pass trusted domains and load on history pages too.' );
}
$GLOBALS['wgWhaleEnableExternalLinkWarning'] = false;
if ( $renderer->getExternalLinkWarningData() !== [] ||
	in_array( 'skins.whale.externalLinkWarning', $moduleSkin->getWhaleClientModules(), true )
) {
	throw new RuntimeException( 'Disabled external warnings must omit both markup and the client module.' );
}
unset( $GLOBALS['wgWhaleEnableExternalLinkWarning'], $GLOBALS['wgWhaleExternalLinkTrustedDomains'] );
$account = new WhaleAccountRenderer( $skin );
if ( $renderer->getLoginData() !== $account->getLoginData() ||
	$renderer->getLoginModalData() !== $account->getLoginModalData()
) {
	throw new RuntimeException( 'The renderer must delegate account presentation without changing its contract.' );
}
foreach ( [ null, [], [ 'links' => [] ], [ 'links' => [ 'invalid' ] ] ] as $tool ) {
	if ( WhalePersonalTools::getFirstLinkField( $tool, 'href' ) !== null ||
		WhalePersonalTools::getFirstLinkCounter( $tool ) !== 0
	) {
		throw new RuntimeException( 'Malformed optional personal tools must not invent fields or counters.' );
	}
}
$tool = [ 'links' => [ [ 'href' => '/logout', 'data' => [ 'counter-num' => '4' ] ] ] ];
if ( WhalePersonalTools::getFirstLinkField( $tool, 'href' ) !== '/logout' ||
	WhalePersonalTools::getFirstLinkCounter( $tool ) !== 4
) {
	throw new RuntimeException( 'Structured core personal tools must retain their link and notification count.' );
}
$notificationSkin = new class extends SkinWhale {
	public array $tools = [];

	public function getWhalePersonalTools(): array {
		return $this->tools;
	}

	public function makeWhaleListItem( string $key, array $item ): string {
		return $key;
	}

	public function getLanguage(): Language {
		return new class extends Language {
			public function formatNum( mixed $number ): string {
				return (string)$number;
			}
		};
	}
};
$notificationRenderer = new WhaleRenderer( $notificationSkin );
$notificationData = new ReflectionMethod( WhaleRenderer::class, 'getNotificationData' );
foreach ( [
	[ [], [], null ],
	[ [ 0, 0 ], [], null ],
	[ [ 2, 0 ], [ 'notifications-alert' ], '2' ],
	[ [ 0, 3 ], [ 'notifications-notice' ], '3' ],
	[ [ 2, 3 ], [ 'notifications-alert', 'notifications-notice' ], '5' ],
	[ [ 60, 40 ], [ 'notifications-alert', 'notifications-notice' ], '99+' ],
] as [ $counts, $desktopKeys, $mobileCount ] ) {
	$notificationSkin->tools = [];
	foreach ( $counts as $index => $count ) {
		$key = [ 'notifications-alert', 'notifications-notice' ][$index];
		$notificationSkin->tools[$key] = [ 'links' => [ [ 'data' => [ 'counter-num' => $count ] ] ] ];
	}
	$data = $notificationData->invoke( $notificationRenderer );
	if ( $data['has-notifications'] !== ( $mobileCount !== null ) ||
		array_column( $data['notifications'], 'html' ) !== $desktopKeys ||
		( $data['mobile-notification']['count'] ?? null ) !== $mobileCount
	) {
		throw new RuntimeException( 'Show both unread Echo categories on desktop and their total on mobile.' );
	}
}
if ( WhaleIcon::render( 'invalid"><script>' ) !== '' || WhaleIcon::render( 'unknown-icon' ) !== '' ) {
	throw new RuntimeException( 'Only names from the icon allowlist may render SVG.' );
}

$breadcrumbs = '<div class="subpages">&lt; <a href="/w/상위_문서">상위 문서</a></div>';
$sourceHref = '/w/index.php?title=3%ED%83%B1_3%ED%9E%90&redirect=no';
$redirect = '<span class="mw-redirectedfrom custom-note" lang="ko">' .
	'<a href="/w/도움말:넘겨주기">넘겨주기</a>&nbsp;: ' .
	'<a class="mw-redirect" href="' . htmlspecialchars( $sourceHref, ENT_QUOTES, 'UTF-8' ) .
	'" title="3탱 &quot;3힐&quot; &amp; 구버전"><bdi>3탱 3힐</bdi></a></span>';
$split = WhaleArticleDecorator::splitSubtitleHtml(
	'<div id="mw-content-subtitle">' . $breadcrumbs . $redirect . '</div>'
);
if ( str_contains( $split['subtitle'], 'mw-redirectedfrom' ) ||
	!str_contains( $split['subtitle'], 'class="subpages"' ) || $split['redirect'] === ''
) {
	throw new RuntimeException( 'Redirect origins must leave breadcrumbs in the ordinary subtitle.' );
}
$subtitleDom = new DOMDocument();
$subtitleDom->loadHTML( '<?xml encoding="utf-8" ?><div>' . $split['subtitle'] . '</div>' );
$parentLink = $subtitleDom->getElementsByTagName( 'a' )->item( 0 );
if ( !$parentLink instanceof DOMElement || $parentLink->textContent !== '상위 문서' ||
	rawurldecode( $parentLink->getAttribute( 'href' ) ) !== '/w/상위_문서'
) {
	throw new RuntimeException( 'The breadcrumb label and destination must survive subtitle separation.' );
}
$redirectDom = new DOMDocument();
$redirectDom->loadHTML(
	'<?xml encoding="utf-8" ?><div>' . $split['redirect'] . '</div>',
	LIBXML_NOERROR | LIBXML_NOWARNING
);
$sourceLink = $redirectDom->getElementsByTagName( 'a' )->item( 1 );
if ( !$sourceLink instanceof DOMElement || $sourceLink->getAttribute( 'href' ) !== $sourceHref ||
	$sourceLink->textContent !== '3탱 3힐' ||
	$sourceLink->getAttribute( 'title' ) !== '3탱 "3힐" & 구버전' ||
	$redirectDom->getElementsByTagName( 'span' )->item( 0 )?->getAttribute( 'lang' ) !== 'ko' ||
	rawurldecode( $redirectDom->getElementsByTagName( 'a' )->item( 0 )?->getAttribute( 'href' ) ?? '' ) !== '/w/도움말:넘겨주기'
) {
	throw new RuntimeException( 'Separating redirect notices must preserve Unicode, entities, URLs and attributes.' );
}
foreach ( [ '', $breadcrumbs, 'mw-redirectedfrom', '<span class="mw-redirectedfrom-extra">다른 부제</span>' ] as $subtitle ) {
	if ( WhaleArticleDecorator::splitSubtitleHtml( $subtitle ) !== [ 'subtitle' => $subtitle, 'redirect' => '' ] ) {
		throw new RuntimeException( 'Non-redirect subtitles must remain unchanged.' );
	}
}
$onlyRedirect = WhaleArticleDecorator::splitSubtitleHtml( '<div id="mw-content-subtitle">' . $redirect . '</div>' );
if ( $onlyRedirect['subtitle'] !== '' || $onlyRedirect['redirect'] === '' ) {
	throw new RuntimeException( 'A redirect-only subtitle must not leave an empty breadcrumb row.' );
}
$multipleRedirects = WhaleArticleDecorator::splitSubtitleHtml( $redirect . $redirect );
if ( $multipleRedirects['subtitle'] !== '' || substr_count( $multipleRedirects['redirect'], 'mw-redirectedfrom' ) !== 2 ) {
	throw new RuntimeException( 'Every native redirect notice must survive extraction once.' );
}

$userPageSkin = new class extends SkinWhale {
	public function getTitle(): ?MediaWiki\Title\Title {
		return new class extends MediaWiki\Title\Title {
			public function getText(): string {
				return 'Example/Notes';
			}

			public function getRootText(): string {
				return 'Example';
			}

			public function inNamespaces( int ...$namespaces ): bool {
				return in_array( NS_USER, $namespaces, true );
			}
		};
	}
};
SpecialPage::$testRequests = [];
( new WhaleRenderer( $userPageSkin ) )->getContentToolsData();
if ( !in_array( [ 'Contributions', 'Example' ], SpecialPage::$testRequests, true ) ) {
	throw new RuntimeException( 'A user subpage must link to the contributions of its owner.' );
}

foreach ( [ true, false ] as $talkExists ) {
	$talkSkin = new class( $talkExists ) extends SkinWhale {
		public function __construct( private bool $talkExists ) {
		}

		public function getTitle(): ?MediaWiki\Title\Title {
			return new class( $this->talkExists ) extends MediaWiki\Title\Title {
				public function __construct( private bool $talkExists ) {
				}

				public function getTalkPage(): MediaWiki\Title\Title {
					return new class( $this->talkExists ) extends MediaWiki\Title\Title {
						public function __construct( private bool $present ) {
						}

						public function exists(): bool {
							return $this->present;
						}
					};
				}
			};
		}
	};
	$linkRendererClass = get_class( MediaWiki\MediaWikiServices::getInstance()->getLinkRenderer() );
	$linkRendererClass::$testAttributes = [];
	( new WhaleRenderer( $talkSkin ) )->getContentToolsData();
	$nofollow = array_filter(
		$linkRendererClass::$testAttributes,
		static fn ( array $attributes ): bool => ( $attributes['rel'] ?? '' ) === 'nofollow'
	);
	if ( count( $nofollow ) !== ( $talkExists ? 0 : 1 ) ) {
		throw new RuntimeException( 'Only the link to a missing talk page must be marked nofollow.' );
	}
}

$avatarCache = new class extends MediaWiki\WANObjectCache {
	public array $values = [];
	public int $misses = 0;

	public function getWithSetCallback( string $key, int $ttl, callable $callback ): mixed {
		if ( !array_key_exists( $key, $this->values ) ) {
			$this->misses++;
			$this->values[$key] = $callback( false, $ttl );
		}
		return $this->values[$key];
	}
};
MediaWiki\MediaWikiServices::$testCache = $avatarCache;
$getAvatar = new ReflectionMethod( WhaleAccountRenderer::class, 'getAvatarSrc' );
$firstAvatar = $getAvatar->invoke( null, 'reader', 'identicon', [] );
if ( !str_starts_with( (string)$firstAvatar, 'data:image/svg+xml' ) ||
	$getAvatar->invoke( null, 'reader', 'identicon', [] ) !== $firstAvatar || $avatarCache->misses !== 1
) {
	throw new RuntimeException( 'The same user and settings must reuse one saved avatar.' );
}
foreach ( [ [ 'other', 'identicon', [] ], [ 'reader', 'rings', [] ], [ 'reader', 'identicon', [ 'size' => 32 ] ] ] as $change ) {
	$getAvatar->invoke( null, ...$change );
}
if ( $avatarCache->misses !== 4 ) {
	throw new RuntimeException( 'A different user, style, or option must create another avatar.' );
}
MediaWiki\MediaWikiServices::$testCache = null;
