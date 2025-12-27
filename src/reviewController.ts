import * as vscode from 'vscode';
import { ConfigManager } from './utils/configManager';
import { FileScanner } from './fileScanner';
import { GeminiClient } from './geminiClient';
import { ReviewSummary, CodeIssue } from './types';

export class ReviewController {
    private outputChannel: vscode.OutputChannel;
    private statusBarItem: vscode.StatusBarItem;

    constructor(private configManager: ConfigManager) {
        this.outputChannel = vscode.window.createOutputChannel('CodeFix Pro');
        this.statusBarItem = vscode.window.createStatusBarItem(
            vscode.StatusBarAlignment.Right,
            100
        );
        this.statusBarItem.text = "$(check) CodeFix Pro";
        this.statusBarItem.tooltip = "Click to review code";
        this.statusBarItem.command = 'codefix-pro.reviewProject';
        this.statusBarItem.show();
    }

    async reviewProject(): Promise<void> {
        const workspaceFolders = vscode.workspace.workspaceFolders;
        if (!workspaceFolders || workspaceFolders.length === 0) {
            vscode.window.showErrorMessage('No workspace folder open');
            return;
        }

        const hasKey = await this.configManager.hasApiKey();
        if (!hasKey) {
            const setKey = await vscode.window.showErrorMessage(
                'Gemini API key not set. Please set it first.',
                'Set API Key'
            );
            if (setKey) {
                await this.configManager.setApiKey();
            }
            return;
        }

        const shouldContinue = await vscode.window.showWarningMessage(
            'This will review all files in your project. Continue?',
            { modal: true },
            'Continue'
        );

        if (shouldContinue !== 'Continue') {
            return;
        }

        try {
            await vscode.window.withProgress(
                {
                    location: vscode.ProgressLocation.Notification,
                    title: 'CodeFix Pro: Reviewing project...',
                    cancellable: true
                },
                async (progress, _token) => {
                    const scanner = new FileScanner();
                    const geminiClient = new GeminiClient(this.configManager);
                    
                    progress.report({ message: 'Scanning files...' });
                    const files = await scanner.scanWorkspace();
                    
                    this.outputChannel.clear();
                    this.outputChannel.appendLine('🚀 CodeFix Pro - Starting Code Review');
                    this.outputChannel.appendLine(`📁 Project: ${workspaceFolders[0].name}`);
                    this.outputChannel.appendLine(`📄 Files to review: ${files.length}`);
                    this.outputChannel.show();
                    
                    const report = await geminiClient.reviewFiles(files, {
                        onProgress: (message: string, increment?: number) => {
                            progress.report({ message, increment });
                        },
                        onFileProcessed: (filePath: string, fixes: CodeIssue[]) => {
                            this.outputChannel.appendLine(`\n✅ ${filePath}`);
                            if (fixes.length > 0) {
                                this.outputChannel.appendLine(`   Fixed ${fixes.length} issues`);
                            }
                        }
                    });
                    
                    await this.showSummary(report);
                }
            );
        } catch (error: unknown) {
            const errorMessage = error instanceof Error ? error.message : 'Unknown error occurred';
            vscode.window.showErrorMessage(`Review failed: ${errorMessage}`);
            this.outputChannel.appendLine(`\n❌ ERROR: ${errorMessage}`);
        }
    }

    async reviewFile(uri?: vscode.Uri): Promise<void> {
        const fileUri = uri || vscode.window.activeTextEditor?.document.uri;
        if (!fileUri) {
            vscode.window.showErrorMessage('No file selected');
            return;
        }

        const hasKey = await this.configManager.hasApiKey();
        if (!hasKey) {
            await this.configManager.setApiKey();
            return;
        }

        try {
            const geminiClient = new GeminiClient(this.configManager);
            
            const content = await vscode.workspace.fs.readFile(fileUri);
            const fileContent = Buffer.from(content).toString('utf8');
            
            this.outputChannel.clear();
            this.outputChannel.appendLine(`🔍 Reviewing: ${fileUri.fsPath}`);
            this.outputChannel.show();
            
            const result = await geminiClient.reviewSingleFile(
                fileUri.fsPath,
                fileContent
            );
            
            if (result.issues.length > 0) {
                const shouldApply = await vscode.window.showInformationMessage(
                    `Found ${result.issues.length} issues. Apply fixes?`,
                    'Apply Fixes',
                    'Preview',
                    'Cancel'
                );
                
                if (shouldApply === 'Apply Fixes') {
                    if (result.fixApplied && result.fixedContent) {
                        await vscode.workspace.fs.writeFile(
                            fileUri, 
                            Buffer.from(result.fixedContent, 'utf8')
                        );
                        this.outputChannel.appendLine('\n✅ Fixes applied successfully!');
                        vscode.window.showInformationMessage(`Fixed ${result.issues.length} issues in file`);
                    }
                } else if (shouldApply === 'Preview') {
                    await this.previewFixes(fileUri.fsPath, fileContent, result.issues);
                }
            } else {
                vscode.window.showInformationMessage('No issues found! 🎉');
            }
        } catch (error: unknown) {
            const errorMessage = error instanceof Error ? error.message : 'Unknown error occurred';
            vscode.window.showErrorMessage(`Review failed: ${errorMessage}`);
        }
    }

