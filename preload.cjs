const { contextBridge, ipcRenderer } = require("electron");
contextBridge.exposeInMainWorld("ordn", {
  load: () => ipcRenderer.sendSync("notes:load"),
  save: (snapshot) => ipcRenderer.sendSync("notes:save", snapshot),
  patch: (changes) => ipcRenderer.sendSync("notes:patch", changes),
  remove: (request) => ipcRenderer.invoke("notes:remove", request),
  reveal: () => ipcRenderer.invoke("notes:folder"),
  browse: (url) => ipcRenderer.invoke("notes:link", url),
  onCommand: (fn) => {
    const listener = (_event, command) => fn(command);
    ipcRenderer.on("notes:command", listener);
    return () => {
      ipcRenderer.off("notes:command", listener);
    };
  },
});
