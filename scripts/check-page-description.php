<?php

/** Check the TextExtracts metadata bridge without starting MediaWiki. */
require_once __DIR__ . '/../tests/phpstan/mediawiki-stubs.php';
require_once __DIR__ . '/../src/WhaleHooks.php';
require_once __DIR__ . '/../src/WhaleLeadParagraph.php';
require_once __DIR__ . '/../src/WhalePageDescription.php';

use MediaWiki\Api\ApiMain;
use MediaWiki\Context\IContextSource;
use MediaWiki\Context\RequestContext;
use MediaWiki\Registration\ExtensionRegistry;

$provider = $argv[1] ?? 'none';
$providerClass = new class {
};
if ( $provider === 'article' || $provider === 'both' ) {
	class_alias( $providerClass::class, 'ArticleMetaDescription' );
}
if ( $provider === 'description2' || $provider === 'both' ) {
	class_alias( $providerClass::class, 'Description2' );
}

$out = new class extends MediaWiki\Output\OutputPage {
	public array $meta = [];
	public array $params = [];
	public bool $exists = true;
	public int $namespace = 0;
	public bool $article = true;
	public IContextSource $context;
	public WebRequest $request;

	public function __construct() {
		$this->context = new RequestContext();
		$this->request = new WebRequest();
		$this->mBodytext = '<style>CSS must never be used as a fallback.</style>';
	}

	public function getTitle(): ?MediaWiki\Title\Title {
		return new class( $this->exists, $this->namespace ) extends MediaWiki\Title\Title {
			public function __construct( private bool $present, private int $namespace ) {
			}

			public function exists(): bool {
				return $this->present;
			}

			public function getNamespace(): int {
				return $this->namespace;
			}

			public function getPrefixedText(): string {
				return '도움말:Example';
			}
		};
	}

	public function getRequest(): WebRequest {
		return $this->request;
	}

	public function getContext(): IContextSource {
		return $this->context;
	}

	public function isArticle(): bool {
		return $this->article;
	}

	public function addMeta( string $name, string $value ): void {
		$this->meta[$name][] = $value;
	}

	public function getMetaTags(): array {
		$tags = [];
		foreach ( $this->meta as $name => $values ) {
			foreach ( $values as $value ) {
				$tags[] = [ $name, $value ];
			}
		}
		return $tags;
	}
};

WhalePageDescription::addToOutput( $out );
if ( $out->meta !== [] || ApiMain::$testCalls !== 0 ) {
	throw new RuntimeException( 'A disabled TextExtracts extension must not query or emit a raw HTML fallback.' );
}
// Each output is described at most once, so use a new one after the empty attempt.
$out = clone $out;
ExtensionRegistry::$testExtensions['TextExtracts'] = true;
foreach ( [ 'ArticleMetaDescription', 'Description2', 'WikiSEO' ] as $extension ) {
	ExtensionRegistry::$testExtensions[$extension] = true;
	WhalePageDescription::addToOutput( $out );
	if ( $out->meta !== [] || ApiMain::$testCalls !== 0 ) {
		throw new RuntimeException( 'Registered SEO providers must own descriptions without an extract query.' );
	}
	unset( ExtensionRegistry::$testExtensions[$extension] );
}
$out->meta = [ 'Description' => [ 'An existing description.' ] ];
WhalePageDescription::addToOutput( $out );
if ( $out->meta !== [ 'Description' => [ 'An existing description.' ] ] || ApiMain::$testCalls !== 0 ) {
	throw new RuntimeException( 'An existing description must be preserved without another query.' );
}
$out->meta = [];
ApiMain::$testData = [ 'query' => [ 'pages' => [ 42 => [ 'extract' => [ '*' => 'A clean lead summary.' ] ] ] ] ];
WhalePageDescription::addToOutput( $out );
if ( $provider !== 'none' ) {
	if ( $out->meta !== [] || ApiMain::$testCalls !== 0 ) {
		throw new RuntimeException( 'Either SEO extension must suppress Whale descriptions and extract queries.' );
	}
	exit( 0 );
}
if ( $out->meta !== [ 'description' => [ 'A clean lead summary.' ] ] ) {
	throw new RuntimeException( 'The internal API text must become exactly one description.' );
}
$calls = ApiMain::$testCalls;
WhalePageDescription::addToOutput( $out );
if ( ApiMain::$testCalls !== $calls || count( $out->meta['description'] ) !== 1 ) {
	throw new RuntimeException( 'Repeated initialization must not query or add the same description twice.' );
}
$context = ApiMain::$testContext;
if ( $context?->getContext() !== $out->context || $context->getRequest()->base !== $out->request ||
	$context->getRequest()->testData !== [
		'action' => 'query',
		'prop' => 'extracts',
		'titles' => '도움말:Example',
		'exintro' => '1',
		'explaintext' => '1',
		'exchars' => '120',
		'exsectionformat' => 'plain',
	]
) {
	throw new RuntimeException( 'The query must preserve the reader context and request a plain-text 120-character lead.' );
}

