import * as React from 'react'
import { AlertTriangle, RotateCcw } from 'lucide-react'
import { Button } from '@/components/ui/button'

interface ErrorBoundaryProps {
  children: React.ReactNode
  fallbackTitle?: string
}

interface ErrorBoundaryState {
  hasError: boolean
  message: string | null
}

export class ErrorBoundary extends React.Component<ErrorBoundaryProps, ErrorBoundaryState> {
  constructor(props: ErrorBoundaryProps) {
    super(props)
    this.state = { hasError: false, message: null }
  }

  static getDerivedStateFromError(error: unknown): ErrorBoundaryState {
    return {
      hasError: true,
      message: error instanceof Error ? error.message : 'Unexpected interface error.',
    }
  }

  private handleReset = () => {
    this.setState({ hasError: false, message: null })
  }

  override render() {
    if (this.state.hasError) {
      return (
        <div className="flex min-h-[280px] w-full flex-col items-center justify-center p-6 text-center">
          <div className="mb-3 flex h-10 w-10 items-center justify-center rounded-lg border border-border bg-surface-subtle text-muted-foreground">
            <AlertTriangle className="h-5 w-5" />
          </div>
          <h2 className="text-[15px] font-semibold tracking-[-0.015em] text-foreground">
            {this.props.fallbackTitle ?? 'Something went wrong'}
          </h2>
          <p className="mt-1.5 max-w-sm text-[13px] text-muted-foreground">
            {this.state.message ?? 'A rendering error occurred in this view.'}
          </p>
          <div className="mt-4 flex items-center gap-2">
            <Button variant="outline" size="sm" onClick={this.handleReset}>
              <RotateCcw className="h-3.5 w-3.5" />
              Try again
            </Button>
            <Button size="sm" onClick={() => window.location.reload()}>
              Reload app
            </Button>
          </div>
        </div>
      )
    }

    return this.props.children
  }
}
