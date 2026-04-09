import { FileText, Loader2 } from "lucide-react";
import {
	forwardRef,
	useCallback,
	useEffect,
	useImperativeHandle,
	useRef,
	useState,
} from "react";
import { Document as PDFDocument, Page, pdfjs } from "react-pdf";
import { ErrorBoundary } from "./ErrorBoundary";
import "react-pdf/dist/Page/AnnotationLayer.css";
import "react-pdf/dist/Page/TextLayer.css";
import { getDocumentUrl } from "../lib/api";
import type { Document } from "../types";
import { DocumentList } from "./DocumentList";

pdfjs.GlobalWorkerOptions.workerSrc = new URL(
	"pdfjs-dist/build/pdf.worker.min.mjs",
	import.meta.url,
).toString();

const MIN_WIDTH = 280;
const MAX_WIDTH = 700;
const DEFAULT_WIDTH = 400;

interface DocumentViewerProps {
	documents: Document[];
	openTabs: Document[];
	openTabIds: string[];
	selectedDocument: Document | null;
	onSelectDocument: (id: string) => void;
	onCloseTab: (id: string) => void;
	onOpenTab: (id: string) => void;
	onReorderTabs: (fromId: string, toId: string) => void;
	onDeleteDocument: (id: string) => void;
	onUpload: (file: File) => void;
}

export interface DocumentViewerHandle {
	jumpToPage: (docId: string, page: number, quote?: string) => void;
}

// Build a normalized string AND a mapping from normalized positions back to original positions.
// Normalization: lowercase + collapse whitespace + strip PDF soft-hyphens.
function buildNormalizedIndex(fullText: string): {
	normalized: string;
	normToOrig: number[];
} {
	let normalized = "";
	const normToOrig: number[] = [];
	let inSpace = false;
	for (let i = 0; i < fullText.length; i++) {
		const ch = fullText[i] ?? "";
		// Drop PDF hyphenation artifacts (\u00ad = soft hyphen, "-\n" = hyphenated linebreak)
		if (ch === "\u00ad") continue;
		if (ch === "-" && (fullText[i + 1] === "\n" || fullText[i + 1] === "\r")) {
			continue;
		}
		// Treat whitespace AND common punctuation as separators (collapses them like spaces).
		// This handles PDF forms/tables where "Title Type:" and "Absolute Freehold" are
		// separate elements, and the AI quote omits the colon.
		if (/[\s:;,.()\[\]{}]/.test(ch)) {
			if (!inSpace && normalized.length > 0) {
				normalized += " ";
				normToOrig.push(i);
			}
			inSpace = true;
		} else {
			normalized += ch.toLowerCase();
			normToOrig.push(i);
			inSpace = false;
		}
	}
	return { normalized, normToOrig };
}

