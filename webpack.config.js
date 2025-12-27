// webpack.config.js
const path = require('path');

/** @type {import('webpack').Configuration} */
module.exports = {
  mode: 'production',            // 'development' bhi use kar sakte ho
  target: 'node',                // ✅ VS Code extensions = node

  entry: './src/extension.ts',

  output: {
    path: path.resolve(__dirname, 'extension', 'out'),
    filename: 'extension.js',
    libraryTarget: 'commonjs2',
    devtoolModuleFilenameTemplate: '../[resource-path]'
  },

  devtool: 'source-map',

  // 🔥 MOST IMPORTANT PART
  externals: {
    vscode: 'commonjs vscode',

    // ✅ ESLint ko bundle mat karo
    eslint: 'commonjs eslint',

    // Optional native deps warnings avoid
    bufferutil: 'commonjs bufferutil',
    'utf-8-validate': 'commonjs utf-8-validate'
  },

  resolve: {
    extensions: ['.ts', '.js']
  },

  module: {
    rules: [
      {
        test: /\.ts$/,
        exclude: /node_modules/,
        use: {
          loader: 'ts-loader'
        }
      }
    ]
  }
};
