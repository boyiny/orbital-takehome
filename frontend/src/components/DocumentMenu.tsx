import { FileText, Trash2 } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import type { Document } from "../types";
import { Button } from "./ui/button";
import {
	Dialog,
	DialogContent,
	DialogDescription,
	DialogHeader,
	DialogTitle,
} from "./ui/dialog";

interface DocumentMenuProps {
	open: boolean;
	onClose: () => void;
	documents: Document[];
	openTabIds: string[];
	selectedDocumentId: string | null;
	onOpenTab: (id: string) => void;
	onDelete: (id: string) => void;
}

function stripExtension(filename: string): string {
	return filename.replace(/\.pdf$/i, "");
}

export function DocumentMenu({
	open,
	onClose,
	documents,
	openTabIds,
	selectedDocumentId,
	onOpenTab,
	onDelete,
}: DocumentMenuProps) {
	const [confirmDeleteDoc, setConfirmDeleteDoc] = useState<Document | null>(
		null,
	);
	const panelRef = useRef<HTMLDivElement>(null);

	// Close panel on click outside (but ignore clicks inside Radix Dialog portal)
	useEffect(() => {
		if (!open) return;
		const handleClickOutside = (e: MouseEvent) => {
			const target = e.target as Node;
			if (panelRef.current && !panelRef.current.contains(target)) {
				// Don't close the menu if the click is inside a Radix Dialog
				const dialogRoot = (e.target as HTMLElement).closest(
					"[role='dialog'], [data-radix-dialog-overlay], [data-radix-focus-guard]",
				);
				if (dialogRoot) return;
				onClose();
			}
		};
		const timer = setTimeout(() => {
			document.addEventListener("mousedown", handleClickOutside);
		}, 0);
		return () => {
			clearTimeout(timer);
			document.removeEventListener("mousedown", handleClickOutside);
		};
	}, [open, onClose]);

	const handleConfirmDelete = () => {
		if (confirmDeleteDoc) {
			onDelete(confirmDeleteDoc.id);
			setConfirmDeleteDoc(null);
		}
	};

	return (
		<>
			{open && (
				<div
					ref={panelRef}
					className="absolute left-0 top-full z-30 mt-1 w-72 rounded-lg border border-neutral-200 bg-white shadow-lg"
				>
					<div className="flex items-center justify-between border-b border-neutral-100 px-3 py-2">
						<span className="text-xs font-semibold text-neutral-700">
							All Documents ({documents.length})
						</span>
					</div>
					<div className="max-h-[320px] overflow-y-auto py-1">
						{documents.length === 0 ? (
							<p className="px-3 py-4 text-center text-xs text-neutral-400">
								No documents uploaded
							</p>
						) : (
							documents.map((doc) => {
								const isOpen = openTabIds.includes(doc.id);
								const isSelected = doc.id === selectedDocumentId;
								return (
									<div
										key={doc.id}
										className={`group flex items-center gap-2 px-3 py-2 transition-colors hover:bg-neutral-50 ${
											isSelected ? "bg-neutral-50" : ""
										}`}
									>
										<button
											type="button"
											className="flex min-w-0 flex-1 items-center gap-2 text-left"
											onClick={() => {
												onOpenTab(doc.id);
												onClose();
											}}
											title={
												isOpen
													? `Focus ${doc.filename}`
													: `Open ${doc.filename}`
											}
										>
											<FileText
												className={`h-3.5 w-3.5 flex-shrink-0 ${
													isOpen ? "text-neutral-600" : "text-neutral-300"
												}`}
											/>
											<div className="min-w-0 flex-1">
												<p className="truncate text-xs font-medium text-neutral-800">
													{stripExtension(doc.filename)}
												</p>
												<p className="text-[11px] text-neutral-400">
													{doc.page_count} page
													{doc.page_count !== 1 ? "s" : ""}
													{!isOpen && " · closed"}
												</p>
											</div>
										</button>
										<button
											type="button"
											className="flex-shrink-0 rounded p-1 text-neutral-400 opacity-0 transition-all hover:bg-red-50 hover:text-red-600 group-hover:opacity-100"
											onClick={(e) => {
												e.stopPropagation();
												setConfirmDeleteDoc(doc);
											}}
											title="Delete document"
										>
											<Trash2 className="h-3.5 w-3.5" />
										</button>
									</div>
								);
							})
						)}
					</div>
				</div>
			)}

			{/* Delete confirmation dialog (renders independently of menu open state) */}
			<Dialog
				open={confirmDeleteDoc !== null}
				onOpenChange={(isOpen) => {
					if (!isOpen) setConfirmDeleteDoc(null);
				}}
			>
				<DialogContent className="max-w-md">
					<DialogHeader>
						<DialogTitle>Delete document?</DialogTitle>
						<DialogDescription>
							This will permanently delete{" "}
							<span className="font-medium text-neutral-800">
								{confirmDeleteDoc?.filename}
							</span>
							. The AI will no longer be able to reference it in this
							conversation. This action cannot be undone.
						</DialogDescription>
					</DialogHeader>
					<div className="mt-2 flex justify-end gap-2">
						<Button variant="ghost" onClick={() => setConfirmDeleteDoc(null)}>
							Cancel
						</Button>
						<Button variant="destructive" onClick={handleConfirmDelete}>
							Delete
						</Button>
					</div>
				</DialogContent>
			</Dialog>
		</>
	);
}
