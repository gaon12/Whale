<?php

/** Check automatic TextExtracts setup after extension defaults have merged. */
require_once __DIR__ . '/../tests/phpstan/mediawiki-stubs.php';
require_once __DIR__ . '/../WhaleCompatibility.php';
require_once __DIR__ . '/../WhalePageDescription.php';

use MediaWiki\Registration\ExtensionRegistry;

$wgExtensionFunctions = [];
$wgWhaleConfigureTextExtracts = true;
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
