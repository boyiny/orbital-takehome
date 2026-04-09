import { useCallback, useEffect, useState } from "react";
import * as api from "../lib/api";
import type { Document } from "../types";

export function useDocuments(conversationId: string | null) {
	const [documents, setDocuments] = useState<Document[]>([]);
	const [openTabIds, setOpenTabIds] = useState<string[]>([]);
	const [selectedDocumentId, setSelectedDocumentId] = useState<string | null>(
		null,
	);
	const [uploading, setUploading] = useState(false);
	const [error, setError] = useState<string | null>(null);

	// Only docs currently shown as tabs (preserve openTabIds order, not documents order)
	const openTabs = openTabIds
		.map((id) => documents.find((d) => d.id === id))
		.filter((d): d is Document => d !== undefined);

	// Selected doc must be among open tabs (fall back to first open tab)
	const selectedDocument =
		openTabs.find((d) => d.id === selectedDocumentId) ?? openTabs[0] ?? null;

	const refresh = useCallback(async () => {
		if (!conversationId) {
			setDocuments([]);
			setOpenTabIds([]);
			setSelectedDocumentId(null);
			return;
		}
		try {
			setError(null);
			const docs = await api.fetchDocuments(conversationId);
			setDocuments(docs);
			// Open all docs as tabs by default when entering a conversation
			setOpenTabIds(docs.map((d) => d.id));
			setSelectedDocumentId(null); // let derived selectedDocument fall back to first
		} catch (err) {
			setError(err instanceof Error ? err.message : "Failed to load documents");
		}
	}, [conversationId]);

	useEffect(() => {
		refresh();
	}, [refresh]);

	const upload = useCallback(
		async (file: File) => {
			if (!conversationId) return null;
			try {
				setUploading(true);
				setError(null);
				const doc = await api.uploadDocument(conversationId, file);
				setDocuments((prev) => [...prev, doc]);
				setOpenTabIds((prev) =>
					prev.includes(doc.id) ? prev : [...prev, doc.id],
				);
				setSelectedDocumentId(doc.id);
				return doc;
			} catch (err) {
				setError(
					err instanceof Error ? err.message : "Failed to upload document",
				);
				return null;
			} finally {
				setUploading(false);
			}
		},
		[conversationId],
	);

	const selectDocument = useCallback((id: string) => {
		setSelectedDocumentId(id);
	}, []);

	// Open an already-uploaded doc as a tab (from the document manager panel)
	const openTab = useCallback((id: string) => {
		setOpenTabIds((prev) => (prev.includes(id) ? prev : [...prev, id]));
		setSelectedDocumentId(id);
	}, []);

	// Close a tab (keeps the doc in the DB, just hides it from the tab bar)
	const closeTab = useCallback((id: string) => {
		setOpenTabIds((prev) => prev.filter((tabId) => tabId !== id));
	}, []);

	// Reorder tabs: dragging A onto B puts A in B's original position
	const reorderTabs = useCallback((fromId: string, toId: string) => {
		if (fromId === toId) return;
		setOpenTabIds((prev) => {
			const fromIdx = prev.indexOf(fromId);
			const toIdx = prev.indexOf(toId);
			if (fromIdx === -1 || toIdx === -1) return prev;
			const next = [...prev];
			const [moved] = next.splice(fromIdx, 1);
			if (moved === undefined) return prev;
			next.splice(toIdx, 0, moved);
			return next;
		});
	}, []);

	// Permanently delete a doc from the DB + disk + tabs
	const deleteDocument = useCallback(async (id: string) => {
		try {
			setError(null);
			await api.deleteDocument(id);
			setDocuments((prev) => prev.filter((d) => d.id !== id));
			setOpenTabIds((prev) => prev.filter((tabId) => tabId !== id));
		} catch (err) {
			setError(
				err instanceof Error ? err.message : "Failed to delete document",
			);
		}
	}, []);

	return {
		documents,
		openTabs,
		openTabIds,
		selectedDocumentId,
		selectedDocument,
		uploading,
		error,
		upload,
		refresh,
		selectDocument,
		openTab,
		closeTab,
		reorderTabs,
		deleteDocument,
	};
}
