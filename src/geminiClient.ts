import { GoogleGenAI } from "@google/genai";
import * as vscode from "vscode";
import * as path from "path";
import { ConfigManager } from "./utils/configManager";
import {
  CodeIssue,
  ReviewResult,
  ReviewSummary,
  ProgressCallback,
  FileProcessedCallback
} from "./types";

export class GeminiClient {
  private ai: GoogleGenAI | null = null;
  private initialized = false;

  constructor(private configManager: ConfigManager) {}

  // ---------------- INIT ----------------
  private async initialize(): Promise<void> {
    if (this.initialized) {return;}

    const apiKey = this.configManager.getApiKey();
    if (!apiKey) {
      throw new Error(
        "API key not configured. Please set your Gemini API key first."
      );
    }

    try {
      this.ai = new GoogleGenAI({ apiKey });
      this.initialized = true;
    } catch (error) {
      const message =
        error instanceof Error ? error.message : "Unknown error";
      throw new Error(`Failed to initialize Gemini client: ${message}`);
    }
  }

  // ---------------- REVIEW MULTIPLE FILES ----------------
  async reviewFiles(
    files: string[],
    options: {
      onProgress?: ProgressCallback;
      onFileProcessed?: FileProcessedCallback;
    } = {}
  ): Promise<ReviewSummary> {
    await this.initialize();

    const startTime = Date.now();

    const summary: ReviewSummary = {
      totalFiles: files.length,
      filesReviewed: 0,
      filesFixed: 0,
      totalIssues: 0,
      issuesByType: {
        security: 0,
        bug: 0,
        quality: 0,
        performance: 0,
        style: 0
      },
      processingTime: 0,
      timestamp: new Date()
    };

    for (let i = 0; i < files.length; i++) {
      const filePath = files[i];
      const fileName = path.basename(filePath);

      options.onProgress?.(
        `Reviewing ${fileName} (${i + 1}/${files.length})`,
        ((i + 1) / files.length) * 100
      );

      try {
        const buffer = await vscode.workspace.fs.readFile(
          vscode.Uri.file(filePath)
        );
        const content = Buffer.from(buffer).toString("utf8");

        const result = await this.reviewSingleFile(filePath, content);

        summary.filesReviewed++;
        summary.totalIssues += result.issues.length;

        for (const issue of result.issues) {
          summary.issuesByType[issue.type]++;
        }

        if (result.fixApplied && result.fixedContent) {
          await vscode.workspace.fs.writeFile(
            vscode.Uri.file(filePath),
            Buffer.from(result.fixedContent, "utf8")
          );
          summary.filesFixed++;
        }

        options.onFileProcessed?.(filePath, result.issues);
      } catch (err) {
        const msg = err instanceof Error ? err.message : "Unknown error";
        vscode.window.showWarningMessage(
          `Skipped ${fileName}: ${msg}`
        );
      }
    }

    summary.processingTime = Date.now() - startTime;
    return summary;
  }

  // ---------------- REVIEW SINGLE FILE ----------------
  async reviewSingleFile(
    filePath: string,
    content: string
  ): Promise<ReviewResult> {
    await this.initialize();

    const language = this.getLanguageFromExtension(
      path.extname(filePath)
    );
    const fileName = path.basename(filePath);

    const prompt = this.createReviewPrompt(
      fileName,
      language,
      content
    );

    if (!this.ai) {
      throw new Error("Gemini client not initialized");
    }

    try {
      const response = await this.ai.models.generateContent({
        model: this.configManager.getModel(),
        contents: [{ role: "user", parts: [{ text: prompt }] }],
        config: {
          temperature: 0.1,
          topP: 0.8,
          topK: 40,
          maxOutputTokens: 4096
        }
      });

      const text = response.text ?? "";
      const issues = this.parseIssuesFromResponse(text, filePath);

      const shouldFix =
        issues.length > 0 && this.configManager.shouldAutoFix();

      let fixedContent: string | undefined;

      if (shouldFix) {
        fixedContent = this.applyFixes(content, issues);
      }

      return {
        filePath,
        issues,
        originalContent: content,
        fixedContent,
        fixApplied: Boolean(fixedContent)
      };
    } catch (error) {
      const msg =
        error instanceof Error ? error.message : "Unknown error";
      throw new Error(`Gemini API error: ${msg}`);
    }
  }