// Try progressively looser matching strategies.
// Returns [start, end) in the normalized haystack, or null.
function findBestMatch(
	normalizedHaystack: string,
	normalizedQuote: string,
): { start: number; end: number } | null {
	const words = normalizedQuote.split(" ").filter(Boolean);

	// --- Strategy 1: exact full quote ---
	const fullIdx = normalizedHaystack.indexOf(normalizedQuote);
	if (fullIdx !== -1) {
		return { start: fullIdx, end: fullIdx + normalizedQuote.length };
	}

	// --- Strategy 2: prefix shrinking (100% → 80% → 60%) ---
	if (words.length >= 4) {
		for (const pct of [0.8, 0.6]) {
			const prefix = words
				.slice(0, Math.max(3, Math.ceil(words.length * pct)))
				.join(" ");
			if (prefix.length < 12) continue;
			const idx = normalizedHaystack.indexOf(prefix);
			if (idx !== -1) return { start: idx, end: idx + prefix.length };
		}
	}

	// --- Strategy 3: tail match (last 60%) ---
	if (words.length >= 4) {
		const tail = words.slice(Math.floor(words.length * 0.4)).join(" ");
		if (tail.length >= 12) {
			const idx = normalizedHaystack.indexOf(tail);
			if (idx !== -1) return { start: idx, end: idx + tail.length };
		}
	}

	// --- Strategy 4: sliding window of N-word chunks ---
	// Try every consecutive N-word chunk from the quote (N = 4, then 3).
	// Pick the LONGEST match found. This handles cases where the AI
	// gets the middle right but start/end wrong.
	for (const windowSize of [4, 3]) {
		if (words.length < windowSize) continue;
		let bestChunk: { start: number; end: number; len: number } | null = null;
		for (let i = 0; i <= words.length - windowSize; i++) {
			const chunk = words.slice(i, i + windowSize).join(" ");
			if (chunk.length < 10) continue;
			const idx = normalizedHaystack.indexOf(chunk);
			if (idx !== -1) {
				// Extend the match: try adding more words from the quote on each side
				let extStart = i;
				let extEnd = i + windowSize;
				// Extend forward
				while (extEnd < words.length) {
					const longer = words.slice(i, extEnd + 1).join(" ");
					if (normalizedHaystack.indexOf(longer) === -1) break;
					extEnd++;
				}
				// Extend backward
				while (extStart > 0) {
					const longer = words.slice(extStart - 1, extEnd).join(" ");
					if (normalizedHaystack.indexOf(longer) === -1) break;
					extStart--;
				}
				const extended = words.slice(extStart, extEnd).join(" ");
				const extIdx = normalizedHaystack.indexOf(extended);
				if (extIdx !== -1 && (!bestChunk || extended.length > bestChunk.len)) {
					bestChunk = {
						start: extIdx,
						end: extIdx + extended.length,
						len: extended.length,
					};
				}
			}
		}
		if (bestChunk) return { start: bestChunk.start, end: bestChunk.end };
	}

	return null;
}

// Highlight the first occurrence of `quote` in the page's text layer.
// Returns true if a highlight was applied.
function highlightQuoteInPage(pageEl: HTMLElement, quote: string): boolean {
	const textLayer = pageEl.querySelector<HTMLElement>(
		".react-pdf__Page__textContent",
	);
	if (!textLayer) return false;

	// Collect all text nodes in DOM order
	const walker = document.createTreeWalker(textLayer, NodeFilter.SHOW_TEXT);
	const textNodes: Text[] = [];
	let fullText = "";
	let node = walker.nextNode();
	while (node) {
		textNodes.push(node as Text);
		fullText += node.textContent ?? "";
		node = walker.nextNode();
	}
	if (textNodes.length === 0) return false;

	const { normalized: normHaystack, normToOrig } =
		buildNormalizedIndex(fullText);
	const normQuote = quote
		.toLowerCase()
		.replace(/[\u00ad]/g, "")
		.replace(/[\s:;,.()\[\]{}]+/g, " ")
		.trim();
	if (normQuote.length < 6) return false;

	const match = findBestMatch(normHaystack, normQuote);
	if (!match) return false;

	// Map normalized positions back to original fullText positions
	const origStart = normToOrig[match.start] ?? 0;
	const origEndInclusive = normToOrig[match.end - 1] ?? fullText.length - 1;
	const origEnd = origEndInclusive + 1;

	// Walk textNodes, track running position, highlight parents of nodes overlapping [origStart, origEnd)
	let cursor = 0;
	let highlighted = false;
	for (const textNode of textNodes) {
		const len = (textNode.textContent ?? "").length;
		const nodeStart = cursor;
		const nodeEnd = cursor + len;
		cursor = nodeEnd;
		if (nodeEnd <= origStart || nodeStart >= origEnd) continue;
		const parent = textNode.parentElement;
		if (parent && !parent.classList.contains("pdf-quote-highlight")) {
			parent.classList.add("pdf-quote-highlight");
			highlighted = true;
		}
	}
	return highlighted;
}

