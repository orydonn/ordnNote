import React, { useMemo, useState } from "react";
import { ArrowUpRight, CheckCheck } from "lucide-react";
import { DocumentIcon, useDesk } from "../ui";
import { projectTasks } from "./markdown";

export function ProjectTasks() {
  const { note, notes, go, toggleProjectTask } = useDesk();
  const [done, showDone] = useState(false);
  const { open, completed } = useMemo(() => projectTasks(notes, note), [notes, note]);
  const current = done ? completed : open;
  return (
    <div onMouseDown={(e) => e.preventDefault()}>
      <div className="project-task-tabs" role="group" aria-label="Статус задач">
        <button aria-pressed={!done} onClick={() => showDone(false)}>
          Открытые <span>{open.count}</span>
        </button>
        <button aria-pressed={done} onClick={() => showDone(true)}>
          Выполненные <span>{completed.count}</span>
        </button>
      </div>
      {current.groups.map(({ source, name: sourceName, tasks }) => (
        <div className="project-task-group" key={source.id}>
          <button
            className="row project-task-source"
            onClick={() => go(source.id)}
            title={"Открыть «" + note.group + "/" + sourceName + "»"}
          >
            <DocumentIcon note={source} size={16} />
            <span className="clip">{sourceName}</span>
            <ArrowUpRight size={14} />
          </button>
          {tasks.map((task) => {
            const name = task.text || "Без названия";
            const doing = task.status === "doing";
            return (
              <div className="project-task" key={task.key}>
                <button
                  className={doing ? "md-check in-progress" : "md-check"}
                  role="checkbox"
                  aria-checked={done}
                  aria-label={(done ? "Снять отметку" : "Завершить задачу") + " «" + name + "»"}
                  onClick={() => toggleProjectTask(task)}
                />
                <button
                  className="project-task-text"
                  title={source.kind === "kanban" ? "Открыть канбан" : "К задаче в заметке"}
                  onClick={() => go(source.id, { anchor: task.end })}
                >
                  {name}
                  {doing && <small>В работе</small>}
                </button>
              </div>
            );
          })}
        </div>
      ))}
      {!current.count && (
        <div className="project-task-empty">
          <CheckCheck size={18} />
          {done ? (
            "Выполненных задач пока нет"
          ) : completed.count ? (
            "Все задачи проекта выполнены"
          ) : (
            <span>
              Добавьте <code>- [ ]</code> в заметку или создайте карточку на канбане в этой папке или её подпапках.
            </span>
          )}
        </div>
      )}
    </div>
  );
}
