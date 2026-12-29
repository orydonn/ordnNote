const fs = require("node:fs");
const path = require("node:path");
const { isUtf8 } = require("node:buffer");

const indexName = ".ordnnote.json";
const stat = (file) => fs.lstatSync(file, { throwIfNoEntry: false });
const key = (file) => file.normalize("NFC").toLowerCase();
const fileKey = (group, file) => key(path.join(group, file));
const object = (value) => value && typeof value === "object" && !Array.isArray(value);

function check(ok, message = "Некорректные данные хранилища заметок") {
  if (!ok) throw new Error(message);
}

function safeName(name) {
  return (
    typeof name === "string" &&
    name.isWellFormed() &&
    name.trim() &&
    !/^[.]|[\\/:\x00-\x1f]/.test(name) &&
    Buffer.byteLength(name) <= 220
  );
}

function title(text) {
  const heading = text.match(/\S[^\r\n]*/)?.[0] || "";
  const clean = heading
    .replace(/[ \t]<!-- ordn:doing -->(?=[ \t]*$)/, "")
    .replace(/^#{1,6}(?:\s+|$)/, "")
    .replace(/[\\/:\x00-\x1f]/g, " ")
    .replace(/\s+/g, " ")
    .replace(/^[. ]+|[. ]+$/g, "");
  // Leave room for a numeric suffix even for long, multibyte headings.
  let name = "";
  for (const char of clean) {
    if (Buffer.byteLength(name + char) > 180) break;
    name += char;
  }
  return name.trim() || "Без названия";
}

function readBytes(file) {
  const info = stat(file);
  if (!info) return null;
  check(info.isFile(), "Небезопасный путь к файлу заметок");
  const fd = fs.openSync(file, fs.constants.O_RDONLY | fs.constants.O_NOFOLLOW);
  try {
    const bytes = fs.readFileSync(fd);
    check(isUtf8(bytes), "Файл заметки должен быть в UTF-8");
    return bytes;
  } finally {
    fs.closeSync(fd);
  }
}
const read = (file) => readBytes(file)?.toString("utf8") ?? null;

function validate(data, mode) {
  check(object(data) && Array.isArray(data.notes));
  check(object(data.prefs) || (mode === "patch" && data.prefs === undefined));
  const rows = new Map(),
    paths = new Set();
  for (const row of data.notes) {
    check(object(row));
    const { id, group, updated, star, text, file } = row;
    check(typeof id === "string" && /^[a-z0-9-]{1,60}$/.test(id) && !rows.has(id));
    rows.set(id, row);
    check(safeName(group), "Некорректное имя папки заметок");
    check(typeof star === "boolean" && Number.isSafeInteger(updated) && updated >= 0);
    if (mode === "disk") {
      check(safeName(file) && file.endsWith(".md"));
      const location = fileKey(group, file);
      check(!paths.has(location));
      paths.add(location);
    } else {
      check(typeof text === "string" && text.isWellFormed());
    }
  }
  return rows;
}

function createVault(rootDir) {
  const root = path.resolve(rootDir);
  fs.mkdirSync(root, { recursive: true, mode: 0o700 });
  const initial = stat(root);
  check(initial.isDirectory(), "Небезопасная папка хранилища");
  const index = path.join(root, indexName);
  let snapshot;

  function verifyRoot() {
    const now = stat(root);
    check(
      now?.isDirectory() && now.ino === initial.ino && now.dev === initial.dev,
      "Папка хранилища изменилась",
    );
  }
  function verifyIndex() {
    const bytes = readBytes(index);
    check(
      snapshot.raw === null ? bytes === null : bytes?.equals(snapshot.raw),
      "Список заметок изменился в другом окне",
    );
  }
  function directory(group, create = false) {
    verifyRoot();
    const dir = path.join(root, group);
    if (create && !stat(dir)) fs.mkdirSync(dir, { mode: 0o700 });
    check(stat(dir)?.isDirectory(), "Папка заметок отсутствует или заменена ссылкой");
    return dir;
  }
  function location(row) {
    return path.join(directory(row.group), row.file);
  }
  function load() {
    verifyRoot();
    const raw = readBytes(index);
    const data = raw === null ? { notes: [], prefs: {} } : JSON.parse(raw.toString("utf8"));
    validate(data, "disk");
    const entries = new Map();
    const notes = data.notes.map(({ id, group, file, star, updated }) => {
      const text = read(location({ group, file }));
      check(text !== null, "Не найдена заметка " + file);
      entries.set(id, { group, file, text, star, updated });
      return { id, group, star, updated, text };
    });
    snapshot = { raw, entries, prefs: structuredClone(data.prefs) };
    return { notes, prefs: data.prefs };
  }

  function commit(data, mode) {
    const changes = validate(data, mode);
    if (!snapshot) load();
    const previous = snapshot.entries;
    const order = mode === "save" ? [...changes.keys()] : data.order;
    if (order === undefined) {
      for (const id of changes.keys()) check(previous.has(id), "Для новой заметки нужен полный порядок");
    } else {
      check(Array.isArray(order));
      const missing = new Set([...previous.keys(), ...changes.keys()]);
      for (const id of order) check(missing.delete(id), "Неизвестный или повторный ID заметки");
      check(!missing.size, "В списке отсутствует заметка");
    }
    // Keep only the JSON value that will go to disk, isolated from caller mutations.
    const prefs = data.prefs === undefined ? snapshot.prefs : JSON.parse(JSON.stringify(data.prefs));
    check(object(prefs));
    verifyRoot();
    verifyIndex();
    const next = new Map(),
      writes = [],
      retired = [];
    let reserved;
    const groups = new Map();
    const notes = Array.from(order ?? previous.keys(), (id) => {
      const old = previous.get(id);
      const change = changes.get(id);
      const { group, text, star, updated } = change ?? old;
      if (mode === "patch" && change && old) {
        check(updated >= old.updated, "Устаревшая версия заметки: " + old.file);
      }
      if (!groups.has(group)) groups.set(group, directory(group, true));
      const dir = groups.get(group);
      let file = old?.file;
      const write = !old || old.group !== group || old.text !== text;
      if (old && (write || (mode === "patch" && change))) {
        check(read(location(old)) === old.text, "Заметка изменена вне приложения: " + old.file);
      }
      if (write) {
        const base = title(text);
        if (!old || old.group !== group || (title(old.text) !== base && key(file) !== key(base + ".md"))) {
          // Reserve all original paths, including notes that come later in the new order.
          reserved ??= new Set(Array.from(previous.values(), (row) => fileKey(row.group, row.file)));
          file = base + ".md";
          for (let n = 2; reserved.has(fileKey(group, file)) || stat(path.join(dir, file)); n++) {
            file = base + " (" + n + ").md";
          }
          reserved.add(fileKey(group, file));
        }
        const moved = old && (old.group !== group || old.file !== file);
        if (moved) retired.push(old);
        writes.push({ id, group, file, text, replace: old && !moved });
      }
      next.set(id, change ? { group, file, text, star, updated } : old);
      return { id, group, file, star, updated };
    });
    const raw = Buffer.from(JSON.stringify({ notes, prefs }));
    if (!writes.length && snapshot.raw?.equals(raw)) return;

    // Stage on the same volume. New names are claimed exclusively, never overwritten.
    const stage = fs.mkdtempSync(path.join(root, ".save-"));
    const stagedIndex = path.join(stage, indexName);
    const options = { flag: "wx", mode: 0o600, flush: true };
    const published = [];
    let rollbackError;
    try {
      fs.writeFileSync(stagedIndex, raw, options);
      for (const row of writes) fs.writeFileSync(path.join(stage, row.id), row.text, options);
      verifyIndex();
      for (const row of writes) {
        const from = path.join(stage, row.id),
          to = location(row);
        if (row.replace) {
          fs.linkSync(to, from + ".old");
          check(
            read(from + ".old") === previous.get(row.id).text,
            "Заметка изменена вне приложения: " + row.file,
          );
          fs.renameSync(from, to);
        } else {
          fs.linkSync(from, to);
        }
        published.push(row);
      }
      verifyRoot();
      for (const old of retired) {
        check(read(location(old)) === old.text, "Заметка изменена вне приложения: " + old.file);
      }
      verifyIndex();
      if (snapshot.raw === null) fs.linkSync(stagedIndex, index);
      else fs.renameSync(stagedIndex, index);
      snapshot = { raw, entries: next, prefs };
    } catch (error) {
      for (const row of published) {
        try {
          const file = location(row);
          check(read(file) === row.text, "Заметка изменена вне приложения: " + row.file);
          if (row.replace) fs.renameSync(path.join(stage, row.id + ".old"), file);
          else fs.unlinkSync(file);
        } catch (failure) {
          // Finish restoring other files and retain the original bytes for recovery.
          rollbackError ??= failure;
        }
      }
      if (rollbackError) {
        throw new Error(
          `${error.message}. Не удалось отменить изменения: ${rollbackError.message}. Резервные копии: ${stage}`,
          { cause: error },
        );
      }
      throw error;
    } finally {
      if (!rollbackError) fs.rmSync(stage, { recursive: true, force: true });
    }
    // Only retire an old name after the new file and index have both committed.
    for (const old of retired) {
      const file = location(old);
      if (read(file) === old.text) fs.unlinkSync(file);
    }
  }
  return { load, save: (data) => commit(data, "save"), patch: (data) => commit(data, "patch") };
}
module.exports = { createVault };