function clearQuoteHighlights(pageEl: HTMLElement | null) {
	if (!pageEl) return;
	const highlights = pageEl.querySelectorAll(".pdf-quote-highlight");
	for (const el of highlights) el.classList.remove("pdf-quote-highlight");
}

export const DocumentViewer = forwardRef<
	DocumentViewerHandle,
	DocumentViewerProps
>(function DocumentViewer(
	{
		documents,
		openTabs,
		openTabIds,
		selectedDocument,
		onSelectDocument,
		onCloseTab,
		onOpenTab,
		onReorderTabs,
		onDeleteDocument,
		onUpload,
	},
	ref,
) {
	const [numPages, setNumPages] = useState<number>(0);
	const [currentPage, setCurrentPage] = useState(1);
	const [pdfLoading, setPdfLoading] = useState(true);
	const [pdfError, setPdfError] = useState<string | null>(null);
	const [width, setWidth] = useState(DEFAULT_WIDTH);
	const [dragging, setDragging] = useState(false);
	const [pendingJump, setPendingJump] = useState<{
		docId: string;
		page: number;
		quote?: string;
	} | null>(null);
	const [highlightedPage, setHighlightedPage] = useState<number | null>(null);
	const containerRef = useRef<HTMLDivElement>(null);
	const scrollContainerRef = useRef<HTMLDivElement>(null);
	const pageRefs = useRef<Map<number, HTMLDivElement>>(new Map());
	const renderedPagesRef = useRef<Set<number>>(new Set());
	const highlightPollRef = useRef<number | null>(null);
	const highlightTimeoutRef = useRef<number | null>(null);

	// Cleanup highlight timers on unmount
	useEffect(() => {
		return () => {
			if (highlightPollRef.current !== null)
				window.clearInterval(highlightPollRef.current);
			if (highlightTimeoutRef.current !== null)
				window.clearTimeout(highlightTimeoutRef.current);
		};
	}, []);

	useImperativeHandle(
		ref,
		() => ({
			jumpToPage: (docId: string, page: number, quote?: string) => {
				setPendingJump({ docId, page, quote });
			},
		}),
		[],
	);

	// Try to scroll to the pending jump target (only when target page is actually rendered)
	const tryScrollToPending = useCallback(() => {
		if (!pendingJump) return;
		if (pendingJump.docId !== selectedDocument?.id) return;
		if (!renderedPagesRef.current.has(pendingJump.page)) return;
		const el = pageRefs.current.get(pendingJump.page);
		if (!el) return;
		const targetPage = pendingJump.page;
		const quote = pendingJump.quote;
		el.scrollIntoView({ behavior: "smooth", block: "start" });
		setPendingJump(null);

		if (!quote) {
			setHighlightedPage(targetPage);
			window.setTimeout(() => {
				setHighlightedPage((prev) => (prev === targetPage ? null : prev));
			}, 2500);
			return;
		}

		// Clear any previous poll so we never run two at once
		if (highlightPollRef.current !== null) {
			window.clearInterval(highlightPollRef.current);
			highlightPollRef.current = null;
		}
		if (highlightTimeoutRef.current !== null) {
			window.clearTimeout(highlightTimeoutRef.current);
			highlightTimeoutRef.current = null;
		}

		// Poll for the text layer. React-pdf renders canvas first, text layer comes later.
		highlightPollRef.current = window.setInterval(() => {
			const freshEl = pageRefs.current.get(targetPage);
			if (!freshEl) return;
			clearQuoteHighlights(freshEl);
			if (highlightQuoteInPage(freshEl, quote)) {
				if (highlightPollRef.current !== null) {
					window.clearInterval(highlightPollRef.current);
					highlightPollRef.current = null;
				}
				if (highlightTimeoutRef.current !== null) {
					window.clearTimeout(highlightTimeoutRef.current);
					highlightTimeoutRef.current = null;
				}
				window.setTimeout(() => clearQuoteHighlights(freshEl), 4000);
			}
		}, 150);

		// Safety: stop polling after 5s, fall back to page-level ring
		highlightTimeoutRef.current = window.setTimeout(() => {
			if (highlightPollRef.current !== null) {
				window.clearInterval(highlightPollRef.current);
				highlightPollRef.current = null;
			}
			highlightTimeoutRef.current = null;
			const freshEl = pageRefs.current.get(targetPage);
			if (freshEl) {
				clearQuoteHighlights(freshEl);
				if (highlightQuoteInPage(freshEl, quote)) {
					window.setTimeout(() => clearQuoteHighlights(freshEl), 4000);
					return;
				}
			}
			setHighlightedPage(targetPage);
			window.setTimeout(() => {
				setHighlightedPage((prev) => (prev === targetPage ? null : prev));
			}, 2500);
		}, 5000);
	}, [pendingJump, selectedDocument?.id]);

	// Retry the scroll whenever the pending target changes or doc changes
	useEffect(() => {
		tryScrollToPending();
	}, [tryScrollToPending]);

	// biome-ignore lint/correctness/useExhaustiveDependencies: selectedDocument.id change intentionally triggers reset
	useEffect(() => {
		setCurrentPage(1);
		setNumPages(0);
		setPdfLoading(true);
		setPdfError(null);
		setHighlightedPage(null);
		pageRefs.current.clear();
		renderedPagesRef.current.clear();
		// Scroll back to top when switching documents (unless we have a pending jump)
		if (scrollContainerRef.current && !pendingJump) {
			scrollContainerRef.current.scrollTop = 0;
		}
	}, [selectedDocument?.id]);

	// Track which page is most visible as the user scrolls
	useEffect(() => {
		if (numPages === 0) return;
		const scrollEl = scrollContainerRef.current;
		if (!scrollEl) return;

		const observer = new IntersectionObserver(
			(entries) => {
				// Pick the entry with the largest visible area
				let mostVisible: { pageNum: number; ratio: number } | null = null;
				for (const entry of entries) {
					if (!entry.isIntersecting) continue;
					const pageNum = Number(
						(entry.target as HTMLElement).dataset.pageNum ?? 0,
					);
					if (!mostVisible || entry.intersectionRatio > mostVisible.ratio) {
						mostVisible = { pageNum, ratio: entry.intersectionRatio };
					}
				}
				if (mostVisible) setCurrentPage(mostVisible.pageNum);
			},
			{
				root: scrollEl,
				threshold: [0.1, 0.5, 0.9],
			},
		);

		for (const el of pageRefs.current.values()) {
			observer.observe(el);
		}
		return () => observer.disconnect();
	}, [numPages]);

	const handleMouseDown = useCallback(
		(e: React.MouseEvent) => {
			e.preventDefault();
			setDragging(true);

			const startX = e.clientX;
			const startWidth = width;

			const handleMouseMove = (moveEvent: MouseEvent) => {
				const delta = startX - moveEvent.clientX;
				const newWidth = Math.min(
					MAX_WIDTH,
					Math.max(MIN_WIDTH, startWidth + delta),
				);
				setWidth(newWidth);
			};

			const handleMouseUp = () => {
				setDragging(false);
				window.removeEventListener("mousemove", handleMouseMove);
				window.removeEventListener("mouseup", handleMouseUp);
			};

			window.addEventListener("mousemove", handleMouseMove);
			window.addEventListener("mouseup", handleMouseUp);
		},
		[width],
	);

	const pdfPageWidth = width - 48; // account for px-4 padding on each side

	// No documents at all — show empty state without tab bar
	if (documents.length === 0) {
		return (
			<div
				style={{ width }}
				className="flex h-full flex-shrink-0 flex-col items-center justify-center border-l border-neutral-200 bg-neutral-50"
			>
				<FileText className="mb-3 h-10 w-10 text-neutral-300" />
				<p className="text-sm text-neutral-400">No document uploaded</p>
			</div>
		);
	}

	const pdfUrl = selectedDocument ? getDocumentUrl(selectedDocument.id) : null;

	return (
		<div
			ref={containerRef}
			style={{ width }}
			className="relative flex h-full flex-shrink-0 flex-col border-l border-neutral-200 bg-white"
		>
			{/* Resize handle */}
			<div
				className={`absolute top-0 left-0 z-10 h-full w-1.5 cursor-col-resize transition-colors hover:bg-neutral-300 ${
					dragging ? "bg-neutral-400" : ""
				}`}
				onMouseDown={handleMouseDown}
			/>

			{/* Tab bar */}
			<DocumentList
				documents={documents}
				openTabs={openTabs}
				openTabIds={openTabIds}
				selectedId={selectedDocument?.id ?? null}
				onSelect={onSelectDocument}
				onCloseTab={onCloseTab}
				onOpenTab={onOpenTab}
				onReorder={onReorderTabs}
				onDelete={onDeleteDocument}
				onUpload={onUpload}
			/>

			{/* PDF content */}
			{selectedDocument && pdfUrl ? (
				<>
					<div
						ref={scrollContainerRef}
						className="flex-1 overflow-y-auto bg-neutral-50 p-4"
					>
						{pdfError && (
							<div className="rounded-lg bg-red-50 p-3 text-sm text-red-600">
								{pdfError}
							</div>
						)}

						<ErrorBoundary key={selectedDocument.id}>
							<PDFDocument
								key={selectedDocument.id}
								file={pdfUrl}
								onLoadSuccess={({ numPages: pages }) => {
									setNumPages(pages);
									setPdfLoading(false);
									setPdfError(null);
								}}
								onLoadError={(error) => {
									setPdfError(`Failed to load PDF: ${error.message}`);
									setPdfLoading(false);
								}}
								loading={
									<div className="flex items-center justify-center py-12">
										<Loader2 className="h-6 w-6 animate-spin text-neutral-400" />
									</div>
								}
							>
								{!pdfLoading &&
									!pdfError &&
									Array.from({ length: numPages }, (_, i) => i + 1).map(
										(pageNum) => {
											const isHighlighted = highlightedPage === pageNum;
											return (
												<div
													key={pageNum}
													data-page-num={pageNum}
													ref={(el) => {
														if (el) pageRefs.current.set(pageNum, el);
														else pageRefs.current.delete(pageNum);
													}}
													className={`mb-3 flex justify-center rounded-sm shadow-sm transition-all duration-300 ${
														isHighlighted
															? "ring-4 ring-blue-400 ring-offset-2"
															: ""
													}`}
												>
													<Page
														pageNumber={pageNum}
														width={pdfPageWidth}
														onRenderSuccess={() => {
															renderedPagesRef.current.add(pageNum);
															tryScrollToPending();
														}}
														loading={
															<div
																className="flex items-center justify-center bg-white py-12"
																style={{ width: pdfPageWidth }}
															>
																<Loader2 className="h-5 w-5 animate-spin text-neutral-300" />
															</div>
														}
													/>
												</div>
											);
										},
									)}
							</PDFDocument>
						</ErrorBoundary>
					</div>

					{/* Page indicator */}
					{numPages > 0 && (
						<div className="flex items-center justify-center border-t border-neutral-100 px-4 py-2">
							<span className="text-xs text-neutral-500">
								Page {currentPage} of {numPages}
							</span>
						</div>
					)}
				</>
			) : (
				<div className="flex flex-1 flex-col items-center justify-center bg-neutral-50">
					<FileText className="mb-3 h-10 w-10 text-neutral-300" />
					<p className="text-sm text-neutral-400">
						{openTabs.length === 0
							? "Open a document from the menu"
							: "Select a tab to view"}
					</p>
				</div>
			)}
		</div>
	);
});
