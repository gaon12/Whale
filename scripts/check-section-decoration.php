<?php

/**
 * Validate section folding decoration without booting MediaWiki.
 *
 * @license GPL-3.0-or-later
 */

if ( !function_exists( 'wfMessage' ) ) {
	function wfMessage( string $key ): object {
		$GLOBALS['whaleTestMessageCalls'][$key] = ( $GLOBALS['whaleTestMessageCalls'][$key] ?? 0 ) + 1;
		return new class( $key ) {
			public function __construct( private string $key ) {
			}

			public function text(): string {
				$messages = [
					'whale-section-expand' => '문단 펼치기',
					'whale-section-collapse' => '문단 접기',
				];

				return $messages[$this->key] ?? $this->key;
			}
		};
	}
}

require_once __DIR__ . '/../src/WhaleArticleDecorator.php';
require_once __DIR__ . '/../src/WhaleMainPage.php';

$method = new ReflectionMethod( WhaleArticleDecorator::class, 'decorateArticleHtml' );
$method->setAccessible( true );

$html = implode( '', [
	'<div class="toc"><div class="toctitle"><h2 id="mw-toc-heading">Contents</h2></div>',
	'<ul><li><a href="#parent">Parent</a></li></ul></div>',
	'<h2><span class="mw-headline" id="parent"># Parent #</span></h2>',
	'<p>Parent text</p>',
	'<h3><span class="mw-headline" id="child">Child</span></h3>',
	'<p>Child text</p>',
	'<h2><span class="mw-headline" id="empty">Empty</span></h2>',
] );
$output = $method->invoke( null, $html, 'all', 'default' );

$dom = new DOMDocument();
$previous = libxml_use_internal_errors( true );
$loaded = $dom->loadHTML(
	'<?xml encoding="utf-8" ?><div id="root">' . $output . '</div>',
	LIBXML_HTML_NODEFDTD | LIBXML_HTML_NOIMPLIED
);
libxml_clear_errors();
libxml_use_internal_errors( $previous );

if ( !$loaded ) {
	fwrite( STDERR, "Decorated section HTML could not be parsed.\n" );
	exit( 1 );
}

$xpath = new DOMXPath( $dom );

$tocHeading = $dom->getElementById( 'mw-toc-heading' );
if (
	!$tocHeading instanceof DOMElement ||
	strpos( $tocHeading->getAttribute( 'class' ), 'whale-section-heading' ) !== false ||
	$xpath->query( './/button[contains(@class, "whale-section-toggle")]', $tocHeading )->length !== 0
) {
	fwrite( STDERR, "TOC heading should not be decorated as a collapsible section.\n" );
	exit( 1 );
}

$parentHeading = $xpath->query( '//*[@id="parent"]/parent::h2' )->item( 0 );
if ( !$parentHeading instanceof DOMElement ) {
	fwrite( STDERR, "Parent heading was not preserved.\n" );
	exit( 1 );
}

if ( trim( preg_replace(
	'/^\s*\d+(?:\.\d+)*\.?\s*/',
	'',
	$xpath->query( '//*[@id="parent"]' )->item( 0 )?->textContent ?? ''
) ) !== 'Parent' ) {
	fwrite( STDERR, "Marked section title should remove surrounding # markers.\n" );
	exit( 1 );
}

$parentNumber = $xpath->query( '//*[@id="parent"]/*[contains(@class, "whale-heading-number")]' )->item( 0 );
$childNumber = $xpath->query( '//*[@id="child"]/*[contains(@class, "whale-heading-number")]' )->item( 0 );
if (
	!$parentNumber instanceof DOMElement ||
	trim( $parentNumber->textContent ) !== '1.' ||
	!$childNumber instanceof DOMElement ||
	trim( $childNumber->textContent ) !== '1.1.'
) {
	fwrite( STDERR, "Section numbers should be rendered server-side.\n" );
	exit( 1 );
}

$parentAnchor = $xpath->query( './/button[contains(@class, "whale-heading-anchor")]', $parentHeading )->item( 0 );
if (
	!$parentAnchor instanceof DOMElement ||
	$parentAnchor->getAttribute( 'type' ) !== 'button' ||
	$parentAnchor->getAttribute( 'aria-label' ) === ''
) {
	fwrite( STDERR, "Heading copy anchors should be rendered server-side.\n" );
	exit( 1 );
}

$parentToggle = $xpath->query( './/button[contains(@class, "whale-section-toggle")]', $parentHeading )->item( 0 );
if ( !$parentToggle instanceof DOMElement ) {
	fwrite( STDERR, "Parent section toggle was not added.\n" );
	exit( 1 );
}

