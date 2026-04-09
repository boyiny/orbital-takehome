import { Files, Plus, X } from "lucide-react";
import { useRef, useState } from "react";
import type { Document } from "../types";
import { DocumentMenu } from "./DocumentMenu";

interface DocumentListProps {
	documents: Document[];
	openTabs: Document[];
	openTabIds: string[];
	selectedId: string | null;
	onSelect: (id: string) => void;
	onCloseTab: (id: string) => void;
	onOpenTab: (id: string) => void;
	onReorder: (fromId: string, toId: string) => void;
	onDelete: (id: string) => void;
	onUpload: (file: File) => void;
}

function stripExtension(filename: string): string {
	return filename.replace(/\.pdf$/i, "");
}

export function DocumentList({
	documents,
	openTabs,
	openTabIds,
	selectedId,
	onSelect,
	onCloseTab,
	onOpenTab,
	onReorder,
	onDelete,
	onUpload,
}: DocumentListProps) {
	const fileInputRef = useRef<HTMLInputElement>(null);
	const [menuOpen, setMenuOpen] = useState(false);
	const [draggingId, setDraggingId] = useState<string | null>(null);
	const [dragOverId, setDragOverId] = useState<string | null>(null);

	const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
		const files = e.target.files;
		if (files) {
			for (const file of files) onUpload(file);
		}
		if (fileInputRef.current) fileInputRef.current.value = "";
	};

	return (
		<div className="relative flex h-10 items-stretch border-b border-neutral-200 bg-neutral-50">
			{/* Fold button (fixed left) */}
			<button
				type="button"
				onClick={() => setMenuOpen((v) => !v)}
				className={`flex flex-shrink-0 items-center gap-1.5 border-r border-neutral-200 px-3 text-xs transition-colors ${
					menuOpen
						? "bg-white text-neutral-800"
						: "text-neutral-600 hover:bg-neutral-100 hover:text-neutral-800"
				}`}
				title="All documents"
			>
				<Files className="h-3.5 w-3.5" />
				<span className="font-medium">{documents.length}</span>
			</button>

			<DocumentMenu
				open={menuOpen}
				onClose={() => setMenuOpen(false)}
				documents={documents}
				openTabIds={openTabIds}
				selectedDocumentId={selectedId}
				onOpenTab={onOpenTab}
				onDelete={onDelete}
			/>

			{/* Tabs: shrink to fit, scroll horizontally if min-width forces overflow */}
			<div
				className="flex min-w-0 flex-1 items-stretch overflow-x-auto [&::-webkit-scrollbar]:hidden"
				style={{ scrollbarWidth: "none" }}
			>
				{openTabs.length === 0 ? (
					<div className="flex flex-1 items-center px-3 text-xs text-neutral-400">
						No tabs open — click the folder icon to reopen documents
					</div>
				) : (
					openTabs.map((doc) => {
						const isSelected = doc.id === selectedId;
						const isDragging = draggingId === doc.id;
						const isDragOver = dragOverId === doc.id && draggingId !== doc.id;
						return (
							<div
								key={doc.id}
								draggable
								onDragStart={(e) => {
									e.stopPropagation();
									setDraggingId(doc.id);
									onSelect(doc.id);
									e.dataTransfer.effectAllowed = "move";
									e.dataTransfer.setData("text/plain", doc.id);
								}}
								onDragOver={(e) => {
									e.preventDefault();
									e.stopPropagation();
									e.dataTransfer.dropEffect = "move";
									if (dragOverId !== doc.id) setDragOverId(doc.id);
								}}
								onDragLeave={(e) => {
									e.stopPropagation();
									if (
										!e.currentTarget.contains(e.relatedTarget as Node | null)
									) {
										setDragOverId((prev) => (prev === doc.id ? null : prev));
									}
								}}
								onDrop={(e) => {
									e.preventDefault();
									e.stopPropagation();
									if (draggingId && draggingId !== doc.id) {
										onReorder(draggingId, doc.id);
									}
									setDraggingId(null);
									setDragOverId(null);
								}}
								onDragEnd={(e) => {
									e.stopPropagation();
									setDraggingId(null);
									setDragOverId(null);
								}}
								className={`group relative flex min-w-[60px] flex-shrink items-center border-r border-neutral-200 transition-all duration-150 hover:flex-shrink-0 ${
									isSelected ? "bg-white" : "hover:bg-neutral-100"
								} ${isDragging ? "opacity-40" : ""} ${
									isDragOver
										? "before:absolute before:inset-y-0 before:left-0 before:w-0.5 before:bg-blue-500"
										: ""
								} ${
									draggingId
										? "[&_button]:pointer-events-none [&_span]:pointer-events-none"
										: ""
								}`}
							>
								<button
									type="button"
									onClick={() => onSelect(doc.id)}
									className={`flex min-w-0 items-center py-2 pl-3 pr-1 text-xs ${
										isSelected
											? "font-medium text-neutral-800"
											: "text-neutral-500 hover:text-neutral-800"
									}`}
									title={doc.filename}
								>
									<span className="truncate whitespace-nowrap">
										{stripExtension(doc.filename)}
									</span>
								</button>
								<button
									type="button"
									onClick={(e) => {
										e.stopPropagation();
										onCloseTab(doc.id);
									}}
									className="mr-1 flex h-5 w-5 flex-shrink-0 items-center justify-center rounded text-neutral-400 opacity-0 transition-all hover:bg-neutral-200 hover:text-neutral-700 group-hover:opacity-100"
									title="Close tab"
								>
									<X className="h-3 w-3" />
								</button>
								{isSelected && (
									<span className="absolute bottom-0 left-0 right-0 h-0.5 bg-neutral-900" />
								)}
							</div>
						);
					})
				)}

				{/* Add button — after last tab normally, sticks to right edge when scrolling */}
				<button
					type="button"
					onClick={() => fileInputRef.current?.click()}
					className="sticky right-0 flex flex-shrink-0 items-center justify-center border-l border-neutral-200 bg-neutral-50 px-3 text-neutral-500 transition-colors hover:bg-neutral-100 hover:text-neutral-800"
					title="Add document"
				>
					<Plus className="h-4 w-4" />
				</button>
			</div>

			<input
				ref={fileInputRef}
				type="file"
				accept=".pdf"
				multiple
				className="hidden"
				onChange={handleFileChange}
			/>
		</div>
	);
}
