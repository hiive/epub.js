import assert from "assert";
import ePub from "../src/epub";

describe("Vertical writing", function() {
	this.timeout(20000);

	const HEIGHT = 500;
	let element, book, rendition;

	beforeEach(async function() {
		element = document.createElement("div");
		element.style.cssText = `width: 1000px; height: ${HEIGHT}px`;
		document.body.appendChild(element);
		book = ePub("/fixtures/alice/OPS/package.opf");
		await book.opened;
		book.package.metadata.direction = "rtl";
		book.spine.hooks.content.register((doc) => {
			const style = doc.createElementNS("http://www.w3.org/1999/xhtml", "style");
			style.textContent = "html { writing-mode: vertical-rl; margin: auto 1em; padding: 1em 0; max-height: 28em }";
			doc.querySelector("head").appendChild(style);
		});
		// Wide enough for two pages of horizontal text
		rendition = book.renderTo(element, { width: 1000, height: HEIGHT, minSpreadWidth: 800, gap: 60 });
	});

	afterEach(function() {
		book.destroy();
		element.remove();
	});

	const container = () => element.querySelector(".epub-container");
	const section = () => Number(element.querySelector(".epub-view").getAttribute("ref"));

	/** The lines of the chapter's paragraphs, as boxes in the whole chapter. */
	function lines() {
		const doc = element.querySelector("iframe").contentDocument;
		return [...doc.querySelectorAll("p")].flatMap((p) => {
			const range = doc.createRange();
			range.selectNodeContents(p);
			return [...range.getClientRects()];
		}).filter((rect) => rect.height > 0);
	}

	it("is divided into pages of the reader's height", async function() {
		await rendition.display(3);
		const all = lines();
		assert.ok(all.some((rect) => rect.top > HEIGHT), "the chapter has more than one page");
		for (const { top, bottom, left, right } of all) {
			const page = Math.floor(top / HEIGHT) * HEIGHT;
			assert.ok(top >= page + 19 && bottom <= page + HEIGHT - 19, `a line runs from ${top} to ${bottom}`);
			assert.ok(left >= 29 && right <= 971, `a line is at ${left} to ${right}`);
		}
		assert.equal(container().scrollHeight, (Math.floor(Math.max(...all.map((rect) => rect.top)) / HEIGHT) + 1) * HEIGHT);
	});

	it("turns a page at a time, and back to the end of the chapter before", async function() {
		await rendition.display(3);
		const pages = container().scrollHeight / HEIGHT;
		for (let page = 0; page < pages; page++) {
			assert.deepEqual([section(), container().scrollTop], [3, page * HEIGHT]);
			await rendition.next();
		}
		assert.deepEqual([section(), container().scrollTop], [4, 0]);
		await rendition.prev();
		assert.deepEqual([section(), container().scrollTop], [3, (pages - 1) * HEIGHT]);
	});

	it("knows where a page starts in text without spaces", async function() {
		book.spine.hooks.content.register((doc) => {
			const p = doc.createElementNS("http://www.w3.org/1999/xhtml", "p");
			p.textContent = "\n\t" + "山路を登りながら、こう考えた。".repeat(400);
			doc.querySelector("body").replaceChildren(p);
		});
		await rendition.display(3);
		await rendition.next();
		const { start } = rendition.currentLocation();
		const range = rendition.getRange(start.cfi);
		assert.equal(range.startContainer.nodeType, Node.TEXT_NODE);
		range.setEnd(range.startContainer, range.startOffset + 1);
		const { top } = range.getBoundingClientRect();
		assert.ok(top >= HEIGHT && top < HEIGHT + 45, `the first character is at ${top}`);
		await rendition.display(0);
		await rendition.display(start.cfi);
		assert.deepEqual([section(), container().scrollTop], [3, HEIGHT]);
	});

	it("opens at a place in the text", async function() {
		await rendition.display(3);
		await rendition.next();
		await rendition.next();
		const { start } = rendition.currentLocation();
		assert.equal(start.displayed.page, 3);
		assert.equal(start.displayed.total, container().scrollHeight / HEIGHT);
		await rendition.display(0);
		await rendition.display(start.cfi);
		assert.deepEqual([section(), container().scrollTop], [3, 2 * HEIGHT]);
	});
});