$parentBodyId = $parentToggle->getAttribute( 'aria-controls' );
$parentBody = $dom->getElementById( $parentBodyId );
if (
	!$parentBody instanceof DOMElement ||
	!$parentBody->hasAttribute( 'hidden' ) ||
	strpos( $parentBody->textContent, 'Child text' ) === false
) {
	fwrite( STDERR, "Collapsed parent body should exist, be hidden, and contain child sections.\n" );
	exit( 1 );
}

$emptyHeading = $xpath->query( '//*[@id="empty"]/parent::h2' )->item( 0 );
if ( !$emptyHeading instanceof DOMElement ) {
	fwrite( STDERR, "Empty heading was not preserved.\n" );
	exit( 1 );
}

$emptyToggle = $xpath->query( './/button[contains(@class, "whale-section-toggle")]', $emptyHeading )->item( 0 );
if ( !$emptyToggle instanceof DOMElement ) {
	fwrite( STDERR, "Empty section toggle was not added.\n" );
	exit( 1 );
}

$emptyBody = $dom->getElementById( $emptyToggle->getAttribute( 'aria-controls' ) );
if ( !$emptyBody instanceof DOMElement ) {
	fwrite( STDERR, "Every section toggle should control an existing section body.\n" );
	exit( 1 );
}

$markedOutput = $method->invoke( null, $html, 'marked', 'default' );
if (
	substr_count( $markedOutput, 'whale-section-toggle' ) !== 1 ||
	strpos( $markedOutput, 'id="child"' ) === false
) {
	fwrite( STDERR, "Marked mode should only decorate headings wrapped in # markers.\n" );
	exit( 1 );
}

$offOutput = $method->invoke( null, $html, 'off', 'default' );
if ( strpos( $offOutput, 'whale-section-toggle' ) !== false ) {
	fwrite( STDERR, "Off mode should not decorate section headings.\n" );
	exit( 1 );
}

$normalizeMethod = new ReflectionMethod( WhaleArticleDecorator::class, 'normalizeSectionMode' );
$normalizeMethod->setAccessible( true );
if ( $normalizeMethod->invoke( null, 'broken' ) !== 'all' ) {
	fwrite( STDERR, "Invalid section mode should fall back to all sections.\n" );
	exit( 1 );
}

$panels = '<div style="background: #abcdef;">Arbitrary authored panel</div>';
$themed = WhaleArticleDecorator::decorateArticleHtml( $panels, 'off', 'default', false, true );
if ( str_contains( $themed, 'whale-home' ) || !str_contains( $themed, '#abcdef' ) ) {
	throw new RuntimeException( 'Unrecognized main-page layouts must retain their authored presentation.' );
}

foreach ( [ 'legacy', 'parsoid' ] as $parser ) {
	$source = file_get_contents( __DIR__ . "/../tests/fixtures/headings-$parser.html" );
	$GLOBALS['whaleTestMessageCalls'] = [];
	$result = WhaleArticleDecorator::decorateArticleHtml( $source, 'all', 'default' );
	foreach ( [ 'whale-section-expand', 'whale-section-collapse', 'whale-heading-link-copy' ] as $key ) {
		if ( ( $GLOBALS['whaleTestMessageCalls'][$key] ?? 0 ) !== 1 ) {
			throw new RuntimeException( "Each $parser decoration must resolve $key only once." );
		}
	}
	$dom = new DOMDocument();
	$previous = libxml_use_internal_errors( true );
	$dom->loadHTML( '<?xml encoding="utf-8" ?>' . $result );
	libxml_clear_errors();
	libxml_use_internal_errors( $previous );
	$xpath = new DOMXPath( $dom );
	$parentAnchor = $xpath->query( '//button[@data-heading="Parent"]' );
	if ( $parentAnchor->length !== 1 ||
		$xpath->query( '//button[@data-heading="Child title"]' )->length !== 1 ||
		$xpath->query( '//*[@id="parent"]//a/b[text()="Parent"]' )->length !== 1 ||
		$xpath->query( '//*[contains(@class,"mw-editsection")]/a' )->length < 1 ||
		$xpath->query( '//span[@class="whale-heading-number" and text()="1.1. "]' )->length !== 1
	) {
		throw new RuntimeException( "The $parser output must preserve heading markup, edit links, clean labels, and numbering." );
	}
	$toggles = $xpath->query( '//button[@class="whale-section-toggle"]' );
	foreach ( $toggles as $toggle ) {
		if ( $xpath->query( 'preceding-sibling::*[1][@class="whale-heading-number"]', $toggle )->length !== 1 ||
			$xpath->query( 'following-sibling::node()[normalize-space(.) != ""]', $toggle )->length === 0
		) {
			throw new RuntimeException( "The $parser heading must keep the number, collapse button, and title in that order." );
		}
	}
	$body = $dom->getElementById( 'whale-section-body-1' );
	if ( !$body->hasAttribute( 'hidden' ) ||
		!str_contains( $body->textContent, 'Child text' ) || str_contains( $body->textContent, 'Next text' )
	) {
		throw new RuntimeException( "The $parser parent body must contain only its own section and child sections." );
	}
	if ( $parser === 'parsoid' && (
		$dom->getElementById( 'Parent_fallback' )?->getAttribute( 'typeof' ) !== 'mw:FallbackId' ||
		$xpath->query( '//section[@data-mw-section-id]' )->length !== 4 ||
		$xpath->query( '//*[@typeof="mw:Transclusion" and @data-mw]' )->length !== 1
	) ) {
		throw new RuntimeException( 'Parsoid section IDs, fallback IDs, and template metadata must survive decoration.' );
	}
}