foreach ( [
	[ '짧은 본문입니다.', '짧은 본문입니다.' ],
	[ '  첫째' . "\n\t\u{00A0}" . '둘째  ', '첫째 둘째' ],
	[ str_repeat( '한글🙂', 40 ), str_repeat( '한글🙂', 40 ) ],
	[ str_repeat( '한글🙂', 50 ), mb_substr( str_repeat( '한글🙂', 50 ), 0, 119, 'UTF-8' ) . '…' ],
	// Keep whole sentences when they give enough text.
	[ str_repeat( '가', 58 ) . '다. ' . str_repeat( '나', 80 ), str_repeat( '가', 58 ) . '다.' ],
	[ str_repeat( '가', 118 ) . '다. 나', str_repeat( '가', 118 ) . '다.' ],
	// A short first sentence or a decimal point is not a good place to stop.
	[ '짧다. ' . str_repeat( '가나다라 ', 30 ), rtrim( '짧다. ' . str_repeat( '가나다라 ', 23 ) ) . '…' ],
	[ str_repeat( '가', 60 ) . ' 3.5' . str_repeat( '나', 80 ), str_repeat( '가', 60 ) . '…' ],
	[ 'Quotes " & <text>', 'Quotes " & <text>' ],
] as [ $extract, $expected ] ) {
	$out = clone $out;
	$out->meta = [];
	ApiMain::$testData = [ 'query' => [ 'pages' => [ 42 => [ 'extract' => $extract ] ] ] ];
	WhalePageDescription::addToOutput( $out );
	if ( $out->meta !== [ 'description' => [ $expected ] ] ) {
		throw new RuntimeException( 'Extract text must normalize spaces and preserve Unicode within 120 characters.' );
	}
}
$prose = '이 문장은 문서의 첫 번째 본문 문단이며 설명문으로 쓰인다.';
$section = static fn ( string $html ): string =>
	'<div class="mw-parser-output"><section data-mw-section-id="0">' . $html . '</section></div>';
foreach ( [
	'heading' => $section( '<h2>개요</h2><p>' . $prose . '</p>' ),
	'decorated section' => $section( '<h2>개요</h2><div class="whale-section-body"><p>' . $prose . '</p></div>' ),
	'decorated template' => $section( '<div about="#mwt1"><div class="whale-section-body">' .
		'<p>틀 안에서 만들어진 접기 상자의 문단은 설명문이 될 수 없다.</p></div></div><p>' . $prose . '</p>' ),
	'template' => $section( '<div about="#mwt1"><p>펼치기 접기 단추가 들어 있는 둘러보기 상자의 긴 문장이다.</p></div>' .
		'<p about="#mwt1">틀이 직접 만든 최상위 문단은 설명문이 될 수 없다.</p><p>' . $prose . '</p>' ),
	'quote' => $section( '<blockquote><p>인용 상자 안에 들어 있는 문장은 설명문으로 고르지 않는다.</p></blockquote><p>' .
		$prose . '</p>' ),
	'noise' => $section( '<p>짧은 문단</p><p>' . $prose .
		'<sup class="mw-ref reference">[1]</sup><del>농담</del><style>.a{}</style></p>' ),
	'missing template' => $section( '<p><a class="new" typeof="mw:Transclusion mw:LocalizedAttrs">' .
		'틀:이름이 아주 길어서 최소 길이를 넘는 없는 정보상자 틀</a></p><p>' . $prose . '</p>' ),
	'math' => $section( '<p>[math]\\displaystyle{ 0.123456789012345 }[/math]</p><p>' . $prose . '</p>' ),
	'legacy' => '<div class="mw-parser-output"><p>' . $prose . '</p></div>',
] as $case => $html ) {
	$out = clone $out;
	$out->meta = [];
	$out->mBodytext = $html;
	$calls = ApiMain::$testCalls;
	WhalePageDescription::addToOutput( $out );
	if ( $out->meta !== [ 'description' => [ $prose ] ] || ApiMain::$testCalls !== $calls ) {
		throw new RuntimeException( "The first prose paragraph must be used without an extract query: $case." );
	}
}
$out->mBodytext = '<style>CSS must never be used as a fallback.</style>';

