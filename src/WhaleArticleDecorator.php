<?php

//phpcs:ignore
class WhaleArticleDecorator {
	public const SECTION_COLLAPSE_MARKED = 'marked';
	public const SECTION_COLLAPSE_ALL = 'all';
	public const SECTION_COLLAPSE_OFF = 'off';
	public const FOLDING_MODE_DEFAULT = 'default';
	public const FOLDING_MODE_OPEN = 'open';
	public const FOLDING_MODE_OFF = 'off';
	private const TAG_PREFIX_MARKER = 'whale-kept-mw-prefix-';

	public static function normalizeSectionMode( mixed $sectionMode ): string {
		if ( in_array( $sectionMode, [
			self::SECTION_COLLAPSE_MARKED,
			self::SECTION_COLLAPSE_ALL,
			self::SECTION_COLLAPSE_OFF,
		], true ) ) {
			return $sectionMode;
		}

		return self::SECTION_COLLAPSE_ALL;
	}

	/**
	 * Separate core redirect notices from breadcrumbs and other subtitles.
	 *
	 * @return array{subtitle: string, redirect: string}
	 */
	public static function splitSubtitleHtml( string $html ): array {
		$redirectHtml = '';
		if ( !str_contains( $html, 'mw-redirectedfrom' ) ) {
			return [ 'subtitle' => $html, 'redirect' => '' ];
		}

		$subtitleHtml = self::withHtmlFragment( $html, static function ( DOMDocument $dom, DOMElement $root ) use ( &$redirectHtml ): void {
			$notice = self::firstElementByClass( $root, 'mw-redirectedfrom' );
			while ( $notice !== null ) {
				$noticeHtml = $dom->saveHTML( $notice );
				if ( $noticeHtml === false ) {
					return;
				}
				$redirectHtml .= $noticeHtml;
				$notice->parentNode?->removeChild( $notice );
				$notice = self::firstElementByClass( $root, 'mw-redirectedfrom' );
			}

			$subtitle = $dom->getElementById( 'mw-content-subtitle' );
			if ( $subtitle instanceof DOMElement && trim( $subtitle->textContent ) === '' &&
				$subtitle->getElementsByTagName( '*' )->length === 0
			) {
				$subtitle->parentNode?->removeChild( $subtitle );
			}
		} );

		return $redirectHtml === ''
			? [ 'subtitle' => $html, 'redirect' => '' ]
			: [ 'subtitle' => trim( $subtitleHtml ), 'redirect' => $redirectHtml ];
	}

	/**
	 * Decorate category links generated outside html-body-content.
	 *
	 * @param string $html Category HTML
	 * @param bool $enableBlur Whether to blur #blur categories
	 * @return string
	 */
	public static function decorateCategoryHtml( string $html, bool $enableBlur ): string {
		global $wgWhaleEnableBlurredCategories;

		if (
			!$enableBlur ||
			( $wgWhaleEnableBlurredCategories ?? true ) === false ||
			( strpos( $html, '#blur' ) === false && stripos( $html, '%23blur' ) === false )
		) {
			return $html;
		}

		return self::withHtmlFragment( $html, function ( DOMDocument $dom, DOMElement $root ) {
			$xpath = new DOMXPath( $dom );
			$links = $xpath->query( './/a', $root );
			if ( $links === false ) {
				return;
			}
			foreach ( $links as $link ) {
				if ( !$link instanceof DOMElement ) {
					continue;
				}

				$href = $link->getAttribute( 'href' );
				$text = $link->textContent;
				if (
					stripos( $href, '#blur' ) === false &&
					stripos( $href, '%23blur' ) === false &&
					strpos( $text, '#blur' ) === false
				) {
					continue;
				}

				$link->setAttribute( 'href', preg_replace( '/(?:#blur|%23blur)$/i', '', $href ) ?? $href );
				self::replaceNodeText( $link, str_replace( '#blur', '', $text ) );
				self::addClass( $link, 'whale-category-blur' );
			}
		} );
	}

