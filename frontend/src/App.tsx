import {
	type DragEvent,
	useCallback,
	useEffect,
	useRef,
	useState,
} from "react";
import { ChatSidebar } from "./components/ChatSidebar";
import { ChatWindow } from "./components/ChatWindow";
import {
	DocumentViewer,
	type DocumentViewerHandle,
} from "./components/DocumentViewer";
import { DuplicateUploadDialog } from "./components/DuplicateUploadDialog";
import { ErrorBoundary } from "./components/ErrorBoundary";
import { TooltipProvider } from "./components/ui/tooltip";
import { useConversations } from "./hooks/use-conversations";
import { useDocuments } from "./hooks/use-documents";
import { useMessages } from "./hooks/use-messages";

export default function App() {
	const {
		conversations,
		selectedId,
		loading: conversationsLoading,
		create,
		select,
		remove,
		refresh: refreshConversations,
	} = useConversations();

	const {
		messages,
		loading: messagesLoading,
		error: messagesError,
		streaming,
		streamingContent,
		send,
	} = useMessages(selectedId);

	const {
		documents,
		openTabs,
		openTabIds,
		selectedDocument,
		selectDocument,
		openTab,
		closeTab,
		reorderTabs,
		deleteDocument,
		upload,
	} = useDocuments(selectedId);

	// Currently showing in the rename dialog (null = no dialog)
	const [pendingUpload, setPendingUpload] = useState<File | null>(null);
	// Sequential upload queue (ref-based — avoids re-render loops)
	const queueRef = useRef<File[]>([]);
	const processingRef = useRef(false);
	const batchNamesRef = useRef<Set<string>>(new Set());

	const [draggingOver, setDraggingOver] = useState(false);
	const dragCounterRef = useRef(0);
	const viewerRef = useRef<DocumentViewerHandle>(null);
	// Files waiting to be uploaded after a conversation is created
	const pendingDropFilesRef = useRef<File[]>([]);

	const handleReferenceClick = useCallback(
		(filename: string, page: number, quote?: string) => {
			const doc = documents.find(
				(d) => d.filename.toLowerCase() === filename.toLowerCase(),
			);
			if (!doc) return;
			openTab(doc.id);
			viewerRef.current?.jumpToPage(doc.id, page, quote);
		},
		[documents, openTab],
	);

	const handleSend = useCallback(
		async (content: string) => {
			await send(content);
			refreshConversations();
		},
		[send, refreshConversations],
	);

	const performUpload = useCallback(
		async (file: File) => {
			const doc = await upload(file);
			if (doc) {
				refreshConversations();
			}
		},
		[upload, refreshConversations],
	);

	// Process the queue sequentially — await each upload before starting the next.
	// If a duplicate is found, pause and show dialog; resume when dialog closes.
	const processQueue = useCallback(async () => {
		if (processingRef.current) return;
		processingRef.current = true;
		try {
			while (queueRef.current.length > 0) {
				const file = queueRef.current[0];
				if (!file) break;
				queueRef.current = queueRef.current.slice(1);

				if (batchNamesRef.current.has(file.name.toLowerCase())) {
					setPendingUpload(file);
					processingRef.current = false;
					return; // dialog handlers call processQueue() to resume
				}

				batchNamesRef.current.add(file.name.toLowerCase());
				await performUpload(file);
			}
		} catch {
			// errors handled inside performUpload
		} finally {
			processingRef.current = false;
			// Re-check: files may have been enqueued while we were uploading
			if (queueRef.current.length > 0) {
				void processQueue();
			}
		}
	}, [performUpload]);

	// Enqueue files for upload (single or multiple, from any source)
	const enqueueFiles = useCallback(
		(files: File | File[]) => {
			const arr = Array.isArray(files) ? files : [files];
			const MAX_SIZE = 25 * 1024 * 1024; // 25MB — matches backend limit
			const pdfs: File[] = [];
			for (const f of arr) {
				if (
					f.type !== "application/pdf" &&
					!f.name.toLowerCase().endsWith(".pdf")
				) {
					continue;
				}
				if (f.size > MAX_SIZE) {
					window.alert(
						`${f.name} is too large (${Math.round(f.size / 1024 / 1024)}MB). Maximum file size is 25MB.`,
					);
					continue;
				}
				pdfs.push(f);
			}
			if (pdfs.length === 0) return;
			batchNamesRef.current = new Set(
				documents.map((d) => d.filename.toLowerCase()),
			);
			queueRef.current = [...queueRef.current, ...pdfs];
			void processQueue();
		},
		[documents, processQueue],
	);

	const handleUpload = useCallback(
		(file: File) => enqueueFiles(file),
		[enqueueFiles],
	);

	// Dialog: rename and upload, then resume queue
	const handleRename = useCallback(
		(newFilename: string) => {
			if (!pendingUpload) return;
			const renamed = new File([pendingUpload], newFilename, {
				type: pendingUpload.type,
			});
			batchNamesRef.current.add(newFilename.toLowerCase());
			setPendingUpload(null);
			performUpload(renamed)
				.catch(() => {})
				.finally(() => void processQueue());
		},
		[pendingUpload, performUpload, processQueue],
	);

	// Dialog: skip this file, resume queue
	const handleCancelUpload = useCallback(() => {
		setPendingUpload(null);
		void processQueue();
	}, [processQueue]);

	const handleCreate = useCallback(async () => {
		await create();
	}, [create]);

	// When a conversation is created for a pending drop, enqueue the files
	useEffect(() => {
		if (selectedId && pendingDropFilesRef.current.length > 0) {
			const files = pendingDropFilesRef.current;
			pendingDropFilesRef.current = [];
			enqueueFiles(files);
		}
	}, [selectedId, enqueueFiles]);

	// --- Full-screen drag & drop ---
	const handleDragEnter = useCallback((e: DragEvent) => {
		e.preventDefault();
		dragCounterRef.current++;
		if (e.dataTransfer.types.includes("Files")) {
			setDraggingOver(true);
		}
	}, []);

	const handleDragLeave = useCallback((e: DragEvent) => {
		e.preventDefault();
		dragCounterRef.current--;
		if (dragCounterRef.current <= 0) {
			dragCounterRef.current = 0;
			setDraggingOver(false);
		}
	}, []);

	const handleDragOver = useCallback((e: DragEvent) => {
		e.preventDefault();
		e.dataTransfer.dropEffect = "copy";
	}, []);

	const handleDrop = useCallback(
		(e: DragEvent) => {
			e.preventDefault();
			e.stopPropagation();
			dragCounterRef.current = 0;
			setDraggingOver(false);
			const files = Array.from(e.dataTransfer.files).filter(
				(f) =>
					f.type === "application/pdf" || f.name.toLowerCase().endsWith(".pdf"),
			);
			if (files.length === 0) return;
			if (selectedId) {
				enqueueFiles(files);
			} else {
				// No conversation yet — stash files, create conversation.
				// The useEffect watching selectedId will enqueue them after React re-renders.
				pendingDropFilesRef.current = files;
				void create();
			}
		},
		[selectedId, enqueueFiles, create],
	);

	return (
		<ErrorBoundary>
			<TooltipProvider delayDuration={200}>
				<div
					className="relative flex h-screen bg-neutral-50"
					onDragEnter={handleDragEnter}
					onDragLeave={handleDragLeave}
					onDragOver={handleDragOver}
					onDrop={handleDrop}
				>
					<ChatSidebar
						conversations={conversations}
						selectedId={selectedId}
						loading={conversationsLoading}
						onSelect={select}
						onCreate={handleCreate}
						onDelete={remove}
					/>

					<ChatWindow
						messages={messages}
						loading={messagesLoading}
						error={messagesError}
						streaming={streaming}
						streamingContent={streamingContent}
						documentCount={documents.length}
						conversationId={selectedId}
						onSend={handleSend}
						onUpload={handleUpload}
						onReferenceClick={handleReferenceClick}
					/>

					<DocumentViewer
						ref={viewerRef}
						documents={documents}
						openTabs={openTabs}
						openTabIds={openTabIds}
						selectedDocument={selectedDocument}
						onSelectDocument={selectDocument}
						onCloseTab={closeTab}
						onOpenTab={openTab}
						onReorderTabs={reorderTabs}
						onDeleteDocument={deleteDocument}
						onUpload={handleUpload}
					/>

					<DuplicateUploadDialog
						open={pendingUpload !== null}
						filename={pendingUpload?.name ?? ""}
						existingFilenames={[...batchNamesRef.current]}
						onCancel={handleCancelUpload}
						onRename={handleRename}
					/>

					{/* Full-screen drop overlay */}
					{draggingOver && (
						<div className="pointer-events-none absolute inset-0 z-50 flex items-center justify-center bg-blue-50/80 backdrop-blur-sm">
							<div className="flex flex-col items-center gap-3 rounded-2xl border-2 border-dashed border-blue-400 bg-white px-16 py-12 shadow-lg">
								<svg
									className="h-12 w-12 text-blue-500"
									fill="none"
									stroke="currentColor"
									viewBox="0 0 24 24"
									aria-hidden="true"
								>
									<path
										strokeLinecap="round"
										strokeLinejoin="round"
										strokeWidth={1.5}
										d="M12 16V4m0 0l-4 4m4-4l4 4M4 14v4a2 2 0 002 2h12a2 2 0 002-2v-4"
									/>
								</svg>
								<p className="text-lg font-semibold text-blue-700">
									{selectedId
										? "Drop PDF files to upload"
										: "Drop to create a new conversation"}
								</p>
								<p className="text-sm text-blue-500">
									{selectedId
										? "Multiple files supported"
										: "A new conversation will be created automatically"}
								</p>
							</div>
						</div>
					)}
				</div>
			</TooltipProvider>
		</ErrorBoundary>
	);
}
