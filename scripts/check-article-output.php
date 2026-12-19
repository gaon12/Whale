<?php

/** Check article output boundaries without starting MediaWiki. */
require_once __DIR__ . '/../tests/phpstan/mediawiki-stubs.php';
require_once __DIR__ . '/../src/WhaleHooks.php';
require_once __DIR__ . '/../src/WhaleArticleDecorator.php';
require_once __DIR__ . '/../src/WhaleMainPage.php';

$title = new MediaWiki\Title\Title();
foreach ( [
	[ [], true ],
	[ [ 'oldid' => '12' ], true ],
	[ [ 'diff' => 'next' ], false ],
	[ [ 'diff' => '0' ], false ],
	[ [ 'diff' => '' ], false ],
	[ [ 'veaction' => 'edit' ], false ],
	[ [ 'action' => 'edit' ], false ],
	[ [ 'action' => 'submit' ], false ],
	[ [ 'action' => 'history' ], false ],
] as [ $params, $expected ] ) {
	$request = new class( $params ) extends WebRequest {
		/** @param array<string,string> $params */
		public function __construct( private array $params ) {
		}

		public function getVal( string $name, ?string $default = null ): ?string {
			return $this->params[$name] ?? $default;
		}

		public function getCheck( string $name ): bool {
			return array_key_exists( $name, $this->params );
		}
	};
	if ( WhaleHooks::isArticleView( $title, $request ) !== $expected ||
		WhaleHooks::isArticleView( null, $request )
	) {
		throw new RuntimeException( 'Only article views, including old revisions, should enable article controls.' );
	}
	if ( $expected ) {
		continue;
	}
	$out = new class( $title, $request ) extends OutputPage {
		public function __construct( private MediaWiki\Title\Title $title, private WebRequest $request ) {
		}

		public function getTitle(): ?MediaWiki\Title\Title {
			return $this->title;
		}

		public function getRequest(): WebRequest {
			return $this->request;
		}

		public function getSkin(): ?Skin {
			return new class extends Skin {
				public function getSkinName(): string {
					return 'whale';
				}

				public function getUser(): User {
					throw new RuntimeException( 'Skipped views must return before reading user preferences.' );
				}
			};
		}
	};
	$html = '<h2 id="heading">Heading</h2><table><tr><td> </td></tr></table>';
	$original = $html;
	WhaleHooks::onOutputPageBeforeHTML( $out, $html );
	if ( $html !== $original ) {
		throw new RuntimeException( 'Diffs and editors must keep the original HTML without DOM decoration.' );
	}
}

$special = new class extends MediaWiki\Title\Title {
	public function getNamespace(): int {
		return NS_SPECIAL;
	}
};
if ( WhaleHooks::isArticleView( $special, new WebRequest() ) ) {
	throw new RuntimeException( 'Special pages must not enable article controls.' );
}

$missing = new class extends MediaWiki\Title\Title {
	public function exists(): bool {
		return false;
	}
};
if ( WhaleHooks::isArticleView( $missing, new WebRequest() ) ) {
	throw new RuntimeException( 'A missing page must not enable article section features.' );
}
$revisionRequest = new class extends WebRequest {
	public function getCheck( string $name ): bool {
		return $name === 'oldid';
	}
};
if ( !WhaleHooks::isArticleView( $missing, $revisionRequest ) ) {
	throw new RuntimeException( 'An existing old revision can still be read after the current page is deleted.' );
}