	public static function convertFoldingSyntax( string $text ): string {
		return WhaleFoldingParser::convert( $text );
	}

	/** Also make older cached folding markup readable in other skins. */
	public static function makeFoldingBlocksReadable( string $html ): string {
		if ( !str_contains( $html, 'whale-folding' ) ) {
			return $html;
		}
		return self::withHtmlFragment( $html, static function ( DOMDocument $dom, DOMElement $root ) {
			$xpath = new DOMXPath( $dom );
			$nodes = $xpath->query( './/*[contains(concat(" ", normalize-space(@class), " "), " whale-folding-body ")]', $root );
			if ( $nodes !== false ) {
				foreach ( $nodes as $node ) {
					if ( $node instanceof DOMElement ) {
						$node->removeAttribute( 'hidden' );
					}
				}
			}
			$toggles = $xpath->query( './/*[contains(concat(" ", normalize-space(@class), " "), " whale-folding-toggle ")]', $root );
			if ( $toggles !== false ) {
				foreach ( $toggles as $toggle ) {
					if ( $toggle instanceof DOMElement ) {
						$toggle->parentNode?->removeChild( $toggle );
					}
				}
			}
		} );
	}

	/**
	 * @param string $html
	 * @param string $sectionMode
	 * @param string $foldingMode
	 * @param bool $headingAnchorsEnabled
	 * @param bool $themeMainPage
	 * @param string $mainPageWelcome
	 * @param array<string,string> $messages Resolved labels for cached output.
	 */
	public static function decorateArticleHtml(
		string $html,
		string $sectionMode,
		string $foldingMode,
		bool $headingAnchorsEnabled = true,
		bool $themeMainPage = false,
		string $mainPageWelcome = '',
		array $messages = []
	): string {
		if ( !self::needsDecoration( $html, $themeMainPage ) ) {
			return $html;
		}

		return self::withHtmlFragment( $html, function ( DOMDocument $dom, DOMElement $root ) use (
			$html,
			$sectionMode,
			$foldingMode,
			$headingAnchorsEnabled,
			$themeMainPage,
			$mainPageWelcome,
			$messages
		) {
			if ( $themeMainPage ) {
				WhaleMainPage::decorate( $root, $mainPageWelcome );
			}
			$headings = self::getDecoratableHeadings( $root );
			foreach ( $headings as $heading ) {
				self::wrapHeadingLabel( $dom, $heading );
			}
			if ( $sectionMode !== self::SECTION_COLLAPSE_OFF ) {
				self::decorateSectionHeadings( $dom, $headings, $sectionMode, $messages );
			}

			self::decorateHeadingNumbers( $dom, $headings );
			if ( $headingAnchorsEnabled ) {
				self::decorateHeadingAnchors( $dom, $headings, $messages );
			}
			if ( str_contains( $html, 'whale-folding' ) ) {
				self::decorateFoldingBlocks( $dom, $root, $foldingMode, $messages );
			}
			if ( stripos( $html, '<table' ) !== false ) {
				self::decorateEmptyTableCells( $root );
			}
		} );
	}

	/** Check before reading labels or accessing the decoration cache. */
	public static function needsDecoration( string $html, bool $themeMainPage ): bool {
		return $html !== '' && ( $themeMainPage ||
			str_contains( $html, 'whale-folding' ) || stripos( $html, '<table' ) !== false ||
			preg_match( '/<h[1-6]\b/i', $html ) === 1 );
	}

	/** Whitespace-only cells are separators, not an extra line of text. */
	private static function decorateEmptyTableCells( DOMElement $root ): void {
		foreach ( [ 'td', 'th' ] as $tag ) {
			foreach ( $root->getElementsByTagName( $tag ) as $cell ) {
				if ( $cell->getElementsByTagName( '*' )->length > 0 ||
					trim( str_replace( "\xc2\xa0", ' ', $cell->textContent ) ) !== ''
				) {
					continue;
				}
				self::addClass( $cell, 'whale-empty-cell' );
			}
		}
	}

