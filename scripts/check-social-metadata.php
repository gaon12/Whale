<?php

/** Check sharing metadata without parsing HTML or starting MediaWiki. */
require_once __DIR__ . '/../tests/phpstan/mediawiki-stubs.php';
require_once __DIR__ . '/../src/WhaleHooks.php';
require_once __DIR__ . '/../src/WhaleSocialMetadata.php';

use MediaWiki\Output\OutputPage;
use MediaWiki\Registration\ExtensionRegistry;
use MediaWiki\Title\Title;

$config = new class extends Config {
	public array $values = [
		'Sitename' => 'Example Wiki',
		'CanonicalServer' => 'https://wiki.example',
		'Server' => 'https://other.example',
		'Logo' => '/logo.png',
		'WhaleOgLogo' => null,
		'XAccount' => 'example',
	];

	public function get( string $name ): mixed {
		return $this->values[$name] ?? null;
	}
};
$out = new class extends OutputPage {
	public array $meta = [];
	public array $head = [];
	public array $links = [];
	public WebRequest $request;
	public bool $exists = true;
	public bool $mainPage = false;
	public int $namespace = 0;
	public bool $article = true;
	public string|false $canonical = false;

	public function __construct() {
		$this->request = new WebRequest();
	}

	public function getTitle(): ?Title {
		return new class( $this->exists, $this->mainPage, $this->namespace ) extends Title {
			public function __construct( private bool $present, private bool $mainPage, private int $namespace ) {
			}

			public function exists(): bool {
				return $this->present;
			}

			public function isMainPage(): bool {
				return $this->mainPage;
			}

			public function getNamespace(): int {
				return $this->namespace;
			}

			public function getPrefixedText(): string {
				return '문서 & "Example"';
			}

			public function getCanonicalURL(): string {
				return 'https://wiki.example/wiki/Article';
			}
		};
	}

	public function getRequest(): WebRequest {
		return $this->request;
	}

	public function getMetaTags(): array {
		return $this->meta;
	}

	public function addMeta( string $name, string $value ): void {
		$this->meta[] = [ $name, $value ];
	}

	public function hasHeadItem( string $name ): bool {
		return isset( $this->head[$name] );
	}

	public function getCanonicalUrl(): string|false {
		return $this->canonical;
	}

	public function setCanonicalUrl( string $url ): void {
		$this->canonical = $url;
	}

	public function getLinkTags(): array {
		return $this->links;
	}

	public function getHeadItemsArray(): array {
		return array_filter( $this->head, 'is_string' );
	}

	public function isArticle(): bool {
		return $this->article;
	}
};
$out->meta = [ [ 'Description', 'A lead with "quotes" & <text>.' ] ];
WhaleSocialMetadata::addToOutput( $out, $config );
$expected = [
	'Description' => 'A lead with "quotes" & <text>.',
	'og:type' => 'website',
	'og:title' => '문서 & "Example"',
	'og:site_name' => 'Example Wiki',
	'og:url' => 'https://wiki.example/wiki/Article',
	'og:description' => 'A lead with "quotes" & <text>.',
	'og:image' => 'https://wiki.example/logo.png',
	'twitter:card' => 'summary',
	'twitter:description' => 'A lead with "quotes" & <text>.',
	'twitter:site' => '@example',
	'twitter:creator' => '@example',
];
if ( array_column( $out->meta, 1, 0 ) !== $expected ) {
	throw new RuntimeException( 'Use existing plain text and configured canonical URLs; let MediaWiki escape the values.' );
}
if ( $out->canonical !== 'https://wiki.example/wiki/Article' ) {
	throw new RuntimeException( 'An ordinary article must get a canonical URL without extra site configuration.' );
}
foreach ( [ 'link', 'head', 'core', 'disabled' ] as $provider ) {
	$other = clone $out;
	$other->canonical = false;
	$other->meta = [];
	$other->links = $provider === 'link' ? [ [ 'rel' => 'CANONICAL', 'href' => 'https://other.example/page' ] ] : [];
	$other->head = $provider === 'head' ? [ 'seo-canonical' => '<link rel="canonical" href="https://other.example/page">' ] : [];
	$config->values['EnableCanonicalServerLink'] = $provider === 'core';
	$config->values['WhaleEnableCanonicalLink'] = $provider !== 'disabled';
	WhaleSocialMetadata::addToOutput( $other, $config );
	if ( $other->canonical !== false ) {
		throw new RuntimeException( 'Core, existing canonical links, and a skin opt-out must be respected.' );
	}
}
$config->values['EnableCanonicalServerLink'] = false;
$config->values['WhaleEnableCanonicalLink'] = true;
WhaleSocialMetadata::addToOutput( $out, $config );
if ( count( $out->meta ) !== count( $expected ) ) {
	throw new RuntimeException( 'Repeated calls must not duplicate tags.' );
}
$out->meta = [ [ 'OG:Title', 'Extension title' ], [ 'twitter:card', 'summary_large_image' ] ];
$out->head = [
	'meta:property:og:type' => true,
	'meta:property:og:url' => true,
	'meta:property:og:description' => true,
	'meta:property:og:image' => true,
];
WhaleSocialMetadata::addToOutput( $out, $config );
$names = array_column( $out->meta, 0 );
if ( array_intersect( $names, [ 'og:title', 'og:type', 'og:url', 'og:description', 'og:image', 'twitter:description' ] ) ||
	count( array_keys( $names, 'twitter:card', true ) ) !== 1
) {
	throw new RuntimeException( 'Respect extension metadata, including OpenGraphMeta head items and absent descriptions.' );
}
$out->meta = [ [ 'description', 'Existing lead.' ] ];
WhaleSocialMetadata::addToOutput( $out, $config );
if ( array_column( $out->meta, 1, 0 )['twitter:description'] !== 'Existing lead.' ) {
	throw new RuntimeException( 'Sharing summaries must reuse the existing description.' );
}
$out->head = [];
$out->meta = [];
ExtensionRegistry::$testExtensions['WikiSEO'] = true;
WhaleSocialMetadata::addToOutput( $out, $config );
if ( $out->meta !== [] ) {
	throw new RuntimeException( 'WikiSEO owns tags that may be emitted after skin initialization.' );
}
ExtensionRegistry::$testExtensions = [];
foreach ( [ [ 'diff' => '0' ], [ 'action' => 'edit' ], [ 'action' => 'history' ],
	[ 'oldid' => '42' ], [ 'veaction' => 'edit' ],
] as $params ) {
	$out->request = new class( $params ) extends WebRequest {
		public function __construct( private array $params ) {
		}

		public function getVal( string $name, ?string $default = null ): ?string {
			return $this->params[$name] ?? $default;
		}

		public function getCheck( string $name ): bool {
			return array_key_exists( $name, $this->params );
		}
	};
	WhaleSocialMetadata::addToOutput( $out, $config );
	if ( $out->meta !== [] ) {
		throw new RuntimeException( 'Do not describe an editor, diff, history, or old revision as the current article.' );
	}
}
$out->request = new WebRequest();
$out->exists = false;
WhaleSocialMetadata::addToOutput( $out, $config );
$out->exists = true;
$out->namespace = NS_SPECIAL;
WhaleSocialMetadata::addToOutput( $out, $config );
$out->namespace = 0;
$out->article = false;
WhaleSocialMetadata::addToOutput( $out, $config );
if ( $out->meta !== [] ) {
	throw new RuntimeException( 'Skip missing pages, special pages, and non-article output such as core error pages.' );
}
$out->article = true;
$out->mainPage = true;
$out->canonical = 'https://wiki.example/wiki/Canonical';
WhaleSocialMetadata::addToOutput( $out, $config );
$tags = array_column( $out->meta, 1, 0 );
if ( $tags['og:title'] !== 'Example Wiki' || $tags['og:url'] !== $out->canonical ) {
	throw new RuntimeException( 'Use the site name for the main page and honor an explicit canonical URL.' );
}
$out->meta = [];
$out->canonical = 'https://wiki.example/wiki/Canonical#Section';
WhaleSocialMetadata::addToOutput( $out, $config );
if ( array_column( $out->meta, 1, 0 )['og:url'] !== 'https://wiki.example/wiki/Canonical' ) {
	throw new RuntimeException( 'The shared page address must not include a section from a redirect.' );
}
$out->canonical = 'https://wiki.example/wiki/Canonical';
foreach ( [
	[ '/custom.png', 'https://wiki.example/custom.png' ],
	[ '//cdn.example/image.png', 'https://cdn.example/image.png' ],
	[ 'https://cdn.example/image.png', 'https://cdn.example/image.png' ],
	[ 'javascript:alert(1)', 'https://wiki.example/logo.png' ],
	[ 'data:image/png;base64,abc', 'https://wiki.example/logo.png' ],
	[ 'https://user:secret@cdn.example/image.png', 'https://wiki.example/logo.png' ],
	[ "https://cdn.example/\r\nimage.png", 'https://wiki.example/logo.png' ],
	[ 'https://cdn.example/"image.png', 'https://wiki.example/logo.png' ],
	[ 'https://cdn.example\\@evil.example/image.png', 'https://wiki.example/logo.png' ],
	[ 'https://cdn.example/image with space.png', 'https://wiki.example/logo.png' ],
	[ [ 'invalid' ], 'https://wiki.example/logo.png' ],
] as [ $image, $expectedImage ] ) {
	$config->values['WhaleOgLogo'] = $image;
	$out->meta = [];
	WhaleSocialMetadata::addToOutput( $out, $config );
	if ( array_column( $out->meta, 1, 0 )['og:image'] !== $expectedImage ) {
		throw new RuntimeException( 'Accept HTTP image URLs and resolve local logos; reject unsafe or malformed values.' );
	}
}
$config->values['CanonicalServer'] = 'https://wiki.example:8443/path?ignored=1';
$config->values['WhaleOgLogo'] = '/custom.png';
$out->meta = [];
WhaleSocialMetadata::addToOutput( $out, $config );
if ( array_column( $out->meta, 1, 0 )['og:image'] !== 'https://wiki.example:8443/custom.png' ) {
	throw new RuntimeException( 'A root-relative image must resolve against the configured origin.' );
}
$config->values['CanonicalServer'] = null;
$config->values['Server'] = 'http://wiki.example';
$config->values['WhaleOgLogo'] = '//cdn.example/logo.png';
$config->values['XAccount'] = '@example';
$out->meta = [];
WhaleSocialMetadata::addToOutput( $out, $config );
$tags = array_column( $out->meta, 1, 0 );
if ( $tags['og:image'] !== 'http://cdn.example/logo.png' || $tags['twitter:site'] !== '@example' ) {
	throw new RuntimeException( 'Resolve protocol-relative images and avoid repeated account prefixes.' );
}
$config->values['WhaleOgLogo'] = 'data:image/png;base64,abc';
$config->values['Logo'] = 'javascript:alert(1)';
$config->values['XAccount'] = '@@';
$out->canonical = 'https://user:secret@wiki.example/wiki/Article';
$out->meta = [];
WhaleSocialMetadata::addToOutput( $out, $config );
$tags = array_column( $out->meta, 1, 0 );
if ( isset( $tags['og:image'] ) || isset( $tags['og:url'] ) || isset( $tags['twitter:site'] ) ) {
	throw new RuntimeException( 'Invalid configuration must not publish credentials, unsafe images, or empty accounts.' );
}
