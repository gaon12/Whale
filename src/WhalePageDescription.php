<?php

use MediaWiki\Api\ApiMain;
use MediaWiki\Context\DerivativeContext;
use MediaWiki\Logger\LoggerFactory;
use MediaWiki\Output\OutputPage;
use MediaWiki\Registration\ExtensionRegistry;
use MediaWiki\Request\DerivativeRequest;

/** Describe a page with its first prose paragraph or its TextExtracts lead. */
class WhalePageDescription {
	private const MAX_LENGTH = 120;
	/** Do not end at a sentence that leaves a very short summary. */
	private const MIN_SENTENCE_LENGTH = 50;
	/** @var WeakMap<OutputPage, true>|null */
	private static ?WeakMap $attempts = null;

	public static function configureTextExtracts(): void {
		global $wgExtractsRemoveClasses, $wgWhaleConfigureTextExtracts;
		if ( $wgWhaleConfigureTextExtracts === false ||
			!ExtensionRegistry::getInstance()->isLoaded( 'TextExtracts' )
		) {
			return;
		}
		// Parsoid wraps lead content in div elements. Exclude specific UI instead.
		$selectors = is_array( $wgExtractsRemoveClasses )
			? array_filter( $wgExtractsRemoveClasses, 'is_string' ) : [];
		$wgExtractsRemoveClasses = array_values( array_unique( array_merge(
			array_diff( $selectors, [ 'div' ] ),
			[ '.toc', '.mw-editsection', '.infobox', '.navbox', '.metadata', '.reflist' ]
		) ) );
	}

	public static function addToOutput( OutputPage $out ): void {
		$registry = ExtensionRegistry::getInstance();
		// Either extension owns its description. Do not emit a second one.
		if ( class_exists( 'ArticleMetaDescription' ) || class_exists( 'Description2' ) ) {
			return;
		}
		foreach ( [ 'ArticleMetaDescription', 'Description2', 'WikiSEO' ] as $extension ) {
			if ( $registry->isLoaded( $extension ) ) {
				return;
			}
		}
		foreach ( $out->getMetaTags() as [ $name ] ) {
			if ( strcasecmp( $name, 'description' ) === 0 ) {
				return;
			}
		}
		$title = $out->getTitle();
		$request = $out->getRequest();
		// TextExtracts returns the current page, not an old revision or preview.
		if ( !WhaleHooks::isArticleView( $title, $request ) || !$title?->exists() ||
			$request->getCheck( 'oldid' ) || !$out->isArticle()
		) {
			return;
		}
		// Empty results and failures must not trigger another query for the same output.
		$attempts = self::$attempts ??= new WeakMap();
		if ( isset( $attempts[$out] ) ) {
			return;
		}
		$attempts[$out] = true;

		// The lead extract is empty before a first heading and can start with a navigation box.
		$paragraph = WhaleLeadParagraph::find( $out->mBodytext );
		if ( $paragraph !== null ) {
			self::addDescription( $out, $paragraph );
			return;
		}
		if ( !$registry->isLoaded( 'TextExtracts' ) ) {
			return;
		}

		try {
			$context = new DerivativeContext( $out->getContext() );
			// WebRequest normalizes values before casting. Use URL-style strings.
			$context->setRequest( new DerivativeRequest( $request, [
				'action' => 'query',
				'prop' => 'extracts',
				'titles' => $title->getPrefixedText(),
				'exintro' => '1',
				'explaintext' => '1',
				'exchars' => (string)self::MAX_LENGTH,
				'exsectionformat' => 'plain',
			] ) );
			// Use the extension's query and cache without an HTTP request.
			$api = new ApiMain( $context );
			$api->execute();
			$pages = $api->getResult()->getResultData( [ 'query', 'pages' ] );
		} catch ( Throwable $error ) {
			// Metadata is optional. A dependency error must not break the page.
			LoggerFactory::getInstance( 'Whale' )->warning(
				'Could not generate the page description.', [ 'exception' => $error ]
			);
			return;
		}
		if ( !is_array( $pages ) ) {
			return;
		}
		foreach ( $pages as $page ) {
			if ( !is_array( $page ) || isset( $page['missing'] ) || isset( $page['invalid'] ) ) {
				continue;
			}
			$extract = $page['extract'] ?? null;
			// Internal API results may wrap text in the XML content field.
			if ( is_array( $extract ) ) {
				$extract = $extract['*'] ?? null;
			}
			if ( !is_string( $extract ) ) {
				continue;
			}
			self::addDescription( $out, $extract );
			return;
		}
	}

	private static function addDescription( OutputPage $out, string $source ): void {
		$text = trim( preg_replace( '/[\s\p{Z}]+/u', ' ', $source ) ?? '' );
		$description = self::shorten( $text );
		if ( $description !== '' ) {
			$out->addMeta( 'description', $description );
		}
	}

	/** End at a sentence when possible, then at a word, and only then inside a word. */
	private static function shorten( string $text ): string {
		if ( mb_strlen( $text, 'UTF-8' ) <= self::MAX_LENGTH ) {
			return $text;
		}
		$head = mb_substr( $text, 0, self::MAX_LENGTH, 'UTF-8' );
		$next = mb_substr( $text, self::MAX_LENGTH, 1, 'UTF-8' );
		if ( preg_match( '/^.*[.!?。！？](?=\s)/us', $head . $next, $match ) &&
			mb_strlen( $match[0], 'UTF-8' ) >= self::MIN_SENTENCE_LENGTH
		) {
			return $match[0];
		}
		// Leave one character for the ellipsis.
		$head = mb_substr( $text, 0, self::MAX_LENGTH - 1, 'UTF-8' );
		$space = mb_strrpos( $head, ' ', 0, 'UTF-8' );
		if ( $space !== false && $space >= self::MIN_SENTENCE_LENGTH ) {
			$head = mb_substr( $head, 0, $space, 'UTF-8' );
		}
		return rtrim( $head, ' ,;:' ) . '…';
	}
}