	/**
	 * @param DOMDocument $dom
	 * @param DOMElement[] $headings
	 * @param array<string,string> $messages
	 */
	private static function decorateHeadingAnchors( DOMDocument $dom, array $headings, array $messages ): void {
		$copyLabel = null;
		foreach ( $headings as $heading ) {
			$id = $heading->getAttribute( 'id' );
			$label = self::getHeadingLabelNode( $heading );
			if ( $id === '' ) {
				$id = $label->getAttribute( 'id' );
			}

			if ( $id === '' || self::firstElementByClass( $heading, 'whale-heading-anchor' ) ) {
				continue;
			}

			$button = $dom->createElement( 'button', '#' );
			$button->setAttribute( 'type', 'button' );
			$button->setAttribute( 'class', 'whale-heading-anchor' );
			$copyLabel ??= $messages['whale-heading-link-copy'] ?? wfMessage( 'whale-heading-link-copy' )->text();
			$button->setAttribute( 'aria-label', $copyLabel );
			$button->setAttribute( 'title', $copyLabel );
			$button->setAttribute( 'data-heading', self::getHeadingText( $label ) );
			$heading->appendChild( $button );
		}
	}

	/**
	 * @param DOMDocument $dom
	 * @param DOMElement[] $headings
	 */
	private static function decorateHeadingNumbers( DOMDocument $dom, array $headings ): void {
		// Both lists describe the path from the top section to the current one.
		$levels = [];
		$counters = [];

		foreach ( $headings as $heading ) {
			$level = self::getHeadingLevel( $heading ) ?? 2;
			// Leave a section when its parent is not above the new heading.
			while ( count( $levels ) > 1 && $levels[count( $levels ) - 2] >= $level ) {
				array_pop( $levels );
				array_pop( $counters );
			}
			// A deeper heading starts a child list, even when it skips levels.
			if ( $levels === [] || $level > $levels[count( $levels ) - 1] ) {
				$levels[] = $level;
				$counters[] = 0;
			}
			$current = count( $levels ) - 1;
			$levels[$current] = $level;
			$counters[$current]++;
			$number = self::formatHeadingNumber( implode( '.', $counters ) );
			$label = self::getHeadingLabelNode( $heading );

			if ( self::firstElementByClass( $label, 'whale-heading-number' ) ) {
				continue;
			}

			$numberNode = $dom->createElement( 'span', $number . ' ' );
			$numberNode->setAttribute( 'class', 'whale-heading-number' );
			$numberNode->setAttribute( 'aria-hidden', 'true' );
			$label->insertBefore( $numberNode, $label->firstChild );
		}
	}

	private static function formatHeadingNumber( string $number ): string {
		$number = rtrim( trim( $number ), '.' );
		if ( $number === '' ) {
			return '';
		}

		return $number . '.';
	}

	/**
	 * @param DOMDocument $dom
	 * @param DOMElement[] $headings
	 * @param string $sectionMode
	 * @param array<string,string> $messages
	 */
	private static function decorateSectionHeadings(
		DOMDocument $dom,
		array $headings,
		string $sectionMode,
		array $messages
	): void {
		$expandLabel = null;
		$collapseLabel = null;
		$counter = 0;
		foreach ( $headings as $heading ) {
			$level = self::getHeadingLevel( $heading );
			if ( $level === null ) {
				continue;
			}

			$label = self::getHeadingLabelNode( $heading );
			$title = self::getHeadingText( $label );
			$isMarkedCollapsed = preg_match( '/^#\s*(.*?)\s*#$/u', $title ) === 1;
			if ( !$isMarkedCollapsed && $sectionMode !== self::SECTION_COLLAPSE_ALL ) {
				continue;
			}

			if ( $isMarkedCollapsed ) {
				self::removeHeadingMarkers( $label );
			}

			$counter++;
			$bodyId = 'whale-section-body-' . $counter;
			$collapsed = $isMarkedCollapsed;
			$container = self::getHeadingContainer( $heading );
			self::addClass( $heading, 'whale-section-heading' );
			self::addClass( $container, 'whale-section-container' );
			if ( $collapsed ) {
				self::addClass( $heading, 'is-collapsed' );
				self::addClass( $container, 'is-collapsed' );
			}

			$expandLabel ??= $messages['whale-section-expand'] ?? wfMessage( 'whale-section-expand' )->text();
			$collapseLabel ??= $messages['whale-section-collapse'] ?? wfMessage( 'whale-section-collapse' )->text();
			$button = self::createToggleButton(
				$dom,
				'whale-section-toggle',
				$bodyId,
				!$collapsed,
				$expandLabel,
				$collapseLabel
			);
			$label->insertBefore( $button, $label->firstChild );

			self::wrapSectionBody( $dom, $container, $level, $bodyId, $collapsed );
		}
	}

