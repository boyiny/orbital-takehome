import { motion } from "framer-motion";
import { Bot } from "lucide-react";
import { Streamdown } from "streamdown";
import "streamdown/styles.css";
import type { Message } from "../types";

function SourceCount({ message }: { message: Message }) {
	if (message.sources_cited <= 0) return null;
	return (
		<p className="mt-1.5 text-xs text-neutral-400">
			{message.sources_cited} source
			{message.sources_cited !== 1 ? "s" : ""} cited
		</p>
	);
}

// Extract plain text from arbitrary React children (handles strings, arrays, nested elements)
function childrenToText(children: React.ReactNode): string {
	if (children == null || typeof children === "boolean") return "";
	if (typeof children === "string" || typeof children === "number") {
		return String(children);
	}
	if (Array.isArray(children)) return children.map(childrenToText).join("");
	if (typeof children === "object" && "props" in children) {
		const node = children as { props: { children?: React.ReactNode } };
		return childrenToText(node.props.children);
	}
	return "";
}

// Classify what the link text represents
type LinkTextKind = "tag-only" | "doc-name" | "content";

function classifyLinkText(text: string, filename: string): LinkTextKind {
	const t = text.trim();
	if (t.length === 0) return "tag-only";

	const filenameNoExt = filename.replace(/\.pdf$/i, "");

	// Is it JUST the filename (with or without .pdf)?
	if (
		t.toLowerCase() === filename.toLowerCase() ||
		t.toLowerCase() === filenameNoExt.toLowerCase()
	) {
		return "doc-name";
	}

	// Contains filename + page/section info → pure citation metadata
	if (filename && t.toLowerCase().includes(filename.toLowerCase())) {
		return "tag-only";
	}

	// Starts with page/section markers → pure citation metadata
	if (/^(p\.|page|section|clause|para\.?|paragraph)\s*[\d.]+/i.test(t)) {
		return "tag-only";
	}

	// Contains .pdf → likely a filename variant
	if (t.includes(".pdf")) {
		return "doc-name";
	}

	// Everything else is meaningful content
	return "content";
}

function stripPdfExtension(filename: string): string {
	return filename.replace(/\.pdf$/i, "");
}

// Custom anchor renderer: tag for location-only links, inline hyperlink for content text links
const streamdownComponents = {
	a: ({
		href,
		children,
		...props
	}: React.AnchorHTMLAttributes<HTMLAnchorElement>) => {
		const isRef = typeof href === "string" && href.startsWith("#doc?");
		if (!isRef) {
			return (
				<a
					href={href}
					className="text-blue-600 underline"
					target="_blank"
					rel="noopener noreferrer"
					{...props}
				>
					{children}
				</a>
			);
		}

		let filename = "";
		let page = "";
		let validation = "";
		try {
			const params = new URLSearchParams(href.slice("#doc?".length));
			filename = params.get("f") ?? "";
			page = params.get("p") ?? "";
			validation = params.get("v") ?? "";
		} catch {
			// ignore parse errors
		}

		const fullLabel = childrenToText(children) || "Open source";
		const kind = classifyLinkText(fullLabel, filename);
		const tag = filename.slice(0, 3).toLowerCase() || "ref";

		// Color + tooltip based on per-citation validation status
		let tagColor: string;
		let tagHover: string;
		let tagTooltip: string;
		const location = page ? `${filename}, p. ${page}` : filename;

		if (validation === "valid") {
			tagColor = "bg-blue-100 text-blue-700";
			tagHover = "hover:bg-blue-600 hover:text-white";
			tagTooltip = `✓ ${location}`;
		} else if (validation === "partial") {
			tagColor = "bg-amber-100 text-amber-700";
			tagHover = "hover:bg-amber-600 hover:text-white";
			tagTooltip = `✓ Content found in ${location}`;
		} else if (validation === "invalid") {
			tagColor = "bg-red-100 text-red-700";
			tagHover = "hover:bg-red-600 hover:text-white";
			tagTooltip = "✗ Could not verify this citation";
		} else {
			tagColor = "bg-neutral-100 text-neutral-500";
			tagHover = "hover:bg-neutral-500 hover:text-white";
			tagTooltip = location || fullLabel;
		}

		const tagEl = (
			<a
				href={href}
				title={tagTooltip}
				aria-label={fullLabel}
				className={`mx-0.5 inline-flex items-baseline rounded px-1 align-super text-[10px] font-semibold uppercase tracking-wide no-underline transition-colors ${tagColor} ${tagHover}`}
			>
				{tag}
			</a>
		);

		if (kind === "tag-only") {
			return tagEl;
		}

		if (kind === "doc-name") {
			// Show a clean, readable document name (no .pdf) + tag
			const cleanName = stripPdfExtension(filename) || fullLabel;
			return (
				<>
					<a
						href={href}
						title={fullLabel}
						className="font-medium text-neutral-800 underline decoration-neutral-400 underline-offset-2 transition-colors hover:decoration-neutral-700"
						{...props}
					>
						{cleanName}
					</a>
					{tagEl}
				</>
			);
		}

		// "content" — preserve meaningful text + append tag
		return (
			<>
				<a
					href={href}
					title={fullLabel}
					className="text-neutral-800 underline decoration-neutral-400 underline-offset-2 transition-colors hover:decoration-neutral-700"
					{...props}
				>
					{children}
				</a>
				{tagEl}
			</>
		);
	},
};

