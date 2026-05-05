import assert from "assert";
import ePub from "../src/epub";

const wait = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

describe("Continuous manager", function() {
	this.timeout(20000);

	let element, book;

	beforeEach(function() {
		element = document.createElement("div");
		element.style.cssText = "width: 600px; height: 500px";
		document.body.appendChild(element);
		book = ePub("/fixtures/alice/OPS/package.opf", { width: 600, height: 500 });
	});

	afterEach(function() {
		book.destroy();
		element.remove();
	});

	/** Scroll to a paragraph of a chapter and return where it is in the window, from the top. */
	async function open(grow) {
		const rendition = book.renderTo(element, { manager: "continuous", flow: "scrolled", width: 600, height: 500 });
		rendition.hooks.content.register(grow);
		await book.ready;

		const section = book.spine.get(3);
		const doc = await section.load(book.load.bind(book));
		const paragraph = [...(doc.ownerDocument || doc).querySelectorAll("p")][6];
		const text = paragraph.textContent.trim().slice(0, 30);
		const cfi = section.cfiFromElement(paragraph);
		section.unload();

		await rendition.display(cfi);
		return () => {
			const container = element.querySelector(".epub-container");
			for (const frame of container.querySelectorAll("iframe")) {
				const shown = [...frame.contentDocument.querySelectorAll("p")].find((p) => p.textContent.trim().startsWith(text));
				if (shown) {
					const top = frame.getBoundingClientRect().top + shown.getBoundingClientRect().top;
					return { top: top - container.getBoundingClientRect().top, container };
				}
			}
			throw new Error("the paragraph is not in a displayed chapter");
		};
	}

	it("opens at the target while the chapters before it load", async function() {
		const position = await open(() => {});
		await wait(1000);
		assert.ok(position().container.scrollTop > 100, "chapters were added before it");
		assert.ok(Math.abs(position().top) <= 2, `target is ${position().top}px from the top`);
	});

	it("stays at the target when the text above it grows later", async function() {
		const position = await open((contents) => {
			setTimeout(() => contents.document && contents.addStylesheetCss("p { font-size: 24px !important }", "late"), 200);
		});
		await wait(1500);
		assert.ok(Math.abs(position().top) <= 2, `target is ${position().top}px from the top`);
	});

	it("lets go of the target once the reader scrolls", async function() {
		let grow;
		const position = await open((contents) => {
			grow = () => contents.document && contents.addStylesheetCss("p { font-size: 24px !important }", "late");
		});
		await wait(1000);
		const { container } = position();
		container.scrollTop += 150;
		await wait(300);
		const scrolled = container.scrollTop;
		grow();
		await wait(500);
		assert.ok(container.scrollTop >= scrolled - 2, "not taken back to the target");
		assert.ok(Math.abs(position().top) > 50, "target stays scrolled away");
	});
});
