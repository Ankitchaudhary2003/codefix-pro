export interface CodeIssue {
    type: 'security' | 'bug' | 'quality' | 'performance' | 'style';
    severity: 'high' | 'medium' | 'low';
    line: number;
    column?: number;
    message: string;
    suggestion: string;
    originalCode?: string;  // ✅ ADDED: For exact code replacement
    codeSnippet?: string;
    filePath: string;
}

export interface ReviewResult {
    filePath: string;
    issues: CodeIssue[];
    originalContent: string;
    fixedContent?: string;
    fixApplied: boolean;
}

export interface ReviewSummary {
    totalFiles: number;
    filesReviewed: number;
    filesFixed: number;
    totalIssues: number;
    issuesByType: {
        security: number;
        bug: number;
        quality: number;
        performance: number;
        style: number;
    };
    processingTime: number;
    timestamp: Date;
}

export interface GeminiResponse {
    text: string;
    safetyRatings?: any[];
    citationMetadata?: any;
    usageMetadata?: {
        promptTokenCount: number;
        candidatesTokenCount: number;
        totalTokenCount: number;
    };
}

export type ProgressCallback = (message: string, increment?: number) => void;
export type FileProcessedCallback = (filePath: string, issues: CodeIssue[]) => void;