    private async showSummary(report: ReviewSummary): Promise<void> {
        const panel = vscode.window.createWebviewPanel(
            'codefixSummary',
            'CodeFix Pro - Review Summary',
            vscode.ViewColumn.One,
            { enableScripts: true }
        );

        panel.webview.html = this.getSummaryHtml(report);
        
        // Also show in output channel
        this.outputChannel.appendLine('\n' + this.generateSummaryText(report));
    }

    private getSummaryHtml(report: ReviewSummary): string {
        // Create sections from the report data
        const sections = [];
        
        if (report.issuesByType.security > 0) {
            sections.push({
                icon: '🔴',
                title: 'SECURITY FIXES',
                className: 'security',
                items: [`Fixed ${report.issuesByType.security} security issues`]
            });
        }
        
        if (report.issuesByType.bug > 0) {
            sections.push({
                icon: '🟠',
                title: 'BUG FIXES',
                className: 'bug',
                items: [`Fixed ${report.issuesByType.bug} bug fixes`]
            });
        }
        
        if (report.issuesByType.quality > 0) {
            sections.push({
                icon: '🟡',
                title: 'CODE QUALITY IMPROVEMENTS',
                className: 'quality',
                items: [`Made ${report.issuesByType.quality} quality improvements`]
            });
        }
        
        if (report.issuesByType.performance > 0) {
            sections.push({
                icon: '🔵',
                title: 'PERFORMANCE OPTIMIZATIONS',
                className: 'performance',
                items: [`Applied ${report.issuesByType.performance} performance optimizations`]
            });
        }
        
        if (report.issuesByType.style > 0) {
            sections.push({
                icon: '🟣',
                title: 'STYLE IMPROVEMENTS',
                className: 'style',
                items: [`Applied ${report.issuesByType.style} style improvements`]
            });
        }

        return `
        <!DOCTYPE html>
        <html>
        <head>
            <meta charset="UTF-8">
            <meta name="viewport" content="width=device-width, initial-scale=1.0">
            <style>
                body { 
                    padding: 20px; 
                    font-family: var(--vscode-font-family); 
                    color: var(--vscode-foreground);
                    background-color: var(--vscode-editor-background);
                }
                .header { 
                    color: var(--vscode-textLink-foreground); 
                    font-size: 24px; 
                    margin-bottom: 20px;
                    border-bottom: 2px solid var(--vscode-panel-border);
                    padding-bottom: 10px;
                }
                .stats { 
                    background: var(--vscode-editor-inactiveSelectionBackground); 
                    padding: 20px; 
                    border-radius: 8px; 
                    margin-bottom: 20px;
                    border-left: 4px solid var(--vscode-textLink-foreground);
                }
                .section { 
                    margin: 25px 0;
                    padding: 15px;
                    border-radius: 6px;
                    background: var(--vscode-editorWidget-background);
                }
                .issue-list { 
                    list-style: none; 
                    padding: 0; 
                    margin: 10px 0 0 0;
                }
                .issue-item { 
                    padding: 10px 15px; 
                    border-left: 4px solid; 
                    margin: 8px 0;
                    background: var(--vscode-editor-lineHighlightBackground);
                    border-radius: 4px;
                }
                .security { border-color: #f44336; }
                .bug { border-color: #ff9800; }
                .quality { border-color: #ffc107; }
                .performance { border-color: #2196f3; }
                .style { border-color: #9c27b0; }
                .success { 
                    color: #4caf50; 
                    font-weight: bold;
                    margin-top: 10px;
                }
                .stat-grid {
                    display: grid;
                    grid-template-columns: repeat(auto-fit, minmax(150px, 1fr));
                    gap: 15px;
                    margin: 15px 0;
                }
                .stat-item {
                    text-align: center;
                    padding: 15px;
                    background: var(--vscode-editor-background);
                    border-radius: 6px;
                    border: 1px solid var(--vscode-panel-border);
                }
                .stat-value {
                    font-size: 28px;
                    font-weight: bold;
                    margin: 5px 0;
                    color: var(--vscode-textLink-foreground);
                }
                .stat-label {
                    font-size: 12px;
                    text-transform: uppercase;
                    letter-spacing: 0.5px;
                    opacity: 0.8;
                }
            </style>
        </head>
        <body>
            <div class="header">📊 Code Review Complete</div>
            
            <div class="stats">
                <h3 style="margin-top: 0;">📈 Statistics</h3>
                <div class="stat-grid">
                    <div class="stat-item">
                        <div class="stat-value">${report.totalFiles}</div>
                        <div class="stat-label">Total Files</div>
                    </div>
                    <div class="stat-item">
                        <div class="stat-value">${report.filesReviewed}</div>
                        <div class="stat-label">Files Reviewed</div>
                    </div>
                    <div class="stat-item">
                        <div class="stat-value">${report.filesFixed}</div>
                        <div class="stat-label">Files Fixed</div>
                    </div>
                    <div class="stat-item">
                        <div class="stat-value">${report.totalIssues}</div>
                        <div class="stat-label">Issues Found</div>
                    </div>
                </div>
                <p class="success">✅ Review completed in ${(report.processingTime / 1000).toFixed(2)} seconds</p>
            </div>
            
            ${sections.length > 0 ? sections.map((section: any) => `
                <div class="section">
                    <h3 style="margin-top: 0;">${section.icon} ${section.title}</h3>
                    <ul class="issue-list">
                        ${section.items.map((item: string) => `
                            <li class="issue-item ${section.className}">${item}</li>
                        `).join('')}
                    </ul>
                </div>
            `).join('') : `
                <div class="section" style="text-align: center; padding: 30px;">
                    <h3>🎉 Perfect Code!</h3>
                    <p>No issues found in the reviewed files.</p>
                </div>
            `}
        </body>
        </html>`;
    }

