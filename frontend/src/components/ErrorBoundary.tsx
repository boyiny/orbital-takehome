import { Component, type ReactNode } from "react";

interface Props {
	children: ReactNode;
	fallback?: ReactNode;
}

interface State {
	hasError: boolean;
}

export class ErrorBoundary extends Component<Props, State> {
	constructor(props: Props) {
		super(props);
		this.state = { hasError: false };
	}

	static getDerivedStateFromError(): State {
		return { hasError: true };
	}

	componentDidCatch(error: Error) {
		console.error("ErrorBoundary caught:", error);
	}

	render() {
		if (this.state.hasError) {
			return (
				this.props.fallback ?? (
					<div className="flex h-full items-center justify-center p-4 text-center">
						<div>
							<p className="text-sm font-medium text-neutral-700">
								Something went wrong
							</p>
							<button
								type="button"
								className="mt-2 text-xs text-blue-600 underline"
								onClick={() => this.setState({ hasError: false })}
							>
								Try again
							</button>
						</div>
					</div>
				)
			);
		}
		return this.props.children;
	}
}
