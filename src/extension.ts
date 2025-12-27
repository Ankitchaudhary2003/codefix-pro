import * as vscode from 'vscode';
import { ReviewController } from './reviewController';
import { ConfigManager } from './utils/configManager';

export function activate(context: vscode.ExtensionContext) {
    console.log('CodeFix Pro extension activated');

    const configManager = new ConfigManager(context);
    const reviewController = new ReviewController(configManager);

    // Register commands
    const commands = [
        vscode.commands.registerCommand('codefix-pro.reviewProject', () => reviewController.reviewProject()),
        vscode.commands.registerCommand('codefix-pro.reviewFile', (uri) => reviewController.reviewFile(uri)),
        vscode.commands.registerCommand('codefix-pro.setApiKey', () => configManager.setApiKey()),
        vscode.commands.registerCommand('codefix-pro.showSettings', () => configManager.showSettings())
    ];

    // Add to subscriptions
    commands.forEach(command => context.subscriptions.push(command));
    context.subscriptions.push(reviewController);

    // Check API key on activation
    checkApiKey(configManager);
}

async function checkApiKey(configManager: ConfigManager): Promise<void> {
    setTimeout(async () => {
        const hasKey = await configManager.hasApiKey();
        if (!hasKey) {
            const choice = await vscode.window.showInformationMessage(
                '🔑 CodeFix Pro requires a Gemini API key to work.',
                'Set API Key Now',
                'Later'
            );
            
            if (choice === 'Set API Key Now') {
                await configManager.setApiKey();
            }
        }
    }, 3000);
}

export function deactivate() {
    console.log('CodeFix Pro extension deactivated');
}