	/**
	 * @param DOMDocument $dom
	 * @param DOMElement $root
	 * @param string $foldingMode
	 * @param array<string,string> $messages
	 */
	private static function decorateFoldingBlocks(
		DOMDocument $dom,
		DOMElement $root,
		string $foldingMode,
		array $messages
	): void {
		$xpath = new DOMXPath( $dom );
		$counter = 0;
		$toggleLabel = null;
		$expandLabel = null;
		$collapseLabel = null;
		$foldingsResult = $xpath->query( './/*[contains(concat(" ", normalize-space(@class), " "), " whale-folding ")]', $root );
		if ( $foldingsResult === false ) {
			return;
		}

		foreach ( $foldingsResult as $folding ) {
			if ( !$folding instanceof DOMElement ) {
				continue;
			}

			$toggle = self::firstOwnedFoldingElement( $folding, 'whale-folding-toggle' );
			$body = self::firstOwnedFoldingElement( $folding, 'whale-folding-body' );
			if ( !$body ) {
				continue;
			}
			if ( !$toggle ) {
				$toggleLabel ??= $messages['whale-folding-toggle-label'] ?? wfMessage( 'whale-folding-toggle-label' )->text();
				$toggle = $dom->createElement( 'button', $toggleLabel );
				$toggle->setAttribute( 'class', 'whale-folding-toggle' );
				$body->parentNode?->insertBefore( $toggle, $body );
			}

			$counter++;
			$bodyId = 'whale-folding-body-' . $counter;
			$body->setAttribute( 'id', $bodyId );

			if ( strtolower( $toggle->tagName ) !== 'button' ) {
				$button = $dom->createElement( 'button' );
				while ( $toggle->firstChild ) {
					$button->appendChild( $toggle->firstChild );
				}
				foreach ( [ 'class', 'aria-expanded' ] as $attribute ) {
					if ( $toggle->hasAttribute( $attribute ) ) {
						$button->setAttribute( $attribute, $toggle->getAttribute( $attribute ) );
					}
				}
				$toggleParent = $toggle->parentNode;
				if ( $toggleParent === null ) {
					continue;
				}
				$toggleParent->replaceChild( $button, $toggle );
				$toggle = $button;
			}

			$toggle->setAttribute( 'type', 'button' );
			$body->parentNode?->insertBefore( $toggle, $body );
			$toggle->setAttribute( 'aria-controls', $bodyId );
			$expandLabel ??= $messages['whale-folding-expand'] ?? wfMessage( 'whale-folding-expand' )->text();
			$collapseLabel ??= $messages['whale-folding-collapse'] ?? wfMessage( 'whale-folding-collapse' )->text();
			$toggle->setAttribute( 'data-expand-label', $expandLabel );
			$toggle->setAttribute( 'data-collapse-label', $collapseLabel );

			if ( $foldingMode === self::FOLDING_MODE_OPEN || $foldingMode === self::FOLDING_MODE_OFF ) {
				self::removeClass( $folding, 'is-collapsed' );
				$body->removeAttribute( 'hidden' );
				$toggle->setAttribute( 'aria-expanded', 'true' );
			} else {
				self::addClass( $folding, 'is-collapsed' );
				$body->setAttribute( 'hidden', '' );
				$toggle->setAttribute( 'aria-expanded', 'false' );
			}

			if ( $foldingMode === self::FOLDING_MODE_OFF ) {
				self::addClass( $folding, 'is-disabled' );
				$toggle->setAttribute( 'disabled', 'disabled' );
			}
		}
	}