$cache = new class extends MediaWiki\WANObjectCache {
	public array $entries = [];
	public int $hits = 0;
	public int $misses = 0;
	public int $lastTtl = 0;

	public function getWithSetCallback( string $key, int $ttl, callable $callback ): mixed {
		if ( isset( $this->entries[$key] ) ) {
			$this->hits++;
			return $this->entries[$key];
		}
		$this->misses++;
		$html = $callback( false, $ttl );
		$this->lastTtl = $ttl;
		if ( $ttl !== self::TTL_UNCACHEABLE ) {
			$this->entries[$key] = $html;
		}
		return $html;
	}
};
MediaWiki\MediaWikiServices::$testCache = $cache;
$skin = new class extends Skin {
	public User $user;
	public string $language = 'en';
	public string $copyLabel = 'Copy heading';
	public bool $mainPage = false;
	public string $siteName = 'Example';
	public int $userReads = 0;

	public function __construct() {
		$this->user = new User();
	}

	public function getSkinName(): string {
		return 'whale';
	}

	public function getTitle(): ?MediaWiki\Title\Title {
		return new class( $this->mainPage ) extends MediaWiki\Title\Title {
			public function __construct( private bool $mainPage ) {
			}

			public function isMainPage(): bool {
				return $this->mainPage;
			}
		};
	}

	public function getUser(): User {
		$this->userReads++;
		return $this->user;
	}

	public function getLanguage(): Language {
		return new class( $this->language ) extends Language {
			public function __construct( private string $code ) {
			}

			public function getCode(): string {
				return $this->code;
			}
		};
	}

	public function getConfig(): Config {
		return new class( $this->siteName ) extends Config {
			public function __construct( private string $siteName ) {
			}

			public function get( string $name ): mixed {
				return $name === 'Sitename' ? $this->siteName : null;
			}
		};
	}

	public function msg( string $key, mixed ...$params ): Message {
		$text = match ( $key ) {
			'whale-heading-link-copy' => $this->copyLabel,
			'whale-mainpage-welcome' => 'Welcome to ' . $params[0],
			default => $this->language . ':' . $key,
		};
		return new class( $text ) extends Message {
			public function __construct( private string $label ) {
			}

			public function text(): string {
				return $this->label;
			}
		};
	}
};
$out = new class( $skin ) extends OutputPage {
	public bool $article = true;
	public bool $missing = false;

	public function __construct( private Skin $skin ) {
	}

	public function getSkin(): ?Skin {
		return $this->skin;
	}

	public function getTitle(): ?MediaWiki\Title\Title {
		return $this->missing ? new class extends MediaWiki\Title\Title {
			public function exists(): bool {
				return false;
			}
		} : $this->skin->getTitle();
	}

	public function isArticle(): bool {
		return $this->article;
	}
};
$render = static function ( string $html ) use ( $out ): string {
	WhaleHooks::onOutputPageBeforeHTML( $out, $html );
	return $html;
};

foreach ( [ [ false, false ], [ true, true ] ] as [ $article, $missingPage ] ) {
	$out->article = $article;
	$out->missing = $missingPage;
	$html = '<h2 id="error">A system notice</h2>';
	if ( $render( $html ) !== $html || $skin->userReads !== 0 || $cache->misses !== 0 ) {
		throw new RuntimeException( 'Missing pages and non-article errors must skip preferences, cache access, and decoration.' );
	}
}
$out->article = true;
$out->missing = false;

$plain = "<p title='keep-quotes'>&#x41;</p>";
if ( $render( $plain ) !== $plain || $skin->userReads !== 0 || $cache->misses !== 0 ) {
	throw new RuntimeException( 'Plain fragments must skip preferences, labels, cache access, and DOM work.' );
}
$source = file_get_contents( __DIR__ . '/../tests/fixtures/headings-parsoid.html' ) .
	'<div class="whale-folding"><div class="whale-folding-body">Folded text</div></div>';
