import React, { useLayoutEffect, useRef, useState } from "react";
import {
  Archive,
  ArchiveRestore,
  ArrowRight,
  BookOpen,
  Check,
  Copy,
  FilePenLine,
  FileText,
  Folder,
  FolderInput,
  FolderPlus,
  SquarePen,
  Star,
  X,
} from "lucide-react";
import { nameKey, title, validGroup } from "./model";
import { Brand, Button, useDesk } from "./ui";

export function Welcome() {
  const { create, open, prefs, examples } = useDesk();
  const archived = prefs.archived.length > 0;
  return (
    <section className="welcome">
      <div>
        <Brand />
        <h1>{archived ? "Все заметки в архиве" : "Привет, Илья"}</h1>
        <p>
          {archived
            ? "Любую из них можно вернуть в свою папку."
            : "Заметки сохраняются на этом Mac в формате Markdown."}
        </p>
        <button className="row" aria-label="Создать заметку" onClick={() => create()}>
          <SquarePen size={18} /> Создать заметку <span className="space" />
          <kbd>⌘N</kbd>
        </button>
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
  const { open, star, duplicate, archive } = useDesk();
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
      <button className="row option" onClick={() => archive(id)}>
        <Archive size={16} />В архив
      </button>
    </>
  );
}

export function ContextPanel() {
  const { dialog, open, create, lookup } = useDesk();
  const panel = useRef();
  const { x, y, id, group } = dialog;
  useLayoutEffect(() => {
    const el = panel.current;
    const rect = el.offsetParent.getBoundingClientRect();
    const scale = rect.width / el.offsetParent.offsetWidth;
    const left = Math.min((x - rect.left) / scale, el.offsetParent.offsetWidth - el.offsetWidth - 8);
    const top = Math.min((y - rect.top) / scale, el.offsetParent.offsetHeight - el.offsetHeight - 8);
    el.style.left = Math.max(8, left) + "px";
    el.style.top = Math.max(8, top) + "px";
  }, [x, y]);
  return (
    <section
      className="popover options context"
      ref={panel}
      role="dialog"
      aria-label={id ? title(lookup(id)) : group}
    >
      {id ? (
        <NoteActions item={lookup(id)} context />
      ) : (
        <>
          <button className="row option" onClick={() => create("", group)}>
            <SquarePen size={16} />
            Новая заметка
          </button>
          <button className="row option" onClick={() => open({ type: "renameGroup", group })}>
            <FilePenLine size={16} />
            Переименовать папку…
          </button>
        </>
      )}
    </section>
  );
}

export function LibraryList() {
  const { prefs, dialog, lookup, hide, go, open, move } = useDesk();
  const archive = dialog.type === "archive";
  const label = archive ? "Архив" : "Переместить в папку";
  const current = !archive && lookup(dialog.id);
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
              <button
                key={n.id}
                className="row option"
                aria-label={"Восстановить «" + title(n) + "»"}
                onClick={() => go(n.id, { restore: true })}
              >
                <FileText size={16} />
                <span className="clip">{title(n)}</span>
                <span className="space" />
                <small className="clip">{n.group}</small>
                <ArchiveRestore size={16} />
              </button>
            ))
          : prefs.groups.map((group) => (
              <button
                key={group}
                className="row option"
                disabled={group === current.group}
                onClick={() => move(current.id, group)}
              >
                <Folder size={16} />
                <span className="clip">{group}</span>
                {group === current.group && (
                  <>
                    <span className="space" />
                    <Check size={16} />
                  </>
                )}
              </button>
            ))}
      </div>
      {archive ? (
        <p>Нажми на заметку, чтобы восстановить её.</p>
      ) : (
        <button className="row option add" onClick={() => open({ type: "moveNew", id: current.id })}>
          <FolderPlus size={16} />В новую папку…
        </button>
      )}
    </section>
  );
}

const descriptions = {
  folder: ["Новая папка с заметкой", "Создать"],
  newLink: ["Создать связанную заметку?", "Создать"],
  rename: ["Переименовать заметку", "Переименовать"],
  renameGroup: ["Переименовать папку", "Переименовать"],
  moveNew: ["Переместить в новую папку", "Переместить"],
};
export function NameDialog() {
  const { prefs, dialog, create, hide, move, rename, renameGroup, lookup } = useDesk();
  const { type, id, group } = dialog;
  const [heading, action] = descriptions[type];
  const initial = type === "rename" ? title(lookup(id)) : group || dialog.target || "";
  const [name, edit] = useState(initial);
  const trimmed = name.trim();
  const folder = ["folder", "renameGroup", "moveNew"].includes(type);
  const conflict = folder && prefs.groups.some((f) => f !== group && nameKey(f) === nameKey(trimmed));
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
        if (type === "folder") create("", trimmed);
        else if (type === "moveNew") move(id, trimmed);
        else if (type === "rename") rename(id, trimmed);
        else if (type === "renameGroup") renameGroup(group, trimmed);
        else create(trimmed);
      }}
    >
      <strong>{heading}</strong>
      <input
        autoFocus
        onFocus={(e) => e.target.select()}
        placeholder={folder ? "Название папки" : "Название заметки"}
        aria-label="Название"
        value={name}
        onChange={(e) => edit(e.target.value)}
      />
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
