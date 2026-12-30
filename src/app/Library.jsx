import React, { useLayoutEffect, useRef, useState } from "react";
import {
  Archive,
  ArchiveRestore,
  ArrowRight,
  Bot,
  BookOpen,
  Check,
  Copy,
  FilePenLine,
  Columns3,
  ChartSpline,
  Search,
  Folder,
  FolderInput,
  FolderPlus,
  SquarePen,
  Star,
  Trash2,
  X,
} from "lucide-react";
import { groupName, inGroup, joinGroup, nameKey, parentGroup, title, validGroup } from "./model";
import { folderConflict, folderOptions } from "./folders";
import { documentKinds, projectTasksLabel } from "./documents";
import { Brand, Button, useDesk, DocumentIcon } from "./ui";
import { CopyNoteId } from "./AgentPanel";

export function Welcome() {
  const { create, open, prefs, examples, createDocument } = useDesk();
  const archived = prefs.archived.length > 0;
  return (
    <section className="welcome">
      <div>
        <Brand />
        <h1>{archived ? "Все заметки в архиве" : "Привет, Илья"}</h1>
        <p>
          {archived
            ? "Любую из них можно вернуть в свою папку."
            : "Все заметки, холсты и доски хранятся на этом Mac."}
        </p>
        <button className="row" aria-label="Создать заметку" onClick={() => create()}>
          <SquarePen size={18} /> Создать заметку <span className="space" />
          <kbd>⌘N</kbd>
        </button>
        <div className="row welcome-kinds">
          {["canvas", "kanban"].map((kind) => (
            <button key={kind} className="row" data-create={kind} onClick={() => createDocument(kind)}>
              <DocumentIcon kind={kind} size={17} />
              {documentKinds[kind]}
            </button>
          ))}
        </div>
        {archived ? (
          <button className="row" onClick={() => open({ type: "archive" })}>
            <ArchiveRestore size={18} /> Открыть архив <span className="space" />
            <ArrowRight size={16} />
          </button>
        ) : (
          <button className="row" onClick={examples} title="Добавить в приложение подборку заметок из макета">
            <BookOpen size={18} /> Открыть примеры <span className="space" />
            <ArrowRight size={16} />
          </button>
        )}
      </div>
    </section>
  );
}

export function NoteActions({ item, context = false }) {
  const { open, star, duplicate, archive, askRemoval } = useDesk();
  const { id } = item;
  return (
    <>
      {context && (
        <button className="row option" onClick={() => star(id)}>
          <Star size={16} />
          {item.star ? "Открепить" : "Закрепить"}
        </button>
      )}
      <button className="row option" onClick={() => open({ type: "rename", id })}>
        <FilePenLine size={16} />
        Переименовать…
      </button>
      <button className="row option" onClick={() => open({ type: "move", id })}>
        <FolderInput size={16} />
        Переместить в папку…
      </button>
      <button className="row option" onClick={() => duplicate(id)}>
        <Copy size={16} />
        Дублировать
      </button>
      {window.ordn?.copyNoteId && <CopyNoteId id={id} />}
      <button className="row option" onClick={() => archive(id)}>
        <Archive size={16} />В архив
      </button>
      <button className="row option danger" onClick={() => askRemoval({ id })}>
        <Trash2 size={16} />
        Удалить файл…
      </button>
    </>
  );
}

