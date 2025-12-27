import * as vscode from 'vscode';
import * as fs from 'fs';
import * as path from 'path';

export class FileScanner {
    private defaultExtensions = ['.js', '.jsx', '.ts', '.tsx', '.html', '.css', '.json'];
    private ignorePatterns = ['node_modules', '.git', 'dist', 'build', 'out', '.next'];

    async scanWorkspace(): Promise<string[]> {
        const workspaceFolders = vscode.workspace.workspaceFolders;
        if (!workspaceFolders) {
            vscode.window.showErrorMessage('No workspace folder open');
            return [];
        }

        const files: string[] = [];
        const config = vscode.workspace.getConfiguration('codefix-pro');
        const extensions = config.get<string[]>('scanExtensions') || this.defaultExtensions;

        for (const folder of workspaceFolders) {
            await this.scanDirectory(folder.uri.fsPath, extensions, files);
        }

        return files;
    }

    private async scanDirectory(dirPath: string, extensions: string[], files: string[]): Promise<void> {
        try {
            const entries = await fs.promises.readdir(dirPath, { withFileTypes: true });

            for (const entry of entries) {
                const fullPath = path.join(dirPath, entry.name);

                // Skip ignored directories
                if (entry.isDirectory()) {
                    if (this.shouldIgnoreDirectory(entry.name)) {
                        continue;
                    }
                    await this.scanDirectory(fullPath, extensions, files);
                } else if (entry.isFile()) {
                    if (this.shouldIncludeFile(entry.name, extensions)) {
                        files.push(fullPath);
                    }
                }
            }
        } catch (error) {
            console.error(`Error scanning directory ${dirPath}:`, error);
        }
    }

    private shouldIgnoreDirectory(dirName: string): boolean {
        return this.ignorePatterns.some(pattern => 
            dirName.includes(pattern) || pattern.includes(dirName)
        );
    }

    private shouldIncludeFile(fileName: string, extensions: string[]): boolean {
        const ext = path.extname(fileName).toLowerCase();
        return extensions.includes(ext);
    }

    async scanSingleFile(uri: vscode.Uri): Promise<string> {
        try {
            const content = await vscode.workspace.fs.readFile(uri);
            return Buffer.from(content).toString('utf8');
        } catch (error) {
            console.error(`Error reading file ${uri.fsPath}:`, error);
            throw error;
        }
    }

    getFileStats(filePath: string): { size: number; modified: Date } {
        const stats = fs.statSync(filePath);
        return {
            size: stats.size,
            modified: stats.mtime
        };
    }
}