	private static function firstOwnedFoldingElement( DOMElement $folding, string $class ): ?DOMElement {
		foreach ( $folding->getElementsByTagName( '*' ) as $node ) {
			if ( !self::hasClass( $node, $class ) ) {
				continue;
			}
			$owner = $node->parentNode;
			while ( $owner instanceof DOMElement && $owner !== $folding && !self::hasClass( $owner, 'whale-folding' ) ) {
				$owner = $owner->parentNode;
			}
			if ( $owner === $folding ) {
				return $node;
			}
		}
		return null;
	}

	private static function wrapSectionBody(
		DOMDocument $dom,
		DOMElement $container,
		int $level,
		string $bodyId,
		bool $collapsed
	): void {
		$parent = $container->parentNode;
		if ( !$parent ) {
			return;
		}

		$body = $dom->createElement( 'div' );
		$body->setAttribute( 'id', $bodyId );
		$body->setAttribute( 'class', 'whale-section-body' );
		if ( $collapsed ) {
			$body->setAttribute( 'hidden', '' );
		}

		$cursor = $container->nextSibling;
		while ( $cursor ) {
			if (
				$cursor instanceof DOMElement &&
				self::isHeadingBoundary( $cursor, $level )
			) {
				break;
			}

			$next = $cursor->nextSibling;
			$body->appendChild( $cursor );
			$cursor = $next;
		}

		$parent->insertBefore( $body, $cursor );
	}

	private static function createToggleButton(
		DOMDocument $dom,
		string $class,
		string $controls,
		bool $expanded,
		string $expandLabel,
		string $collapseLabel
	): DOMElement {
		$button = $dom->createElement( 'button' );
		$button->setAttribute( 'type', 'button' );
		$button->setAttribute( 'class', $class );
		$button->setAttribute( 'aria-controls', $controls );
		$button->setAttribute( 'aria-expanded', $expanded ? 'true' : 'false' );
		$button->setAttribute( 'aria-label', $expanded ? $collapseLabel : $expandLabel );
		$button->setAttribute( 'data-expand-label', $expandLabel );
		$button->setAttribute( 'data-collapse-label', $collapseLabel );

		return $button;
	}

	private static function isNavigationHeading( DOMElement $heading ): bool {
		if ( $heading->getAttribute( 'id' ) === 'mw-toc-heading' ) {
			return true;
		}

		$node = $heading->parentNode;
		while ( $node instanceof DOMElement ) {
			foreach ( [ 'toc', 'navbox', 'metadata', 'mw-editsection', 'whale-home' ] as $class ) {
				if ( self::hasClass( $node, $class ) ) {
					return true;
				}
			}
			$node = $node->parentNode;
		}

		return false;
	}

	/**
	 * @return array<int,DOMElement>
	 */
	private static function getDecoratableHeadings( DOMElement $root ): array {
		$document = $root->ownerDocument;
		if ( !$document instanceof DOMDocument ) {
			return [];
		}

		$xpath = new DOMXPath( $document );
		$headings = [];
		$headingsResult = $xpath->query( './/h1|.//h2|.//h3|.//h4|.//h5|.//h6', $root );
		if ( $headingsResult === false ) {
			return $headings;
		}

		foreach ( $headingsResult as $heading ) {
			if (
				$heading instanceof DOMElement &&
				!self::isNavigationHeading( $heading ) &&
				self::getHeadingLevel( $heading ) !== null
			) {
				$headings[] = $heading;
			}
		}

		return $headings;
	}

