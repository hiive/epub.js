/**
 * Decides which fixed pages are shown next to each other.
 *
 * A fixed ("pre-paginated") page is a section that is one page of a given size.
 * What the book declares about a page is in the properties of its section.
 */

const LAYOUT = "rendition:layout-";
const SIDES = ["left", "right", "center"];

/**
 * @param {Section} section
 * @param {boolean} fixedBook whether pages are fixed unless they say otherwise
 * @returns {boolean}
 */
export function isFixed(section, fixedBook) {
	const properties = section.properties || [];
	if (properties.includes(LAYOUT + "pre-paginated")) return true;
	if (properties.includes(LAYOUT + "reflowable")) return false;
	return !!fixedBook;
}

function declaredSide(section) {
	const properties = section.properties || [];
	if (properties.includes("rendition:spread-none")) return "center";
	return SIDES.find((side) =>
		properties.includes("page-spread-" + side) || properties.includes("rendition:page-spread-" + side));
}

/**
 * Place of a fixed page in a spread. A page that doesn't declare one is
 * opposite the page before it, and the first page of a book stands alone.
 * @param {Section} section
 * @param {boolean} rtl whether the book is read from right to left
 * @param {boolean} fixedBook
 * @returns {string} left, right or center
 */
export function sideOf(section, rtl, fixedBook) {
	const [first, second] = rtl ? ["right", "left"] : ["left", "right"];
	let turns = 0;
	for (let current = section; ; turns++) {
		let side = declaredSide(current);
		if (!side) {
			const previous = current.prev();
			if (previous && isFixed(previous, fixedBook)) {
				current = previous;
				continue;
			}
			side = previous ? first : second;
		}
		if (turns === 0) return side;
		// The page after a centred one starts a new spread
		const secondComesNext = side === first;
		return secondComesNext === (turns % 2 === 1) ? second : first;
	}
}

/**
 * The pages that are on screen together with a fixed page, in reading order.
 * @param {Section} section
 * @param {boolean} rtl
 * @param {boolean} fixedBook
 * @returns {Array<{section: Section, side: string}>} one or two pages
 */
export function spreadOf(section, rtl, fixedBook) {
	const first = rtl ? "right" : "left";
	const page = (of) => of && isFixed(of, fixedBook) && { section: of, side: sideOf(of, rtl, fixedBook) };
	const own = page(section);
	if (own.side === "center") return [own];
	const other = page(own.side === first ? section.next() : section.prev());
	if (!other || other.side === "center" || other.side === own.side) return [own];
	return own.side === first ? [own, other] : [other, own];
}
