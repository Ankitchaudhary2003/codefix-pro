import * as vscode from 'vscode';

export class ConfigManager {
    constructor(private _context: vscode.ExtensionContext) {} // ✅ FIX: underscore added

    getApiKey(): string {
        return this.getConfig().get<string>('apiKey') || '';
    }

    getModel(): string {
        return this.getConfig().get<string>('model') || 'gemini-2.5-flash';
    }

    shouldAutoFix(): boolean {
        return this.getConfig().get<boolean>('autoFix') ?? true;
    }

    getScanExtensions(): string[] {
        return this.getConfig().get<string[]>('scanExtensions') || 
               ['.js', '.jsx', '.ts', '.tsx', '.html', '.css'];
    }

    async hasApiKey(): Promise<boolean> {
        const key = this.getApiKey();
        return key.trim().length > 0;
    }

    async setApiKey(): Promise<void> {
        const currentKey = this.getApiKey();
        
        const key = await vscode.window.showInputBox({
            title: 'Set Gemini API Key',
            placeHolder: 'Enter your Google Gemini API key',
            value: currentKey || '',
            password: true,
            ignoreFocusOut: true,
            prompt: 'Get your API key from: https://makersuite.google.com/app/apikey\n\nYour key is stored locally in VS Code settings.'
        });

        // ✅ FIX: TypeScript strict mode के लिए proper null check
        if (key === undefined) {
            // User cancelled the input
            return;
        }

        await this.getConfig().update('apiKey', key, vscode.ConfigurationTarget.Global);
        
        if (key.trim()) {
            vscode.window.showInformationMessage('✅ API key saved successfully!');
        } else {
            vscode.window.showWarningMessage('⚠️ API key cleared');
        }
    }

    async showSettings(): Promise<void> {
        await vscode.commands.executeCommand('workbench.action.openSettings', 'codefix-pro');
    }

    private getConfig(): vscode.WorkspaceConfiguration {
        return vscode.workspace.getConfiguration('codefix-pro');
    }

    async validateApiKey(): Promise<{ valid: boolean; message?: string }> {
        const key = this.getApiKey();
        
        if (!key.trim()) {
            return { valid: false, message: 'API key is empty' };
        }

        // Simple validation pattern for Gemini API keys
        const apiKeyPattern = /^AIza[0-9A-Za-z-_]{35}$/;
        const isValid = apiKeyPattern.test(key);
        
        return {
            valid: isValid,
            message: isValid ? undefined : 'Invalid API key format'
        };
    }

    // ✅ Optional: Context का future use के लिए getter add करें
    get context(): vscode.ExtensionContext {
        return this._context;
    }
}