import * as vscode from 'vscode';

export class Logger {
    private static outputChannel: vscode.OutputChannel;
    private static logLevel: 'debug' | 'info' | 'warn' | 'error' = 'info';

    static initialize() {
        if (!this.outputChannel) {
            this.outputChannel = vscode.window.createOutputChannel('CodeFix Pro Debug');
        }
    }

    static setLogLevel(level: 'debug' | 'info' | 'warn' | 'error') {
        this.logLevel = level;
    }

    static debug(message: string, ...args: any[]) {
        if (this.shouldLog('debug')) {
            this.log('DEBUG', message, args);
        }
    }

    static info(message: string, ...args: any[]) {
        if (this.shouldLog('info')) {
            this.log('INFO', message, args);
        }
    }

    static warn(message: string, ...args: any[]) {
        if (this.shouldLog('warn')) {
            this.log('WARN', message, args);
        }
    }

    static error(message: string, ...args: any[]) {
        if (this.shouldLog('error')) {
            this.log('ERROR', message, args);
        }
    }

    private static shouldLog(level: string): boolean {
        const levels = ['debug', 'info', 'warn', 'error'];
        return levels.indexOf(level) >= levels.indexOf(this.logLevel);
    }

    private static log(level: string, message: string, args: any[]) {
        const timestamp = new Date().toISOString();
        let logMessage = `[${timestamp}] [${level}] ${message}`;
        
        if (args.length > 0) {
            logMessage += ` ${args.map(arg => 
                typeof arg === 'object' ? JSON.stringify(arg, null, 2) : String(arg)
            ).join(' ')}`;
        }

        console.log(logMessage);
        
        if (this.outputChannel) {
            this.outputChannel.appendLine(logMessage);
        }
    }

    static show() {
        if (this.outputChannel) {
            this.outputChannel.show();
        }
    }

    static dispose() {
        if (this.outputChannel) {
            this.outputChannel.dispose();
        }
    }
}