 // ---------------- PROMPT ----------------
private createReviewPrompt(
  fileName: string,
  language: string,
  content: string
): string {
  return `
You are a senior software engineer and security reviewer.

Carefully review the following ${language} source file and identify
real, actionable issues only. Do NOT report hypothetical or stylistic
issues unless they have a clear impact.

FILE NAME: ${fileName}

SOURCE CODE:
\`\`\`${language}
${content}
\`\`\`

-------------------------------
ISSUE CATEGORIES (use ONLY these):
- SECURITY      → hardcoded secrets, insecure APIs, injection, auth flaws
- BUG           → runtime errors, logic mistakes, incorrect conditions
- QUALITY       → bad practices, deprecated APIs, maintainability issues
- PERFORMANCE   → inefficient logic, memory leaks, expensive operations
- STYLE         → formatting or naming issues (only if clearly harmful)

-------------------------------
OUTPUT FORMAT (STRICT — one issue per line):

LINE_NUMBER:TYPE:SEVERITY:PROBLEM_DESCRIPTION:ORIGINAL_CODE:FIXED_CODE

Where:
- LINE_NUMBER → exact line number in the file
- TYPE        → one of SECURITY | BUG | QUALITY | PERFORMANCE | STYLE
- SEVERITY    → HIGH | MEDIUM | LOW
- PROBLEM_DESCRIPTION:
    • MUST start with "Fix "
    • Be concise and technically accurate
- ORIGINAL_CODE:
    • Only the problematic fragment (not full file)
- FIXED_CODE:
    • A safe, production-ready replacement
    • Must preserve original functionality

-------------------------------
IMPORTANT RULES:
1. Do NOT change working logic unless it is clearly wrong
2. Do NOT invent issues that are not present
3. Fix ONLY what is necessary
4. Prefer minimal, targeted fixes
5. Follow ${language} best practices
6. Output ONLY in the specified format — no explanations

Begin the review now.
`;
}


  // ---------------- PARSE ISSUES ----------------
  private parseIssuesFromResponse(
    text: string,
    filePath: string
  ): CodeIssue[] {
    const issues: CodeIssue[] = [];

    for (const line of text.split("\n")) {
      const match = line.match(
        /^(\d+):(\w+):(\w+):([^:]+):([^:]+):(.+)$/
      );
      if (!match){ continue;}

      const [, ln, type, sev, msg, orig, fix] = match;

      issues.push({
        filePath,
        line: Number(ln),
        type: type.toLowerCase() as CodeIssue["type"],
        severity: sev.toLowerCase() as CodeIssue["severity"],
        message: msg.startsWith("Fix") ? msg : `Fix ${msg}`,
        originalCode: orig,
        suggestion: fix
      });
    }

    return issues;
  }

  // ---------------- APPLY FIXES ----------------
  private applyFixes(
    original: string,
    issues: CodeIssue[]
  ): string {
    const lines = original.split("\n");

    for (const issue of [...issues].sort((a, b) => b.line - a.line)) {
      const i = issue.line - 1;
      if (!lines[i]) {continue;}

      if (
        issue.originalCode &&
        lines[i].includes(issue.originalCode)
      ) {
        lines[i] = lines[i].replace(
          issue.originalCode,
          issue.suggestion
        );
      }
    }

    return lines.join("\n");
  }

  // ---------------- UTILS ----------------
  private getLanguageFromExtension(ext: string): string {
    const map: Record<string, string> = {
      ".js": "javascript",
      ".ts": "typescript",
      ".jsx": "javascript",
      ".tsx": "typescript",
      ".json": "json",
      ".html": "html",
      ".css": "css"
    };

    return map[ext.toLowerCase()] ?? "plaintext";
  }

  dispose(): void {
    this.ai = null;
    this.initialized = false;
  }
}
