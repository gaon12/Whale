<?php

/**
 * Validate the simplified Whale-Navbar parser without booting MediaWiki.
 *
 * @license GPL-3.0-or-later
 */

require_once __DIR__ . '/../tests/phpstan/mediawiki-stubs.php';

class TestNavbarMessage extends Message {
	private string $key;

	public function __construct( string $key ) {
		$this->key = $key;
	}

	public function text(): string {
		return $this->key;
	}

	public function isDisabled(): bool {
		return true;
	}
}

if ( !class_exists( 'SkinWhale' ) ) {
	class SkinWhale extends Skin {
		public function msg( string $key, mixed ...$params ): Message {
			return new TestNavbarMessage( $key );
		}
	}
}

require_once __DIR__ . '/../src/WhaleRenderer.php';
require_once __DIR__ . '/../src/WhaleNavbarParser.php';

$wgArticlePath = '/wiki/$1';

class TestNavbarRenderer extends WhaleRenderer {
	/**
	 * @return array<int,array<string,mixed>>
	 */
	public function parseForTest( string $text ): array {
		return ( new WhaleNavbarParser( new SkinWhale() ) )->parse( $text );
	}
}

$renderer = new TestNavbarRenderer( new SkinWhale() );
$simple = $renderer->parseForTest( <<<NAV
- text: Help
  link: Help:Contents
  icon: book
  title: Help pages
  class: primary pinned
  children:
    - Beginner -> Help:Beginner
      icon: link
      children:
        - text: Syntax
          link: Help:Syntax
NAV );

if ( count( $simple ) !== 1 ) {
	fwrite( STDERR, "Simple navbar should produce one top-level item.\n" );
	exit( 1 );
}

if (
	$simple[0]['text'] !== 'Help' ||
	$simple[0]['href'] !== '/wiki/Help:Contents' ||
	$simple[0]['icon'] !== 'book' ||
	$simple[0]['classes'] !== [ 'primary', 'pinned' ]
) {
	fwrite( STDERR, "Simple navbar top-level fields were not parsed correctly.\n" );
	exit( 1 );
}

if (
	$simple[0]['children'][0]['text'] !== 'Beginner' ||
	$simple[0]['children'][0]['href'] !== '/wiki/Help:Beginner' ||
	$simple[0]['children'][0]['children'][0]['href'] !== '/wiki/Help:Syntax'
) {
	fwrite( STDERR, "Simple navbar nested items were not parsed correctly.\n" );
	exit( 1 );
}

$siblings = $renderer->parseForTest( <<<NAV
    - Orphan -> Orphan
- First -> First
    - Child -> Child
      icon: book
        - Grandchild -> Grandchild
          title: Nested page
    - Sibling -> Sibling
      title: Another child
- Second -> Second
        - Skipped level -> Skipped
    - New child -> New
NAV );

if (
	count( $siblings ) !== 2 ||
	count( $siblings[0]['children'] ) !== 2 ||
	$siblings[0]['children'][0]['icon'] !== 'book' ||
	$siblings[0]['children'][0]['children'][0]['title'] !== 'Nested page' ||
	$siblings[0]['children'][1]['title'] !== 'Another child' ||
	$siblings[0]['children'][1]['children'] !== [] ||
	count( $siblings[1]['children'] ) !== 1 ||
	$siblings[1]['children'][0]['text'] !== 'New child'
) {
	fwrite( STDERR, "Navbar fields and children must stay with their own parent.\n" );
	exit( 1 );
}

$external = $renderer->parseForTest( <<<NAV
- text: External
  link: https://example.org/path
- text: Protocol relative
  link: //example.org/path
- text: Spaced URL
  link: https://example.org/has space
- text: Script URL
  link: javascript:alert(1)
NAV );

if (
	$external[0]['href'] !== 'https://example.org/path' ||
	$external[1]['href'] !== '//example.org/path'
) {
	fwrite( STDERR, "Safe external navbar URLs should be preserved.\n" );
	exit( 1 );
}

if (
	$external[2]['href'] !== '/wiki/https://example.org/has_space' ||
	$external[3]['href'] !== '/wiki/javascript:alert%281%29'
) {
	fwrite( STDERR, "Unsafe navbar URLs should fall back to local page links.\n" );
	exit( 1 );
}

$pageLinks = $renderer->parseForTest( <<<NAV
- Main page -> Main Page
- Subpage -> Help:First steps/Editing
- Section -> Help:Contents#Getting started
- Same page -> #Getting started
- Korean -> 도움말:문법
- Plus sign -> C++
NAV );
if ( array_column( $pageLinks, 'href' ) !== [
	'/wiki/Main_Page',
	'/wiki/Help:First_steps/Editing',
	'/wiki/Help:Contents#Getting_started',
	'#Getting_started',
	'/wiki/' . rawurlencode( '도움말' ) . ':' . rawurlencode( '문법' ),
	'/wiki/C%2B%2B',
] ) {
	fwrite( STDERR, "Navbar page links must support spaces, subpages, and sections.\n" );
	exit( 1 );
}
