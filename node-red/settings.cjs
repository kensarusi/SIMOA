module.exports = {
  uiPort: process.env.PORT || 1880,
  uiHost: process.env.NODE_RED_HOST || '127.0.0.1',
  flowFile: 'flows_simoa_invernaderos.json',
  flowFilePretty: true,
  credentialSecret: false,
  editorTheme: {
    projects: { enabled: false },
  },
};
