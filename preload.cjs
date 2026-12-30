const { contextBridge, ipcRenderer } = require("electron");
contextBridge.exposeInMainWorld("ordn", {
  load: () => ipcRenderer.sendSync("notes:load"),
  save: (snapshot) => ipcRenderer.sendSync("notes:save", snapshot),
  patch: (changes) => ipcRenderer.sendSync("notes:patch", changes),
  remove: (request) => ipcRenderer.invoke("notes:remove", request),
  reveal: () => ipcRenderer.invoke("notes:folder"),
  browse: (url) => ipcRenderer.invoke("notes:link", url),
  agentSettings: (next) => ipcRenderer.invoke("agent:settings", next),
  copyNoteId: (id) => ipcRenderer.invoke("agent:copy-id", id),
  onAgentRequest: (fn) => {
    const listener = (_event, id) => {
      const payload = ipcRenderer.sendSync("agent:take", id);
      if (!payload) return;
      try {
        const result = fn(payload.request, payload.scope);
        ipcRenderer.send("agent:result", id, result);
      } catch {
        ipcRenderer.send("agent:result", id, {
          error: { code: "INTERNAL", message: "Не удалось выполнить запрос к заметкам." },
        });
      }
    };
    ipcRenderer.on("agent:request", listener);
    ipcRenderer.send("agent:ready");
    return () => ipcRenderer.off("agent:request", listener);
  },
  onCommand: (fn) => {
    const listener = (_event, command) => fn(command);
    ipcRenderer.on("notes:command", listener);
    return () => {
      ipcRenderer.off("notes:command", listener);
    };
  },
});