$first = $render( $source );
if ( $render( $source ) !== $first || $cache->misses !== 1 || $cache->hits !== 1 || $cache->lastTtl !== 3600 ) {
	throw new RuntimeException( 'Repeated HTML must reuse the cached decoration without calling the DOM callback.' );
}
if ( !str_contains( $first, 'aria-label="Copy heading"' ) ||
	!str_contains( $first, 'data-expand-label="en:whale-folding-expand"' )
) {
	throw new RuntimeException( 'Cached output must use the resolved labels included in its key.' );
}
foreach ( [
	[ 'whale-content-section-collapse', 'off', 'whale-section-toggle' ],
	[ 'whale-content-folding', 'open', 'whale-folding' ],
	[ 'whale-heading-anchors', false, 'whale-heading-anchor' ],
] as [ $option, $value, $control ] ) {
	$misses = $cache->misses;
	$skin->user->testOptions[$option] = $value;
	$changed = $render( $source );
	if ( $cache->misses !== $misses + 1 || $changed === $first ||
		( ( $value === 'off' || $value === false ) && str_contains( $changed, $control ) )
	) {
		throw new RuntimeException( "The $option preference must select a separate decoration." );
	}
	$skin->user->testOptions = [];
	if ( $render( $source ) !== $first ) {
		throw new RuntimeException( 'Restoring preferences must reuse the original variant.' );
	}
}
$skin->language = 'ko';
$korean = $render( $source );
if ( $korean === $first || !str_contains( $korean, 'ko:whale-section-expand' ) ) {
	throw new RuntimeException( 'Interface languages must have independent cache entries and labels.' );
}
$skin->language = 'en';
$skin->copyLabel = 'Updated copy label';
if ( !str_contains( $render( $source ), 'aria-label="Updated copy label"' ) ) {
	throw new RuntimeException( 'Message edits must take effect without waiting for the decoration TTL.' );
}
$skin->copyLabel = 'Copy heading';
if ( !str_contains( $render( $source . '<p>New revision</p>' ), 'New revision' ) ) {
	throw new RuntimeException( 'Changed parser output must select a new cache entry.' );
}
$skin->mainPage = true;
$home = '<div class="mw-parser-output"><div class="whale-home"><span class="whale-home-title">Old title</span></div></div>';
if ( !str_contains( $render( $home ), 'Welcome to Example' ) ) {
	throw new RuntimeException( 'Cached main-page decoration must use the current welcome label.' );
}
$skin->siteName = 'Changed site';
if ( !str_contains( $render( $home ), 'Welcome to Changed site' ) ) {
	throw new RuntimeException( 'Site name changes must select a new main-page cache entry.' );
}
$skin->mainPage = false;
foreach ( [
	'wgWhaleEnableSectionCollapse' => 'whale-section-toggle',
	'wgWhaleEnableHeadingAnchors' => 'whale-heading-anchor',
] as $setting => $control ) {
	$GLOBALS[$setting] = false;
	if ( str_contains( $render( $source ), $control ) ) {
		throw new RuntimeException( "Disabling $setting must not reuse enabled controls from cache." );
	}
	unset( $GLOBALS[$setting] );
}
$GLOBALS['wgWhaleEnableFoldingBlocks'] = false;
$disabled = $render( $source );
if ( !str_contains( $disabled, 'is-disabled' ) || !str_contains( $disabled, ' disabled' ) ) {
	throw new RuntimeException( 'Disabling folding blocks must select the readable disabled variant.' );
}
unset( $GLOBALS['wgWhaleEnableFoldingBlocks'] );
$misses = $cache->misses;
$entries = count( $cache->entries );
$large = '<h2 id="large">Large</h2><p>' . str_repeat( 'x', 524289 ) . '</p>';
if ( !str_contains( $render( $large ), 'whale-section-toggle' ) || $cache->misses !== $misses ) {
	throw new RuntimeException( 'Oversized input must still decorate but bypass cache access.' );
}
$expanded = $render( str_repeat( '<h2 id="many">Heading</h2><p>Text</p>', 2000 ) );
if ( strlen( $expanded ) <= 524288 || $cache->lastTtl !== $cache::TTL_UNCACHEABLE ||
	count( $cache->entries ) !== $entries
) {
	throw new RuntimeException( 'Oversized decorated output must not be stored in the cache.' );
}
MediaWiki\MediaWikiServices::$testCache = null;
if ( $render( $source ) !== $first ) {
	throw new RuntimeException( 'A non-persistent cache must still return the same decorated HTML.' );
}