interface MessageBubbleProps {
	message: Message;
}

export function MessageBubble({ message }: MessageBubbleProps) {
	if (message.role === "system") {
		return (
			<motion.div
				initial={{ opacity: 0 }}
				animate={{ opacity: 1 }}
				transition={{ duration: 0.2 }}
				className="flex justify-center py-2"
			>
				<p className="text-xs text-neutral-400">{message.content}</p>
			</motion.div>
		);
	}

	if (message.role === "user") {
		return (
			<motion.div
				initial={{ opacity: 0, y: 8 }}
				animate={{ opacity: 1, y: 0 }}
				transition={{ duration: 0.2 }}
				className="flex justify-end py-1.5"
			>
				<div className="max-w-[75%] rounded-2xl rounded-br-md bg-neutral-100 px-4 py-2.5">
					<p className="whitespace-pre-wrap text-sm text-neutral-800">
						{message.content}
					</p>
				</div>
			</motion.div>
		);
	}

	// Assistant message
	return (
		<motion.div
			initial={{ opacity: 0, y: 8 }}
			animate={{ opacity: 1, y: 0 }}
			transition={{ duration: 0.2 }}
			className="flex gap-3 py-1.5"
		>
			<div className="flex h-7 w-7 flex-shrink-0 items-center justify-center rounded-full bg-neutral-900">
				<Bot className="h-4 w-4 text-white" />
			</div>
			<div className="min-w-0 max-w-[80%]">
				<div className="prose">
					<Streamdown
						components={streamdownComponents}
						linkSafety={{ enabled: false }}
					>
						{message.content}
					</Streamdown>
				</div>
				<SourceCount message={message} />
			</div>
		</motion.div>
	);
}

interface StreamingBubbleProps {
	content: string;
}

export function StreamingBubble({ content }: StreamingBubbleProps) {
	return (
		<div className="flex gap-3 py-1.5">
			<div className="flex h-7 w-7 flex-shrink-0 items-center justify-center rounded-full bg-neutral-900">
				<Bot className="h-4 w-4 text-white" />
			</div>
			<div className="min-w-0 max-w-[80%]">
				{content ? (
					<div className="prose">
						<Streamdown
							mode="streaming"
							components={streamdownComponents}
							linkSafety={{ enabled: false }}
						>
							{content}
						</Streamdown>
					</div>
				) : (
					<div className="flex items-center gap-1 py-2">
						<span className="h-1.5 w-1.5 animate-pulse rounded-full bg-neutral-400" />
						<span
							className="h-1.5 w-1.5 animate-pulse rounded-full bg-neutral-400"
							style={{ animationDelay: "0.15s" }}
						/>
						<span
							className="h-1.5 w-1.5 animate-pulse rounded-full bg-neutral-400"
							style={{ animationDelay: "0.3s" }}
						/>
					</div>
				)}
				<span className="inline-block h-4 w-0.5 animate-pulse bg-neutral-400" />
			</div>
		</div>
	);
}
