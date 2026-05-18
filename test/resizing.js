import assert from "assert";
import ePub from "../src/epub";

const url = (path) => new URL(path, window.location).href;

describe("Resizing", function() {
	this.timeout(20000);

	let element, book, rendition;

	async function open(options) {
		element = document.createElement("div");
		element.style.cssText = "width: 700px; height: 500px";
		document.body.appendChild(element);
		book = ePub("/fixtures/alice/OPS/package.opf");
		await book.opened;
		rendition = book.renderTo(element, { width: "100%", height: "100%", ...options });
	}

	afterEach(function() {
		book.destroy();
		element.remove();
	});

	const located = () => new Promise((resolve) => rendition.once("relocated", resolve));
	const container = () => element.querySelector(".epub-container");

	async function resize(width) {
		const done = located();
		element.style.width = `${width}px`;
		rendition.resize(width, 500);
		return done;
	}

	async function display(target) {
		const done = located();
		await rendition.display(target);
		return done;
	}

	/** The address of a paragraph halfway a chapter. */
	async function halfway(index) {
		await display(index);
		const [contents] = rendition.getContents();
		const paragraphs = contents.document.querySelectorAll("p");
		return contents.cfiFromNode(paragraphs[Math.floor(paragraphs.length / 2)]);
	}

	it("keeps the place that was opened in view", async function() {
		await open();
		const cfi = await halfway(3);
		await display(cfi);
		for (const width of [500, 900, 400, 700]) {
			const { start, end } = await resize(width);
			const { epubcfi } = rendition;
			assert(epubcfi.compare(start.cfi, cfi) <= 0 && epubcfi.compare(end.cfi, cfi) >= 0, `not shown at ${width}`);
		}
	});

	it("stays where the reader has scrolled to", async function() {
		await open({ flow: "scrolled", manager: "continuous" });
		await display(await halfway(3));
		const scrolled = located();
		container().scrollTop += 2400;
		const { start } = await scrolled;
		const after = await resize(690);

		// The same text, though a line may start at another word of it
		const paragraph = ({ cfi }) => cfi.replace(/:\d+\)$/, "");
		assert.equal(paragraph(after.start), paragraph(start));
	});

	it("stays in the next chapter after one that is a single page", async function() {
		await open();
		rendition.hooks.content.register((contents) => {
			if (contents.sectionIndex === 2) contents.document.body.innerHTML = "<p id='only'>A dedication</p>";
		});
		const section = book.spine.get(2);
		await display(`${section.href}#only`);
		const turned = located();
		await rendition.next();
		assert.equal((await turned).start.index, 3);
		assert.equal((await resize(500)).start.index, 3);
	});

	it("doesn't lose a book that is just being opened", async function() {
		await open();
		let finish;
		rendition.hooks.content.register(() => new Promise((resolve) => { finish = resolve; }));
		const opened = rendition.display(3);
		while (!finish) await new Promise((resolve) => setTimeout(resolve, 10));
		const stopWaiting = finish;
		finish = undefined;

		const shown = located();
		element.style.width = "500px";
		rendition.resize(500, 500);
		stopWaiting();
		while (!finish) await new Promise((resolve) => setTimeout(resolve, 10));
		finish();

		await opened;
		assert.equal((await shown).start.index, 3);
		assert.equal(element.querySelectorAll("iframe").length, 1);
	});
});

describe("A book that can't be opened", function() {
	for (const [what, open] of [
		["doesn't exist", () => ePub(url("/fixtures/missing.epub"))],
		["isn't an EPUB", () => ePub(url("/fixtures/locations.xhtml"), { openAs: "epub" })]
	]) {
		it(`rejects opened and ready if it ${what}`, async function() {
			const book = open();
			const failed = new Promise((resolve) => book.once("openFailed", resolve));
			await assert.rejects(book.opened, /Cannot load book at/);
			await assert.rejects(book.ready, /Cannot load book at/);
			await assert.rejects(book.loaded.navigation, /Cannot load book at/);
			await failed;
		});
	}

	it("rejects display if a chapter can't be loaded", async function() {
		const element = document.createElement("div");
		document.body.appendChild(element);
		const book = ePub("/fixtures/alice/OPS/package.opf");
		await book.opened;
		const load = book.load.bind(book);
		book.load = (path) => /chapter_001/.test(path) ? Promise.reject(new Error("gone")) : load(path);
		const rendition = book.renderTo(element, { width: 500, height: 500 });
		await assert.rejects(rendition.display("chapter_001.xhtml"), /gone/);
		await rendition.display("chapter_002.xhtml");
		book.destroy();
		element.remove();
	});
});