function CreateOptions({ group }) {
  const { createDocument, open, note } = useDesk();
  const parent = group ?? note?.group;
  return (
    <>
      {Object.entries(documentKinds).map(([kind, label]) => (
        <button
          key={kind}
          className="row option"
          data-create={kind}
          onClick={() => createDocument(kind, group)}
        >
          <DocumentIcon kind={kind} size={16} />
          {label}
          <span className="space" />
          {kind === "markdown" ? <kbd>⌘N</kbd> : kind === "canvas" ? <kbd>⌘3</kbd> : null}
        </button>
      ))}
      <hr />
      <button
        className="row option"
        data-create="project-tasks"
        aria-label={projectTasksLabel}
        title="Собрать задачи из заметок и канбанов проекта"
        onClick={() => createDocument("project-tasks", group)}
      >
        <DocumentIcon kind="project-tasks" size={16} />
        {projectTasksLabel}
      </button>
      {parent && (
        <button
          className="row option"
          data-create="subfolder"
          title={"Создать в папке «" + parent + "»"}
          onClick={() => open({ type: "subfolder", group: parent })}
        >
          <FolderPlus size={16} />
          Подпапка
        </button>
      )}
    </>
  );
}
export function ContextPanel() {
  const { dialog, open, lookup, showTool, askRemoval } = useDesk();
  const panel = useRef();
  const { x, y, id, group } = dialog;
  const library = dialog.type === "library",
    create = dialog.type === "new";
  useLayoutEffect(() => {
    const el = panel.current;
    const rect = el.offsetParent.getBoundingClientRect();
    const scale = rect.width / el.offsetParent.offsetWidth;
    const left = Math.min(
      x === undefined ? (el.offsetParent.offsetWidth - el.offsetWidth) / 2 : (x - rect.left) / scale,
      el.offsetParent.offsetWidth - el.offsetWidth - 8,
    );
    const top = Math.min(
      y === undefined ? 80 : (y - rect.top) / scale,
      el.offsetParent.offsetHeight - el.offsetHeight - 8,
    );
    el.style.left = Math.max(8, left) + "px";
    el.style.top = Math.max(8, top) + "px";
    if (x === undefined) el.querySelector("button")?.focus();
  }, [x, y]);
  return (
    <section
      className="popover options context"
      ref={panel}
      role="dialog"
      aria-label={library ? "Меню ordnNote" : create ? "Создать" : id ? title(lookup(id)) : group}
    >
      {library ? (
        <>
          <button className="row option" onClick={() => open({ type: "find" })}>
            <Search size={16} />
            Поиск
            <span className="space" />
            <kbd>⌘K</kbd>
          </button>
          <hr />
          <button className="row option" data-tool="tasks" onClick={() => showTool("tasks")}>
            <Columns3 size={16} />
            Все задачи
            <span className="space" />
            <kbd>⌘4</kbd>
          </button>
          <button className="row option" data-tool="plots" onClick={() => showTool("plots")}>
            <ChartSpline size={16} />
            Графики
            <span className="space" />
            <kbd>⌘5</kbd>
          </button>
          {window.ordn?.agentSettings && (
            <>
              <hr />
              <button className="row option" onClick={() => open({ type: "agents" })}>
                <Bot size={16} /> Агенты
              </button>
            </>
          )}
        </>
      ) : create ? (
        <CreateOptions group={group} />
      ) : id ? (
        <NoteActions item={lookup(id)} context />
      ) : (
        <>
          <CreateOptions group={group} />
          <hr />
          <button className="row option" onClick={() => open({ type: "renameGroup", group })}>
            <FilePenLine size={16} />
            Переименовать папку…
          </button>
          <button className="row option" onClick={() => open({ type: "moveGroup", group })}>
            <FolderInput size={16} />
            Переместить папку…
          </button>
          <button className="row option danger" onClick={() => askRemoval({ group })}>
            <Trash2 size={16} />
            {parentGroup(group) ? "Удалить папку…" : "Удалить проект…"}
          </button>
        </>
      )}
    </section>
  );
}

