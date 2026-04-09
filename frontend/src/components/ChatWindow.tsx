import { Loader2 } from "lucide-react";
import { useCallback, useEffect, useRef } from "react";
import type { Message } from "../types";
import { ChatInput } from "./ChatInput";
import { EmptyState } from "./EmptyState";
import { MessageBubble, StreamingBubble } from "./MessageBubble";

interface ChatWindowProps {
	messages: Message[];
	loading: boolean;
	error: string | null;
	streaming: boolean;
	streamingContent: string;
	documentCount: number;
	conversationId: string | null;
	onSend: (content: string) => void;
	onUpload: (file: File) => void;
	onReferenceClick: (filename: string, page: number, quote?: string) => void;
}

export function ChatWindow({
	messages,
	loading,
	error,
	streaming,
	streamingContent,
	documentCount,
	conversationId,
	onSend,
	onUpload,
	onReferenceClick,
}: ChatWindowProps) {
	const scrollRef = useRef<HTMLDivElement>(null);

	// Auto-scroll to bottom when new messages arrive or during streaming
	const messagesLength = messages.length;
	// biome-ignore lint/correctness/useExhaustiveDependencies: messages and streamingContent are intentional triggers for auto-scroll
	useEffect(() => {
		if (scrollRef.current) {
			scrollRef.current.scrollTop = scrollRef.current.scrollHeight;
		}
	}, [messagesLength, streamingContent]);

	// Intercept clicks on #doc?f=...&p=...&q=... links inside AI messages
	const handleMessageClick = useCallback(
		(e: React.MouseEvent<HTMLDivElement>) => {
			const link = (e.target as HTMLElement).closest("a");
			if (!link) return;
			const href = link.getAttribute("href");
			if (!href?.startsWith("#doc?")) return;
			e.preventDefault();
			const params = new URLSearchParams(href.slice("#doc?".length));
			const filename = params.get("f") ?? "";
			const page = Number.parseInt(params.get("p") ?? "1", 10);
			const quote = params.get("q") ?? "";
			if (!filename || Number.isNaN(page)) return;
			onReferenceClick(filename, page, quote || undefined);
		},
		[onReferenceClick],
	);

	// No conversation selected
	if (!conversationId) {
		return (
			<div className="flex flex-1 items-center justify-center bg-neutral-50">
				<div className="text-center">
					<p className="text-sm text-neutral-400">
						Select a conversation or create a new one
					</p>
				</div>
			</div>
		);
	}

	// Loading messages
	if (loading) {
		return (
			<div className="flex flex-1 items-center justify-center bg-white">
				<Loader2 className="h-6 w-6 animate-spin text-neutral-400" />
			</div>
		);
	}

	// Empty conversation - show upload prompt
	if (messages.length === 0 && !streaming) {
		return (
			<div className="flex flex-1 flex-col bg-white">
				<div className="flex flex-1 items-center justify-center">
					{documentCount > 0 ? (
						<div className="text-center">
							<p className="text-sm text-neutral-500">
								Document uploaded. Ask a question to get started.
							</p>
						</div>
					) : (
						<EmptyState onUpload={onUpload} />
					)}
				</div>
				<ChatInput
					onSend={onSend}
					onUpload={onUpload}
					disabled={streaming}
					documentCount={documentCount}
				/>
			</div>
		);
	}

	return (
		<div className="flex flex-1 flex-col bg-white">
			{error && (
				<div className="mx-4 mt-2 rounded-lg bg-red-50 px-4 py-2 text-sm text-red-600">
					{error}
				</div>
			)}

			<div
				ref={scrollRef}
				className="flex-1 overflow-y-auto px-6 py-4"
				onClick={handleMessageClick}
				onKeyDown={(e) => {
					// Support keyboard activation on focused links
					if (e.key === "Enter" || e.key === " ") {
						handleMessageClick(
							e as unknown as React.MouseEvent<HTMLDivElement>,
						);
					}
				}}
			>
				<div className="mx-auto max-w-2xl space-y-1">
					{messages.map((message) => (
						<MessageBubble key={message.id} message={message} />
					))}
					{streaming && <StreamingBubble content={streamingContent} />}
				</div>
			</div>

			<ChatInput
				onSend={onSend}
				onUpload={onUpload}
				disabled={streaming}
				documentCount={documentCount}
			/>
		</div>
	);
}
