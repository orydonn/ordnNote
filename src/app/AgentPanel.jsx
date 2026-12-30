import React, { useEffect, useState } from "react";
import { Bot, Check, Copy, Folder, RotateCcw, X } from "lucide-react";
import { useDesk, Button } from "./ui";
import { folderOptions } from "./folders";

const accessModes = [
  ["off", "Выключен"],
  ["read", "Только чтение"],
  ["write", "Чтение и правки"],
];
const labels = {
  create_note: "Создание",
  append_note: "Дополнение",
  edit_note: "Правка текста",
  set_task_status: "Статус задачи",
};
const times = new Intl.DateTimeFormat("ru-RU", { hour: "2-digit", minute: "2-digit" });
export function CopyNoteId({ id }) {
  const [copied, mark] = useState(false);
  return (
    <button className="row option" onClick={async () => mark(await window.ordn.copyNoteId(id))}>
      {copied ? <Check size={16} /> : <Copy size={16} />}
      {copied ? "ID скопирован" : "Скопировать ID для агента"}
    </button>
  );
}

export function AgentPanel() {
  const { agents, prefs, hide, lookup, go } = useDesk();
  const [status, setStatus] = useState(null);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  async function configure(fields) {
    setBusy(true);
    setError("");
    try {
      const current = await window.ordn.agentSettings(fields);
      setStatus(current);
      setError(current.error ?? "");
    } catch {
      setError("Не удалось обновить настройки доступа.");
    } finally {
      setBusy(false);
    }
  }
  useEffect(() => {
    configure();
  }, []);
  const project = status?.project || "";
  const missing = project && !prefs.groups.includes(project);
  const online = status?.online && !missing;
  return (
    <section className="popover agent-panel scroll" role="dialog" aria-label="Агенты">
      <header className="row">
        <Bot size={19} />
        <h2>Агенты</h2>
        <span className="space" />
        <span className="row agent-state" data-online={!!online} role="status">
          {online ? "Доступ открыт" : !status && !error ? "Подключение…" : "Нет доступа"}
        </span>
        <Button icon={X} name="Закрыть" run={hide} size={16} />
      </header>
      <div className="row agent-mode" role="group" aria-label="Доступ агентов">
        {accessModes.map(([access, label]) => (
          <button
            key={access}
            disabled={busy || !status}
            aria-pressed={status?.access === access}
            onClick={() => configure({ access, project })}
          >
            {label}
          </button>
        ))}
      </div>
      <label className="row agent-project">
        <Folder size={16} />
        Проект
        <span className="space" />
        <select
          aria-label="Доступный проект"
          title={project || "Все проекты"}
          value={project}
          disabled={busy || !status}
          onChange={(e) => configure({ access: status.access, project: e.target.value })}
        >
          <option value="">Все проекты</option>
          {missing && (
            <option value={project} disabled>
              {project} · недоступен
            </option>
          )}
          {folderOptions(prefs.groups).map((group) => (
            <option key={group} value={group}>
              {group}
            </option>
          ))}
        </select>
      </label>
      <p>Доступ к выбранной папке распространяется на все её подпапки.</p>
      <p>
        {status?.access === "write"
          ? "Агенты видят заметки и выделенный текст, могут создавать подпапки, добавлять и править записи, менять статусы задач. Удаление файлов недоступно."
          : status?.access === "read"
            ? "Агенты могут искать и читать заметки, задачи, связи и выделенный текст в выбранных проектах."
            : "Включи доступ, чтобы работать с заметками из T3 Code или терминала."}
      </p>
      <p className="agent-local">
        Подключение через MCP и команду <code>ordn</code> доступно программам твоего пользователя на этом Mac,
        пока открыт ordnNote.
      </p>
      {(error || missing) && (
        <p role="alert">{error || "Выбери доступный проект. Исходная папка удалена или переименована."}</p>
      )}
      <div className="agent-log">
        <h3>Изменения за этот сеанс</h3>
        {!agents.activity.length && <span>Агенты пока ничего не меняли.</span>}
        {agents.activity.map((entry) => {
          const current = lookup(entry.id);
          const available = current && !prefs.archived.includes(entry.id);
          const undoable = available && entry.previous && entry.note === current;
          return (
            <div key={entry.id + ":" + entry.note.updated} className="row agent-event">
              <time>{times.format(entry.at)}</time>
              <button className="clip" disabled={!available} onClick={() => go(entry.id)}>
                {entry.name}
              </button>
              <span>{entry.undone ? "Отменено" : labels[entry.action]}</span>
              {undoable && (
                <Button
                  icon={RotateCcw}
                  size={15}
                  name={"Отменить правку «" + entry.name + "»"}
                  run={() => {
                    setError("");
                    try {
                      agents.undoAgent(entry);
                    } catch (e) {
                      setError(e.message);
                    }
                  }}
                />
              )}
            </div>
          );
        })}
      </div>
    </section>
  );
}
