import * as vscode from 'vscode';

export class UIHelper {
    static createStatusBarItem(): vscode.StatusBarItem {
        const item = vscode.window.createStatusBarItem(
            vscode.StatusBarAlignment.Right,
            100
        );
        item.text = "$(check) CodeFix";
        item.tooltip = "CodeFix Pro - AI Code Reviewer";
        item.command = 'codefix-pro.reviewProject';
        return item;
    }

    static async showApiKeyInput(currentKey?: string): Promise<string | undefined> {
        return await vscode.window.showInputBox({
            title: 'Set Gemini API Key',
            placeHolder: 'Enter your Google Gemini API key',
            value: currentKey || '',
            password: true,
            ignoreFocusOut: true,
            prompt: 'Get your API key from: https://makersuite.google.com/app/apikey\n\nYour key is stored locally in VS Code settings.'
        });
    }

    static async showConfirmation(message: string, options?: {
        modal?: boolean;
        detail?: string;
    }): Promise<boolean> {
        const result = await vscode.window.showWarningMessage(
            message,
            { modal: options?.modal || false, detail: options?.detail },
            'Yes',
            'No'
        );
        return result === 'Yes';
    }

    static createOutputChannel(): vscode.OutputChannel {
        return vscode.window.createOutputChannel('CodeFix Pro');
    }

    static showProgress(title: string, task: (progress: vscode.Progress<{ message?: string; increment?: number }>) => Thenable<void>): Thenable<void> {
        return vscode.window.withProgress({
            location: vscode.ProgressLocation.Notification,
            title: title,
            cancellable: true
        }, task);
    }

    static createWebviewPanel(title: string, htmlContent: string): vscode.WebviewPanel {
        const panel = vscode.window.createWebviewPanel(
            'codefixView',
            title,
            vscode.ViewColumn.One,
            {
                enableScripts: true,
                retainContextWhenHidden: true
            }
        );

        panel.webview.html = this.getBaseHtml(htmlContent);
        return panel;
    }

    private static getBaseHtml(content: string): string {
        return `
        <!DOCTYPE html>
        <html lang="en">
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
                .card {
                    background: var(--vscode-editor-inactiveSelectionBackground);
                    border-radius: 6px;
                    padding: 15px;
                    margin: 10px 0;
                    border-left: 4px solid var(--vscode-textLink-foreground);
                }
                .success { border-left-color: #4CAF50; }
                .warning { border-left-color: #FF9800; }
                .error { border-left-color: #F44336; }
                .info { border-left-color: #2196F3; }
                .stats-grid {
                    display: grid;
                    grid-template-columns: repeat(auto-fit, minmax(200px, 1fr));
                    gap: 15px;
                    margin: 20px 0;
                }
                .stat-card {
                    background: var(--vscode-editorWidget-background);
                    padding: 15px;
                    border-radius: 5px;
                    text-align: center;
                }
                .stat-value {
                    font-size: 28px;
                    font-weight: bold;
                    margin: 10px 0;
                }
                .issue-item {
                    padding: 10px;
                    margin: 5px 0;
                    border-radius: 4px;
                    background: var(--vscode-editor-lineHighlightBackground);
                }
                button {
                    background: var(--vscode-button-background);
                    color: var(--vscode-button-foreground);
                    border: none;
                    padding: 8px 16px;
                    border-radius: 4px;
                    cursor: pointer;
                    margin: 5px;
                }
                button:hover {
                    background: var(--vscode-button-hoverBackground);
                }
                pre {
                    background: var(--vscode-textCodeBlock-background);
                    padding: 10px;
                    border-radius: 4px;
                    overflow: auto;
                }
            </style>
        </head>
        <body>
            ${content}
        </body>
        </html>`;
    }

    static async showQuickPick<T extends vscode.QuickPickItem>(items: T[], options?: {
        title?: string;
        placeHolder?: string;
        canPickMany?: boolean;
    }): Promise<T | T[] | undefined> {
        return await vscode.window.showQuickPick(items, {
            title: options?.title,
            placeHolder: options?.placeHolder,
            canPickMany: options?.canPickMany || false
        });
    }
}