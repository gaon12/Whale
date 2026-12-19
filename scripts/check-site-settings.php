<?php

/** Check automatic TextExtracts setup after extension defaults have merged. */
require_once __DIR__ . '/../tests/phpstan/mediawiki-stubs.php';
require_once __DIR__ . '/../src/WhaleCompatibility.php';
require_once __DIR__ . '/../src/WhalePageDescription.php';

use MediaWiki\Registration\ExtensionRegistry;

$wgExtensionFunctions = [];
$manifest = json_decode( file_get_contents( __DIR__ . '/../skin.json' ), true, 512, JSON_THROW_ON_ERROR );
$wgWhaleConfigureTextExtracts = $manifest['config']['WhaleConfigureTextExtracts'];
if ( $wgWhaleConfigureTextExtracts !== true ||
	$manifest['config']['WhaleEnableCanonicalLink'] !== true ||
	$manifest['config']['WhaleUseWebFonts'] !== false ||
	$manifest['config']['WhaleLiveRecentFixedHeight'] !== true
) {
	throw new RuntimeException( 'Skin defaults must enable the improvements without another settings include.' );
}
$defaults = [ 'table', 'div', 'figure', 'script', 'style', 'sup.reference', '.noexcerpt', '.toc' ];
$wgExtractsRemoveClasses = array_merge( $defaults, [ '.site-custom', '.toc' ] );
WhaleCompatibility::onRegistration();
if ( count( $wgExtensionFunctions ) !== 1 ) {
	throw new RuntimeException( 'Loading the skin must register its own startup callback.' );
}
$configure = $wgExtensionFunctions[0];
$configure();
if ( $wgExtractsRemoveClasses !== array_merge( $defaults, [ '.site-custom', '.toc' ] ) ) {
	throw new RuntimeException( 'Do not configure an extension that is not loaded.' );
}
ExtensionRegistry::$testExtensions['TextExtracts'] = true;
$wgWhaleConfigureTextExtracts = false;
$configure();
if ( !in_array( 'div', $wgExtractsRemoveClasses, true ) ) {
	throw new RuntimeException( 'Preserve extension settings when automatic setup is disabled.' );
}
$wgWhaleConfigureTextExtracts = true;
$configure();
if ( in_array( 'div', $wgExtractsRemoveClasses, true ) ||
	!in_array( '.site-custom', $wgExtractsRemoveClasses, true ) ||
	array_diff( array_diff( $defaults, [ 'div' ] ), $wgExtractsRemoveClasses ) !== [] ||
	array_diff( [ '.toc', '.mw-editsection', '.infobox', '.navbox', '.metadata', '.reflist' ], $wgExtractsRemoveClasses ) !== [] ||
	count( $wgExtractsRemoveClasses ) !== count( array_unique( $wgExtractsRemoveClasses ) )
) {
	throw new RuntimeException( 'Remove only the broad div rule and retain default and custom exclusions.' );
}
$once = $wgExtractsRemoveClasses;
$configure();
if ( $once !== $wgExtractsRemoveClasses ) {
	throw new RuntimeException( 'Automatic setup must be idempotent.' );
}

// Existing installations may still include this path during a rolling update.
$wgCanonicalServer = 'https://unrelated.example';
$wgWhaleNavBarLogoImage = '/site-logo.svg';
$wgShowExceptionDetails = true;
$beforeInclude = [ $wgCanonicalServer, $wgWhaleNavBarLogoImage, $wgShowExceptionDetails,
	$wgExtractsRemoveClasses, $wgExtensionFunctions ];
require __DIR__ . '/../docs/examples/gaonwiki-performance.php';
if ( $beforeInclude !== [ $wgCanonicalServer, $wgWhaleNavBarLogoImage, $wgShowExceptionDetails,
	$wgExtractsRemoveClasses, $wgExtensionFunctions ]
) {
	throw new RuntimeException( 'The deprecated include must not change site settings or add callbacks.' );
}