export function LibraryList() {
  const { prefs, dialog, lookup, hide, go, open, move, moveGroup, askRemoval } = useDesk();
  const archive = dialog.type === "archive";
  const folder = dialog.type === "moveGroup";
  const label = archive ? "Архив" : folder ? "Переместить папку" : "Переместить в папку";
  const current = dialog.id && lookup(dialog.id);
  const from = folder ? parentGroup(dialog.group) : current?.group;
  const options = archive ? [] : folderOptions(prefs.groups);
  const destinations = folder ? ["", ...options.filter((g) => !inGroup(g, dialog.group))] : options;
  const occupied = folder && new Set(prefs.groups.map(nameKey));
  return (
    <section className="popover finder library" role="dialog" aria-label={label}>
      <div className="row query">
        {archive ? <Archive size={18} /> : <FolderInput size={18} />}
        <strong>{label}</strong>
        <span className="space" />
        <Button icon={X} name="Закрыть" run={hide} />
      </div>
      <div className="results scroll">
        {archive
          ? prefs.archived.map(lookup).map((n) => (
              <div className="row archived-file" key={n.id}>
                <button
                  className="row option"
                  aria-label={"Восстановить «" + title(n) + "»"}
                  onClick={() => go(n.id, { restore: true })}
                >
                  <DocumentIcon note={n} size={16} />
                  <span className="clip">{title(n)}</span>
                  <span className="space" />
                  <small className="clip">{n.group}</small>
                  <ArchiveRestore size={16} />
                </button>
                <Button
                  cls="danger"
                  icon={Trash2}
                  size={16}
                  name={"Удалить файл «" + title(n) + "»"}
                  run={() => askRemoval({ id: n.id })}
                />
              </div>
            ))
          : destinations.map((group) => {
              const conflict =
                folder && group !== from && occupied.has(nameKey(joinGroup(group, groupName(dialog.group))));
              return (
                <button
                  key={group}
                  className="row option"
                  title={
                    conflict ? "Папка с таким названием уже есть" : group || "Сделать отдельным проектом"
                  }
                  disabled={group === from || conflict}
                  onClick={() => (folder ? moveGroup(dialog.group, group) : move(current.id, group))}
                >
                  <Folder size={16} />
                  <span className="clip">{group || "В корень проектов"}</span>
                  {conflict && <small className="clip">Имя занято</small>}
                  {group === from && (
                    <>
                      <span className="space" />
                      <Check size={16} />
                    </>
                  )}
                </button>
              );
            })}
      </div>
      {archive ? (
        <p>Нажми на заметку, чтобы восстановить её.</p>
      ) : folder ? (
        <p className="clip" title={dialog.group}>
          Папка «{dialog.group}» переместится со всем содержимым.
        </p>
      ) : (
        <button className="row option add" onClick={() => open({ type: "moveNew", id: current.id })}>
          <FolderPlus size={16} />В новую папку…
        </button>
      )}
    </section>
  );
}

function fileCount(count) {
  const form = new Intl.PluralRules("ru").select(count);
  return count + " " + ({ one: "файл", few: "файла", many: "файлов" }[form] || "файлов");
}

export function RemoveDialog() {
  const { dialog, hide, lookup, remove } = useDesk();
  const { target, ids, archivedCount, busy, error } = dialog;
  const [permanent, setPermanent] = useState(false);
  const file = target.id && lookup(target.id);
  const nested = !file && !!parentGroup(target.group);
  const name = file ? title(file) : target.group;
  const caption = file
    ? file.group
    : fileCount(ids.length) + (archivedCount ? ", из них " + archivedCount + " в архиве" : "");
  const prompt = file ? "Удалить файл?" : nested ? "Удалить папку?" : "Удалить проект?";
  return (
    <section
      className="popover removal"
      role="alertdialog"
      aria-modal="true"
      aria-labelledby="remove-title"
      aria-describedby="remove-target remove-description"
      aria-busy={!!busy}
    >
      <h2 className="row" id="remove-title">
        <Trash2 size={19} />
        {prompt}
      </h2>
      <div className="row remove-target" id="remove-target">
        {file ? <DocumentIcon note={file} size={18} /> : <Folder size={18} />}
        <div>
          <strong>{name}</strong>
          <small>{caption}</small>
        </div>
      </div>
      <p id="remove-description">
        {!window.ordn
          ? "Изменения затронут только эту демоверсию."
          : permanent
            ? file
              ? "Файл будет удалён с диска без возможности восстановления."
              : "Папка со всеми подпапками и файлами будет удалена с диска без возможности восстановления."
            : file
              ? "Файл переместится в Корзину macOS."
              : "Папка со всеми подпапками и файлами переместится в Корзину macOS."}
      </p>
      {window.ordn && (
        <label className="row permanent">
          <input
            type="checkbox"
            checked={permanent}
            disabled={busy}
            onChange={(e) => setPermanent(e.target.checked)}
          />
          Удалить безвозвратно
        </label>
      )}
      {error && (
        <p className="danger" role="alert">
          {error}
        </p>
      )}
      <div className="row remove-actions">
        <button type="button" autoFocus disabled={busy} onClick={hide}>
          Отмена
        </button>
        <button type="button" className="remove-submit" disabled={busy} onClick={() => remove(permanent)}>
          {busy ? "Удаление…" : permanent ? "Удалить навсегда" : "Удалить"}
        </button>
      </div>
    </section>
  );
}