// A no-op must keep source bytes, including entity spelling and quote style.
$plain = "<!-- lead --><p title='quote'>&#x41; &amp; 한글</p>tail";
if ( WhaleArticleDecorator::decorateArticleHtml( $plain, 'all', 'default' ) !== $plain ) {
	throw new RuntimeException( 'Plain articles must skip DOM parsing even with section folding enabled.' );
}
$classes = new ReflectionMethod( WhaleArticleDecorator::class, 'hasClass' );
$element = ( new DOMDocument() )->createElement( 'div' );
$element->setAttribute( 'class', "prefix\ttarget\nother\rfinal\fend" );
if ( !$classes->invoke( null, $element, 'target' ) || !$classes->invoke( null, $element, 'end' ) ||
	$classes->invoke( null, $element, 'tar' )
) {
	throw new RuntimeException( 'Class checks must support HTML whitespace and match complete tokens.' );
}

// Skipped levels must count like MediaWiki's own table of contents.
foreach ( [
	'2,4,4' => '1.|1.1.|1.2.',
	'2,4,4,3' => '1.|1.1.|1.2.|1.3.',
	'2,5,6,3,2' => '1.|1.1.|1.1.1.|1.2.|2.',
	'3,2,3' => '1.|2.|2.1.',
] as $levels => $expected ) {
	$html = '';
	foreach ( explode( ',', $levels ) as $index => $level ) {
		$html .= "<h$level id=\"skipped-$index\">Title</h$level>";
	}
	$output = WhaleArticleDecorator::decorateArticleHtml( $html, 'off', 'default', false );
	preg_match_all( '/class="whale-heading-number"[^>]*>([^<]*) </', $output, $matches );
	if ( implode( '|', $matches[1] ) !== $expected ) {
		fwrite( STDERR, "Wrong numbers for heading levels $levels: " . implode( '|', $matches[1] ) . "\n" );
		exit( 1 );
	}
}

// DiscussionTools replaces these temporary tags after Whale decorates the page.
$placeholders = '<mw:dt-replybuttonscontent></mw:dt-replybuttonscontent>' .
	'<mw:dt-ellipsisbutton data=\'{"id":"c-답글"}\'></mw:dt-ellipsisbutton>';
$output = WhaleArticleDecorator::decorateArticleHtml(
	'<h2 id="topic">Topic</h2><p>Comment ' . $placeholders . '</p>',
	'all',
	'default',
	false
);
if ( !str_contains( $output, $placeholders ) || !str_contains( $output, 'whale-section-toggle' ) ||
	str_contains( $output, 'whale-kept-mw-prefix' )
) {
	fwrite( STDERR, "Section decoration must keep temporary extension tags unchanged.\n" );
	exit( 1 );
}

// DiscussionTools finds the topic ID through the parent of the start marker.
$startMarker = '<span data-mw-comment-start="" id="h-topic"></span>';
$output = WhaleArticleDecorator::decorateArticleHtml(
	'<div class="mw-heading mw-heading2"><h2 id="topic">' . $startMarker .
		'Topic<span data-mw-comment-end="h-topic"></span></h2></div><p>Comment</p>',
	'all',
	'default',
	true
);
if ( !preg_match( '~<h2 id="topic"[^>]*>' . preg_quote( $startMarker, '~' ) . '<span class="mw-headline">~', $output ) ) {
	fwrite( STDERR, "The topic start marker must stay directly inside its heading, before the label.\n" );
	exit( 1 );
}