foreach ( [ null, [], [ 'query' => [ 'pages' => null ] ],
	[ 'query' => [ 'pages' => [ 'invalid', [ 'missing' => true ], [ 'extract' => '' ] ] ] ],
	[ 'query' => [ 'pages' => [ [ 'extract' => [ '*' => [] ] ] ] ] ],
	[ 'query' => [ 'pages' => [ [ 'missing' => true, 'extract' => 'Do not use this text.' ] ] ] ],
	[ 'query' => [ 'pages' => [ [ 'invalid' => true, 'extract' => 'Do not use this text.' ] ] ] ],
] as $data ) {
	$out = clone $out;
	$out->meta = [];
	ApiMain::$testData = $data;
	WhalePageDescription::addToOutput( $out );
	if ( $out->meta !== [] ) {
		throw new RuntimeException( 'Missing, empty, or malformed extracts must not produce a description.' );
	}
	$calls = ApiMain::$testCalls;
	WhalePageDescription::addToOutput( $out );
	if ( ApiMain::$testCalls !== $calls ) {
		throw new RuntimeException( 'An empty extract must not be queried twice for the same output.' );
	}
}
$out = clone $out;
ApiMain::$testFailure = true;
WhalePageDescription::addToOutput( $out );
if ( $out->meta !== [] ) {
	throw new RuntimeException( 'API errors must leave the description absent without failing the page.' );
}
ApiMain::$testFailure = false;
foreach ( [ new TypeError( 'Unicode normalization failed.' ), new RuntimeException( 'Extension failed.' ) ] as $error ) {
	$out = clone $out;
	ApiMain::$testException = $error;
	$warnings = count( MediaWiki\Logger\TestLogger::$warnings );
	WhalePageDescription::addToOutput( $out );
	if ( $out->meta !== [] || count( MediaWiki\Logger\TestLogger::$warnings ) !== $warnings + 1 ||
		end( MediaWiki\Logger\TestLogger::$warnings )['exception'] !== $error
	) {
		throw new RuntimeException( 'Dependency errors must be logged and omitted without breaking page rendering.' );
	}
	$calls = ApiMain::$testCalls;
	WhalePageDescription::addToOutput( $out );
	if ( ApiMain::$testCalls !== $calls || count( MediaWiki\Logger\TestLogger::$warnings ) !== $warnings + 1 ) {
		throw new RuntimeException( 'Rendering the same output again must not repeat a failed query or its warning.' );
	}
}
ApiMain::$testException = null;
$out = clone $out;
ApiMain::$testConstructorFailure = true;
WhalePageDescription::addToOutput( $out );
if ( $out->meta !== [] ) {
	throw new RuntimeException( 'API initialization failures must not break page rendering.' );
}
ApiMain::$testConstructorFailure = false;
$released = clone $out;
WhalePageDescription::addToOutput( $released );
$reference = WeakReference::create( $released );
unset( $released );
if ( $reference->get() !== null ) {
	throw new RuntimeException( 'The attempt guard must not retain output objects after a request finishes.' );
}
// Exercise the request boundary itself so accepting numeric values cannot hide a regression.
foreach ( [ 60, true ] as $value ) {
	$invalidRequest = new MediaWiki\Request\DerivativeRequest( new WebRequest(), [ 'value' => $value ] );
	try {
		$invalidRequest->getVal( 'value' );
		throw new RuntimeException( 'The request test double must reject values that fail string normalization.' );
	} catch ( TypeError ) {
		// This matches the normalization failure seen in production.
	}
}
foreach ( [ [ 'diff' => '0' ], [ 'action' => 'edit' ], [ 'action' => 'submit' ],
	[ 'action' => 'history' ], [ 'veaction' => 'edit' ], [ 'oldid' => '42' ],
] as $params ) {
	$out = clone $out;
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
	$calls = ApiMain::$testCalls;
	WhalePageDescription::addToOutput( $out );
	if ( ApiMain::$testCalls !== $calls ) {
		throw new RuntimeException( 'Diffs, editors, history, and old revisions must not query current-page extracts.' );
	}
}
$out->request = new WebRequest();
$calls = ApiMain::$testCalls;
$out = clone $out;
$out->exists = false;
WhalePageDescription::addToOutput( $out );
$out->exists = true;
$out->namespace = NS_SPECIAL;
WhalePageDescription::addToOutput( $out );
if ( ApiMain::$testCalls !== $calls ) {
	throw new RuntimeException( 'Missing and special pages must not query extracts.' );
}
$out->namespace = 0;
$out = clone $out;
$out->article = false;
WhalePageDescription::addToOutput( $out );
if ( ApiMain::$testCalls !== $calls ) {
	throw new RuntimeException( 'Non-article output, including core error pages, must not query article extracts.' );
}
