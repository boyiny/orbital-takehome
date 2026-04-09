import { useEffect, useState } from "react";
import { Button } from "./ui/button";
import {
	Dialog,
	DialogContent,
	DialogDescription,
	DialogHeader,
	DialogTitle,
} from "./ui/dialog";

interface DuplicateUploadDialogProps {
	open: boolean;
	filename: string;
	existingFilenames: string[];
	onCancel: () => void;
	onRename: (newFilename: string) => void;
}

function splitNameAndExt(filename: string): { name: string; ext: string } {
	const match = filename.match(/^(.*)(\.pdf)$/i);
	if (match && match[1] !== undefined && match[2] !== undefined) {
		return { name: match[1], ext: match[2] };
	}
	return { name: filename, ext: "" };
}

function suggestUniqueName(original: string, existing: string[]): string {
	const { name, ext } = splitNameAndExt(original);
	const existingSet = new Set(existing.map((f) => f.toLowerCase()));
	let i = 2;
	while (existingSet.has(`${name} (${i})${ext}`.toLowerCase())) i++;
	return `${name} (${i})${ext}`;
}

export function DuplicateUploadDialog({
	open,
	filename,
	existingFilenames,
	onCancel,
	onRename,
}: DuplicateUploadDialogProps) {
	const [value, setValue] = useState("");

	// Seed the input with a suggested unique name each time the dialog opens
	useEffect(() => {
		if (open && filename) {
			setValue(suggestUniqueName(filename, existingFilenames));
		}
	}, [open, filename, existingFilenames]);

	const { ext } = splitNameAndExt(filename);
	const trimmed = value.trim();
	const hasCorrectExt =
		ext === "" || trimmed.toLowerCase().endsWith(ext.toLowerCase());
	const isDuplicate = existingFilenames.some(
		(f) => f.toLowerCase() === trimmed.toLowerCase(),
	);
	const canSubmit = trimmed.length > 0 && hasCorrectExt && !isDuplicate;

	const handleSubmit = () => {
		if (!canSubmit) return;
		onRename(trimmed);
	};

	return (
		<Dialog
			open={open}
			onOpenChange={(isOpen) => {
				if (!isOpen) onCancel();
			}}
		>
			<DialogContent className="max-w-md">
				<DialogHeader>
					<DialogTitle>A document with this name already exists</DialogTitle>
					<DialogDescription>
						<span className="font-medium text-neutral-800">{filename}</span> is
						already uploaded to this conversation. Rename it to upload a copy,
						or cancel.
					</DialogDescription>
				</DialogHeader>
				<div className="mt-1">
					<label
						htmlFor="rename-input"
						className="mb-1.5 block text-xs font-medium text-neutral-700"
					>
						New filename
					</label>
					<input
						id="rename-input"
						type="text"
						value={value}
						onChange={(e) => setValue(e.target.value)}
						onKeyDown={(e) => {
							if (e.key === "Enter" && canSubmit) handleSubmit();
						}}
						className="w-full rounded-md border border-neutral-200 px-3 py-2 text-sm text-neutral-800 outline-none focus:border-neutral-400 focus:ring-1 focus:ring-neutral-400"
						// biome-ignore lint/a11y/noAutofocus: dialog input should focus on open
						autoFocus
					/>
					{!hasCorrectExt && ext && (
						<p className="mt-1 text-xs text-red-600">
							Filename must end with {ext}
						</p>
					)}
					{isDuplicate && (
						<p className="mt-1 text-xs text-red-600">
							That name also exists. Pick a different one.
						</p>
					)}
				</div>
				<div className="mt-2 flex justify-end gap-2">
					<Button variant="ghost" onClick={onCancel}>
						Cancel
					</Button>
					<Button onClick={handleSubmit} disabled={!canSubmit}>
						Upload as new
					</Button>
				</div>
			</DialogContent>
		</Dialog>
	);
}
