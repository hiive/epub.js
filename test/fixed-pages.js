import assert from "assert";
import ePub from "../src/epub";
import { sideOf, spreadOf } from "../src/managers/helpers/spread";

const FIXED = "rendition:layout-pre-paginated";
const TEXT = "rendition:layout-reflowable";

function spine(...properties) {
	const sections = properties.map((list, index) => ({
		index,
		properties: list,
		prev: () => sections[index - 1],
		next: () => sections[index + 1]
	}));
	return sections;
}

describe("Spreads of fixed pages", function() {
	const sides = (sections, rtl) => sections.map((section) => sideOf(section, rtl, true));
	const spreads = (sections, rtl) =>
		sections.map((section) => spreadOf(section, rtl, true).map((page) => page.section.index));

	it("alternate after the cover", function() {
		assert.deepEqual(sides(spine([], [], [], []), false), ["right", "left", "right", "left"]);
		assert.deepEqual(sides(spine([], [], [], []), true), ["left", "right", "left", "right"]);
	});

	it("follow the sides that the book declares", function() {
		const sections = spine(["page-spread-left"], [], ["rendition:page-spread-center"], [], ["page-spread-right"], []);
		assert.deepEqual(sides(sections, false), ["left", "right", "center", "left", "right", "left"]);
	});

	it("start again after a chapter of text", function() {
		assert.deepEqual(sides(spine([TEXT], [], []), false).slice(1), ["left", "right"]);
	});

	it("show two pages that belong together, from either of them", function() {
		assert.deepEqual(spreads(spine([], [], [], []), false), [[0], [1, 2], [1, 2], [3]]);
		assert.deepEqual(spreads(spine([], [], [], []), true), [[0], [1, 2], [1, 2], [3]]);
	});

	it("leave a page alone if its neighbour doesn't fit", function() {
		assert.deepEqual(spreads(spine(["page-spread-left"], ["page-spread-left"]), false), [[0], [1]]);
		const mixed = spine(["page-spread-left"], [TEXT], ["page-spread-right"]);
		assert.deepEqual(spreadOf(mixed[0], false, true).length, 1);
		assert.deepEqual(spreadOf(mixed[2], false, true).length, 1);
	});
});

describe("Fixed pages", function() {
	this.timeout(20000);

	let element, book, rendition;

	beforeEach(function() {
		element = document.createElement("div");
		element.style.cssText = "width: 1000px; height: 500px";
		document.body.appendChild(element);
		book = ePub("/fixtures/alice/OPS/package.opf");
	});

	afterEach(function() {
		book.destroy();
		element.remove();
	});

	/** Page turns skip the first sections of the sample book. */
	const START = 2;

	/** Open the book with these properties for its sections, whose fixed pages are 400 by 800. */
	async function open(properties, { direction = "ltr", ...options } = {}) {
		await book.opened;
		book.package.metadata.direction = direction;
		properties.forEach((list, index) => { book.spine.get(START + index).properties = list; });
		book.spine.hooks.content.register((doc) => {
			const meta = doc.createElementNS("http://www.w3.org/1999/xhtml", "meta");
			meta.setAttribute("name", "viewport");
			meta.setAttribute("content", "width=400, height=800");
			doc.querySelector("head").appendChild(meta);
		});
		rendition = book.renderTo(element, { width: 1000, height: 500, minSpreadWidth: 800, ...options });
		await rendition.display(START);
	}

	/** What is on screen: the index of each section and the box of its page, inside the reader. */
	function shown() {
		const all = element.getBoundingClientRect();
		return [...element.querySelectorAll(".epub-view")].map((view) => {
			const box = view.querySelector("iframe").getBoundingClientRect();
			return [Number(view.getAttribute("ref")) - START, ...[box.left - all.left, box.top - all.top, box.width, box.height].map(Math.round)];
		});
	}

	it("are scaled as a whole and meet in the middle", async function() {
		await open([[FIXED, "page-spread-right"], [FIXED], [FIXED]]);
		assert.deepEqual(shown(), [[0, 500, 0, 250, 500]]);
		await rendition.next();
		assert.deepEqual(shown(), [[1, 250, 0, 250, 500], [2, 500, 0, 250, 500]]);
		await rendition.prev();
		assert.deepEqual(shown(), [[0, 500, 0, 250, 500]]);
	});

	it("go from right to left if the book does", async function() {
		await open([[FIXED, "page-spread-left"], [FIXED], [FIXED]], { direction: "rtl" });
		assert.deepEqual(shown(), [[0, 250, 0, 250, 500]]);
		await rendition.next();
		assert.deepEqual(shown(), [[1, 500, 0, 250, 500], [2, 250, 0, 250, 500]]);
	});

	it("are shown by one in a narrow reader", async function() {
		await open([[FIXED], [FIXED]], { spread: "none" });
		assert.deepEqual(shown(), [[0, 375, 0, 250, 500]]);
		await rendition.next();
		assert.deepEqual(shown(), [[1, 375, 0, 250, 500]]);
	});

	it("stand in the middle if they are centred", async function() {
		await open([[FIXED, "rendition:page-spread-center"]]);
		assert.deepEqual(shown(), [[0, 375, 0, 250, 500]]);
	});

	it("can stand between chapters of text", async function() {
		await open([[FIXED], [TEXT], [FIXED]]);
		assert.deepEqual(shown().map(([index]) => index), [0]);
		await rendition.next();
		assert.deepEqual(shown().map(([index]) => index), [1]);
		assert.equal(shown()[0][4], 500);
		for (let i = 0; i < 20 && shown()[0][0] === 1; i++) await rendition.next();
		assert.deepEqual(shown(), [[2, 250, 0, 250, 500]]);
		await rendition.prev();
		assert.deepEqual(shown().map(([index]) => index), [1]);
	});

	it("report where the reader is", async function() {
		await open([[FIXED, "page-spread-right"], [FIXED], [FIXED]]);
		await rendition.next();
		const { start, end } = rendition.currentLocation();
		assert.deepEqual([start.index - START, end.index - START], [1, 2]);
		assert.deepEqual([start.displayed, end.displayed], [{ page: 1, total: 1 }, { page: 1, total: 1 }]);
		assert.ok(start.cfi.startsWith(`epubcfi(${book.spine.get(START + 1).cfiBase}!`), start.cfi);
		await rendition.display(START);
		await rendition.display(start.cfi);
		assert.deepEqual(shown().map(([index]) => index), [1, 2]);
	});

	it("keep the book's own colours and fonts", async function() {
		await open([[FIXED], [TEXT]]);
		const colour = () => getComputedStyle(element.querySelector("iframe").contentDocument.body).color;
		const own = colour();
		rendition.themes.override("color", "rgb(1, 2, 3)", true);
		assert.equal(colour(), own);
		await rendition.next();
		assert.equal(colour(), "rgb(1, 2, 3)");
		await rendition.prev();
		assert.equal(colour(), own);
	});

	it("are fitted to the window when scrolling", async function() {
		await open([[FIXED], [FIXED]], { flow: "scrolled", manager: "continuous" });
		const [first, second] = shown().filter(([index]) => index >= 0);
		assert.deepEqual(first, [0, 375, 0, 250, 500]);
		assert.deepEqual(second, [1, 375, 500, 250, 500]);
	});
});
