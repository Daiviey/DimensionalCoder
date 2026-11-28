const { contextBridge, ipcRenderer } = require("electron");

/**
 * Small, explicit bridge. The renderer never gets Node.js access directly;
 * it can only ask the main process to save/open files and run generated code.
 */
contextBridge.exposeInMainWorld("studio", {
  isDesktop: true,
  saveFile: (options) => ipcRenderer.invoke("studio:save-file", options),
  openFile: (options) => ipcRenderer.invoke("studio:open-file", options),
  run: (options) => ipcRenderer.invoke("studio:run", options),
  checkSyntax: (options) => ipcRenderer.invoke("studio:check-syntax", options),
  toolchains: () => ipcRenderer.invoke("studio:toolchains"),
  pythonAst: (source) => ipcRenderer.invoke("studio:parse-python", { source }),
});