    private generateSummaryText(report: ReviewSummary): string {
        return `📊 CODE REVIEW COMPLETE

Total Files Analyzed: ${report.totalFiles}
Files Reviewed: ${report.filesReviewed}
Files Fixed: ${report.filesFixed}
Total Issues Found: ${report.totalIssues}

Security Issues Fixed: ${report.issuesByType.security}
Bug Fixes Applied: ${report.issuesByType.bug}
Quality Improvements: ${report.issuesByType.quality}
Performance Optimizations: ${report.issuesByType.performance}
Style Improvements: ${report.issuesByType.style}

⏱️ Processing Time: ${(report.processingTime / 1000).toFixed(2)} seconds
📅 Completed: ${report.timestamp.toLocaleString()}

🎉 Review completed successfully!`;
    }

    private async previewFixes(filePath: string, original: string, fixes: CodeIssue[]): Promise<void> {
        // Create a markdown document with the fixes
        const fixDescriptions = fixes.map(fix => 
            `## ${fix.type.toUpperCase()} - Line ${fix.line}\n` +
            `**${fix.severity.toUpperCase()}** - ${fix.message}\n` +
            `**Suggestion:** ${fix.suggestion}\n` +
            `\`\`\`diff\n` +
            `- ${original.split('\n')[fix.line - 1]?.trim() || 'Original line'}\n` +
            `+ ${fix.suggestion}\n` +
            `\`\`\`\n`
        ).join('\n---\n');

        const content = `# Suggested Fixes for ${filePath}\n\n${fixDescriptions}`;
        
        const doc = await vscode.workspace.openTextDocument({
            content: content,
            language: 'markdown'
        });
        
        await vscode.window.showTextDocument(doc, { 
            preview: true,
            viewColumn: vscode.ViewColumn.Beside 
        });
    }

    dispose(): void {
        this.outputChannel.dispose();
        this.statusBarItem.dispose();
    }
}