	private static function getHeadingLevel( DOMElement $heading ): ?int {
		if ( preg_match( '/^h([1-6])$/i', $heading->tagName, $matches ) ) {
			return (int)$matches[1];
		}

		return null;
	}

	private static function getHeadingContainer( DOMElement $heading ): DOMElement {
		$parent = $heading->parentNode;
		if (
			$parent instanceof DOMElement &&
			self::hasClass( $parent, 'mw-heading' )
		) {
			return $parent;
		}

		return $heading;
	}

	/** Keep Parsoid text and inline links in one wrapping area beside the controls. */
	private static function wrapHeadingLabel( DOMDocument $dom, DOMElement $heading ): void {
		if ( self::getHeadingLabelNode( $heading ) !== $heading ) {
			return;
		}

		$label = $dom->createElement( 'span' );
		$label->setAttribute( 'class', 'mw-headline' );
		$startMarker = null;
		foreach ( iterator_to_array( $heading->childNodes ) as $child ) {
			// DiscussionTools reads the heading ID from the parent of this marker.
			// The ID is on the heading, so the marker must stay directly inside it.
			if ( $child instanceof DOMElement && $child->hasAttribute( 'data-mw-comment-start' ) ) {
				$startMarker = $child;
				continue;
			}
			if ( $child instanceof DOMElement && (
				self::hasClass( $child, 'mw-editsection' ) ||
				self::hasClass( $child, 'whale-section-toggle' ) ||
				self::hasClass( $child, 'whale-heading-anchor' )
			) ) {
				continue;
			}
			$label->appendChild( $child );
		}
		$heading->insertBefore( $label, $startMarker ? $startMarker->nextSibling : $heading->firstChild );
	}

	private static function getHeadingLabelNode( DOMElement $heading ): DOMElement {
		foreach ( $heading->getElementsByTagName( '*' ) as $node ) {
			if ( self::hasClass( $node, 'mw-headline' ) ) {
				return $node;
			}
		}

		return $heading;
	}

	private static function getHeadingText( DOMElement $heading ): string {
		$text = implode( '', array_map( static fn ( DOMText $node ): string => $node->data, self::getHeadingTextNodes( $heading ) ) );
		return trim( preg_replace( '/\s+/', ' ', $text ) ?? $text );
	}

	/** @return DOMText[] Text nodes without edit links or Whale controls. */
	private static function getHeadingTextNodes( DOMElement $heading ): array {
		$nodes = [];
		foreach ( $heading->childNodes as $child ) {
			if ( $child instanceof DOMText ) {
				$nodes[] = $child;
			} elseif ( $child instanceof DOMElement ) {
				foreach ( [ 'whale-heading-anchor', 'whale-heading-number', 'whale-section-toggle', 'mw-editsection' ] as $class ) {
					if ( self::hasClass( $child, $class ) ) {
						continue 2;
					}
				}
				array_push( $nodes, ...self::getHeadingTextNodes( $child ) );
			}
		}
		return $nodes;
	}

	/** Remove only marker text, preserving links, formatting, and Parsoid IDs. */
	private static function removeHeadingMarkers( DOMElement $heading ): void {
		$nodes = self::getHeadingTextNodes( $heading );
		$text = implode( '', array_map( static fn ( DOMText $node ): string => $node->data, $nodes ) );
		preg_match( '/^\s*#\s*/u', $text, $prefix );
		preg_match( '/\s*#\s*$/u', $text, $suffix );
		$start = strlen( $prefix[0] ?? '' );
		$end = strlen( $text ) - strlen( $suffix[0] ?? '' );
		$offset = 0;
		foreach ( $nodes as $node ) {
			$length = strlen( $node->data );
			$from = max( 0, $start - $offset );
			$to = min( $length, $end - $offset );
			$node->data = substr( $node->data, $from, max( 0, $to - $from ) );
			$offset += $length;
		}
	}