const descriptions = {
  folder: ["Новая папка с заметкой", "Создать"],
  subfolder: ["Новая подпапка", "Создать"],
  newLink: ["Создать связанную заметку?", "Создать"],
  rename: ["Переименовать заметку", "Переименовать"],
  renameGroup: ["Переименовать папку", "Переименовать"],
  moveNew: ["Переместить в новую папку", "Переместить"],
};
export function NameDialog() {
  const { prefs, dialog, create, createDocument, createSubfolder, hide, move, rename, renameGroup, lookup } =
    useDesk();
  const { type, id, group } = dialog;
  const [heading, action] = descriptions[type];
  const initial =
    type === "rename" ? title(lookup(id)) : type === "renameGroup" ? groupName(group) : dialog.target || "";
  const parent = type === "subfolder" ? group : type === "renameGroup" ? parentGroup(group) : "";
  const [name, edit] = useState(initial);
  const [kind, selectKind] = useState("markdown");
  const trimmed = name.trim();
  const folder = ["folder", "subfolder", "renameGroup", "moveNew"].includes(type);
  const conflict =
    folder &&
    folderConflict(prefs.groups, joinGroup(parent, trimmed), type === "renameGroup" ? group : undefined);
  const invalid = folder && trimmed && !validGroup(trimmed);
  const disabled = !trimmed || conflict || invalid || (type.startsWith("rename") && trimmed === initial);
  return (
    <form
      className="popover create"
      role="dialog"
      aria-label={heading}
      onSubmit={(e) => {
        e.preventDefault();
        if (disabled) return;
        if (type === "folder") createDocument(kind, trimmed);
        else if (type === "subfolder") createSubfolder(group, trimmed);
        else if (type === "moveNew") move(id, trimmed, true);
        else if (type === "rename") rename(id, trimmed);
        else if (type === "renameGroup") renameGroup(group, trimmed);
        else create(trimmed);
      }}
    >
      <strong>{heading}</strong>
      {parent && (
        <div className="row parent-path" title={parent}>
          <Folder size={15} />
          <span className="clip">{parent}</span>
        </div>
      )}
      <input
        autoFocus
        onFocus={(e) => e.target.select()}
        placeholder={folder ? "Название папки" : "Название заметки"}
        aria-label="Название"
        value={name}
        onChange={(e) => edit(e.target.value)}
      />
      {type === "folder" && (
        <div className="row folder-kinds">
          {Object.entries(documentKinds).map(([id, label]) => (
            <button
              type="button"
              className="row"
              aria-pressed={kind === id}
              key={id}
              onClick={() => selectKind(id)}
            >
              <DocumentIcon kind={id} />
              {label}
            </button>
          ))}
        </div>
      )}
      {conflict && <small>Папка с таким названием уже есть</small>}
      {invalid && <small>Выбери другое название папки</small>}
      <div className="row">
        <span className="space" />
        <button type="button" onClick={hide}>
          Отмена
        </button>
        <button type="submit" className="primary" disabled={disabled}>
          {action}
        </button>
      </div>
    </form>
  );
}
