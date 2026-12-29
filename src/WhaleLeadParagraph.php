<?php

/** Find the first prose paragraph in rendered article HTML. */
class WhaleLeadParagraph {
	private const MIN_LENGTH = 20;
	private const SKIPPED_TAGS = [ 'style', 'script', 'del', 's', 'math' ];
	private const SKIPPED_CLASSES = [ 'reference', 'mw-ref', 'mw-editsection', 'error', 'noexcerpt' ];

	public static function find( string $html ): ?string {
		if ( !str_contains( $html, '<p' ) || !class_exists( DOMDocument::class ) ) {
			return null;
		}
		$dom = new DOMDocument();
		$previous = libxml_use_internal_errors( true );
		try {
			$loaded = $dom->loadHTML( '<?xml encoding="UTF-8"><div>' . $html . '</div>', LIBXML_NONET );
		} finally {
			libxml_clear_errors();
			libxml_use_internal_errors( $previous );
		}
		if ( !$loaded ) {
			return null;
		}
		foreach ( $dom->getElementsByTagName( 'p' ) as $paragraph ) {
			// Parsoid marks every top-level node produced by a template with "about".
			if ( $paragraph->hasAttribute( 'about' ) || !self::isArticleBlock( $paragraph->parentNode ) ) {
				continue;
			}
			$text = trim( preg_replace( '/[\s\p{Z}]+/u', ' ', self::readText( $paragraph ) ) ?? '' );
			// Raw TeX is not a useful summary.
			if ( mb_strlen( $text, 'UTF-8' ) >= self::MIN_LENGTH && !str_contains( $text, '\\displaystyle' ) ) {
				return $text;
			}
		}
		return null;
	}

	/** Paragraphs in tables, quotes, and navigation boxes have a different parent. */
	private static function isArticleBlock( ?DOMNode $node ): bool {
		if ( !$node instanceof DOMElement || $node->hasAttribute( 'about' ) ) {
			return false;
		}
		// Whale wraps section content before the skin starts to build the page head.
		if ( self::hasClass( $node, [ 'whale-section-body' ] ) ) {
			return self::isArticleBlock( $node->parentNode );
		}
		return ( $node->tagName === 'section' && $node->hasAttribute( 'data-mw-section-id' ) ) ||
			self::hasClass( $node, [ 'mw-parser-output' ] );
	}

	private static function readText( DOMNode $node ): string {
		$text = '';
		foreach ( $node->childNodes as $child ) {
			if ( $child instanceof DOMText ) {
				$text .= $child->data;
			} elseif ( $child instanceof DOMElement && !self::isSkipped( $child ) ) {
				$text .= $child->tagName === 'br' ? ' ' : self::readText( $child );
			}
		}
		return $text;
	}

	private static function isSkipped( DOMElement $element ): bool {
		if ( in_array( $element->tagName, self::SKIPPED_TAGS, true ) ||
			self::hasClass( $element, self::SKIPPED_CLASSES )
		) {
			return true;
		}
		// A missing template is rendered as a red link to the template page.
		return $element->tagName === 'a' && self::hasClass( $element, [ 'new' ] ) &&
			str_contains( $element->getAttribute( 'typeof' ), 'mw:Transclusion' );
	}

	/**
	 * @param DOMElement $element
	 * @param list<string> $names
	 */
	private static function hasClass( DOMElement $element, array $names ): bool {
		$classes = preg_split( '/\s+/', $element->getAttribute( 'class' ) );
		return $classes !== false && array_intersect( $names, $classes ) !== [];
	}
}
