<?php

/** Validate the legacy footer boundary independently of core internals. */
require_once __DIR__ . '/../src/WhaleCompatibility.php';
$manifest = json_decode( file_get_contents( __DIR__ . '/../skin.json' ), true, 512, JSON_THROW_ON_ERROR );
$menus = $manifest['ValidSkinNames']['whale']['args'][0]['menus'] ?? [];
foreach ( [ 'associated-pages', 'views', 'actions', 'variants', 'user-page',
	'user-interface-preferences', 'notifications', 'user-menu' ] as $menu
) {
	if ( !in_array( $menu, $menus, true ) ) {
		throw new RuntimeException( "The skin must request the $menu menu explicitly." );
	}
}
if ( in_array( 'personal', $menus, true ) ) {
	throw new RuntimeException( 'The skin must not request the deprecated personal menu.' );
}
$footer = WhaleCompatibility::normalizeLegacyFooter( [
	'info' => [ 'lastmod' => 'Revision time', 'copyright' => '<a>License</a>', 'empty' => null ],
	'places' => [ 'about' => '<a>About</a>', 'invalid' => [], 0 => 'Unnamed' ],
	'invalid' => false,
] );
if ( $footer !== [
	'data-info' => [ 'array-items' => [
		[ 'name' => 'lastmod', 'html' => 'Revision time' ],
		[ 'name' => 'copyright', 'html' => '<a>License</a>' ],
	] ],
	'data-places' => [ 'array-items' => [ [ 'name' => 'about', 'html' => '<a>About</a>' ] ] ],
] ) {
	throw new RuntimeException( 'Legacy footer conversion must preserve named HTML while excluding absent or malformed links.' );
}