	private static function isHeadingBoundary( DOMElement $element, int $currentLevel ): bool {
		$heading = null;
		if ( preg_match( '/^h[1-6]$/i', $element->tagName ) ) {
			$heading = $element;
		} elseif ( self::hasClass( $element, 'mw-heading' ) ) {
			foreach ( $element->childNodes as $child ) {
				if (
					$child instanceof DOMElement &&
					preg_match( '/^h[1-6]$/i', $child->tagName )
				) {
					$heading = $child;
					break;
				}
			}
		}

		if ( !$heading ) {
			return false;
		}

		$level = self::getHeadingLevel( $heading );
		return $level !== null && $level <= $currentLevel;
	}

	private static function firstElementByClass( DOMElement $root, string $class ): ?DOMElement {
		foreach ( $root->getElementsByTagName( '*' ) as $node ) {
			if ( self::hasClass( $node, $class ) ) {
				return $node;
			}
		}

		return null;
	}

	/**
	 * Parse an HTML fragment, let the callback change it, and return the new HTML.
	 *
	 * Extensions such as DiscussionTools leave temporary tags like <mw:dt-...> in
	 * the page and replace them after Whale runs. The PHP HTML parser drops the
	 * "mw:" part, so hide it during parsing and put it back afterwards.
	 */
	private static function withHtmlFragment( string $html, callable $callback ): string {
		if ( $html === '' || !class_exists( DOMDocument::class ) ) {
			return $html;
		}

		$parserHtml = str_replace(
			[ '<mw:', '</mw:' ],
			[ '<' . self::TAG_PREFIX_MARKER, '</' . self::TAG_PREFIX_MARKER ],
			$html
		);
		$dom = new DOMDocument();
		$previous = libxml_use_internal_errors( true );
		$loaded = $dom->loadHTML(
			'<?xml encoding="utf-8" ?><div id="whale-fragment-root">' . $parserHtml . '</div>',
			LIBXML_HTML_NODEFDTD | LIBXML_HTML_NOIMPLIED
		);
		libxml_clear_errors();
		libxml_use_internal_errors( $previous );

		if ( !$loaded ) {
			return $html;
		}

		$root = $dom->getElementById( 'whale-fragment-root' );
		if ( !$root instanceof DOMElement ) {
			return $html;
		}

		$callback( $dom, $root );

		// Serialize the fragment once, then remove its temporary div wrapper.
		$result = $dom->saveHTML( $root );
		if ( $result === false ) {
			return $html;
		}
		$result = str_replace( self::TAG_PREFIX_MARKER, 'mw:', $result );
		$start = strpos( $result, '>' );
		return $start === false ? $html : substr( $result, $start + 1, -strlen( '</div>' ) );
	}

	private static function replaceNodeText( DOMElement $node, string $text ): void {
		while ( $node->firstChild ) {
			$node->removeChild( $node->firstChild );
		}

		$doc = $node->ownerDocument;
		if ( $doc === null ) {
			return;
		}
		$node->appendChild( $doc->createTextNode( $text ) );
	}

	private static function hasClass( DOMElement $element, string $class ): bool {
		$classes = str_replace( [ "\t", "\n", "\r", "\f" ], ' ', $element->getAttribute( 'class' ) );
		return str_contains( ' ' . $classes . ' ', ' ' . $class . ' ' );
	}

	private static function addClass( DOMElement $element, string $class ): void {
		if ( self::hasClass( $element, $class ) ) {
			return;
		}

		$current = trim( $element->getAttribute( 'class' ) );
		$element->setAttribute( 'class', trim( $current . ' ' . $class ) );
	}

	private static function removeClass( DOMElement $element, string $class ): void {
		$classes = preg_split( '/\s+/', trim( $element->getAttribute( 'class' ) ) );
		if ( $classes === false ) {
			return;
		}

		$classes = array_filter( $classes, static function ( string $item ) use ( $class ) {
			return $item !== '' && $item !== $class;
		} );
		$element->setAttribute( 'class', implode( ' ', $classes ) );
	}
}
