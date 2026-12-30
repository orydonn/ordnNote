import React, { useEffect, useLayoutEffect, useRef, useState } from "react";
import { createRoot } from "react-dom/client";
import {
  Check,
  ChevronLeft,
  ChevronRight,
  Eye,
  Layers,
  Maximize2,
  Plus,
  RotateCcw,
  ScanSearch,
} from "lucide-react";
import { Window, width, height } from "./Window";

// Coordinates in the 1080 × 758 reference window. All crops are live CSS, including custom combinations.
const ideas = [
  [
    "Текст",
    "Шрифт для чтения",
    "Заголовки и абзацы набраны Inter. Номера строк и разметка остаются моноширинными.",
    [289, 105, 334],
    [268, 274, 757],
  ],
  [
    "Вкладки",
    "Лёгкие вкладки",
    "Убраны перегородки и расширения .md. Цветом выделена только активная вкладка.",
    [238, 3, 259],
    [230, 0, 850],
  ],
  [
    "Дерево",
    "Иерархия файлов",
    "Линии связывают файлы с папкой, рядом с ней видно их количество. Выделение стало тоньше.",
    [0, 242, 238],
    [0, 211, 238],
  ],
  [
    "Свойства",
    "Компактная шапка",
    "Статус и теги собраны в одну строку с датой. У ссылок исчезли рамки.",
    [284, 170, 228],
    [273, 108, 783],
  ],
  [
    "Задачи",
    "Прогресс в списке",
    "Рядом с заголовком виден прогресс. Для начатой задачи есть отметка «В работе».",
    [291, 370, 332],
    [260, 362, 560],
  ],
  [
    "Строка",
    "Строка под курсором",
    "Текущая строка подсвечена по ширине текста. Её номер ярче, остальные уходят на второй план.",
    [255, 410, 238],
    [231, 359, 828],
  ],
  [
    "Пометки",
    "Выделения и цитаты",
    "Важные слова подчёркнуты маркером. Цитату выделяют тёплый фон и кавычки на полях.",
    [292, 638, 157],
    [263, 466, 767],
  ],
  [
    "Связи",
    "Подсказка у ссылки",
    "При наведении видны первые строки связанной заметки и число открытых задач в ней.",
    [311, 244, 385],
    [256, 210, 770],
  ],
  [
    "Окно",
    "Единое окно",
    "Редактор доходит до края окна. Боковая панель и вкладки выровнены по общим разделителям.",
    [122, 0, 217],
    [13, 0, 740],
  ],
  [
    "Графит",
    "Графит и мята",
    "Более нейтральный серый фон, мятный акцент у активных элементов и мягкий белый текст.",
    [289, 107, 330],
    [262, 93, 703],
  ],
].map(([short, title, description, thumb, crop], i) => ({
  id: i + 1,
  short,
  title,
  description,
  thumb,
  crop,
  solo: [i + 1],
}));
const frame = [0, 0, width],
  base = [];
const num = (n) => String(n).padStart(2, "0");

// Fit the Mac window rather than reflowing it at the width of the chat.
function Scene({ choices, crop = frame, cls = "", toggle }) {
  const box = useRef();
  const [x, y, w] = crop;
  useLayoutEffect(() => {
    const el = box.current;
    const update = () => {
      const k = Math.max(el.clientWidth / w, el.clientHeight / (height - y));
      const left = Math.min(x, Math.max(0, width - el.clientWidth / k));
      el.firstElementChild.style.transform = "scale(" + k + ") translate(" + -left + "px," + -y + "px)";
    };
    update();
    const observer = new ResizeObserver(update);
    observer.observe(el);
    return () => observer.disconnect();
  }, [x, y, w]);
  return (
    <div className={"scene " + cls} ref={box} onClick={toggle} title={toggle ? "Сравнить детали" : undefined}>
      <Window choices={choices} />
    </div>
  );
}

const Choice = React.memo(function Choice({ idea, active, combine, choose }) {
  return (
    <div
      className="choice"
      role="button"
      tabIndex={0}
      onKeyDown={(e) => {
        if (e.key === "Enter" || e.key === " ") {
          e.preventDefault();
          choose(idea.id);
        }
      }}
      onClick={() => choose(idea.id)}
      aria-pressed={active}
      aria-label={num(idea.id) + " " + idea.title}
      title={idea.title}
    >
      <Scene choices={idea.solo} crop={idea.thumb} cls="tile-image" />
      <span className="choice-caption">
        <span>{num(idea.id)}</span>
        {idea.short}
        {combine && (active ? <Check size={14} /> : <Plus size={14} />)}
      </span>
    </div>
  );
});

function Gallery() {
  const [index, focus] = useState(1);
  const [mix, setMix] = useState(null);
  const [detail, zoom] = useState(false);
  const [before, showBefore] = useState(false);
  const idea = ideas[index - 1],
    current = mix ?? idea.solo;
  const combined = mix !== null;
  const showingBase = (!detail && before) || !current.length;
  const number = num(index) + " / 10";
  function choose(id) {
    showBefore(false);
    if (combined) {
      const next = mix.includes(id) ? mix.filter((n) => n !== id) : [...mix, id];
      setMix(next);
      if (!next.length) zoom(false);
      focus(next.at(-1) ?? id);
    } else focus(id);
  }
  function move(delta) {
    const order = combined && mix.length ? mix : ideas.map((a) => a.id);
    const i = order.indexOf(index);
    focus(order[(i + delta + order.length) % order.length]);
    showBefore(false);
  }
  function toggleMix() {
    showBefore(false);
    setMix(combined ? null : [index]);
  }
  useEffect(() => {
    const press = (e) => {
      if (e.defaultPrevented || e.metaKey || e.ctrlKey || e.altKey || e.shiftKey) return;
      if (e.key === "ArrowLeft" || e.key === "ArrowRight") {
        e.preventDefault();
        move(e.key === "ArrowRight" ? 1 : -1);
      } else if (/^[0-9]$/.test(e.key)) choose(Number(e.key) || 10);
      else if (e.key === "Escape") {
        showBefore(false);
        zoom(false);
      }
    };
    window.addEventListener("keydown", press);
    return () => window.removeEventListener("keydown", press);
  });
  const title = showingBase
    ? "Текущий дизайн"
    : combined && current.length > 1
      ? "Своё сочетание"
      : idea.title;
  const text = showingBase
    ? "Так выглядит ordnNote 0.6.1. Сравнение на одной и той же заметке «Домашняя студия»."
    : combined && current.length > 1
      ? current.map((i) => num(i) + " " + ideas[i - 1].short.toLowerCase()).join("   ·   ")
      : idea.description;
  return (
    <div className={"lab-demo" + (window.__inline ? "" : " standalone")}>
      <div className="demo-header">
        <div className="demo-title" aria-live="polite">
          {!showingBase && <span>{combined && current.length > 1 ? <Layers size={17} /> : number}</span>}
          <strong>{title}</strong>
        </div>
        <div className="demo-actions">
          <button
            title="Показать текущий дизайн"
            aria-pressed={showingBase}
            disabled={!current.length}
            onClick={() => {
              zoom(false);
              showBefore(!showingBase);
            }}
          >
            <Eye size={16} />
            {showingBase ? "К варианту" : "Сейчас"}
          </button>
          <button
            title="Сравнить детали с текущим дизайном"
            disabled={!current.length}
            aria-pressed={detail}
            onClick={() => {
              showBefore(false);
              zoom(!detail);
            }}
          >
            {detail ? <Maximize2 size={15} /> : <ScanSearch size={16} />}
            {detail ? "Всё окно" : "Детали"}
          </button>
          {(!combined || current.length > 1) && (
            <div className="arrows">
              <button title="Предыдущий вариант" aria-label="Предыдущий вариант" onClick={() => move(-1)}>
                <ChevronLeft size={17} />
              </button>
              <button title="Следующий вариант" aria-label="Следующий вариант" onClick={() => move(1)}>
                <ChevronRight size={17} />
              </button>
            </div>
          )}
        </div>
      </div>
      <div className="demo-desc">{text}</div>
      {detail ? (
        <div
          className={index === 3 ? "details compare-tree" : "details"}
          onClick={() => zoom(false)}
          title="Показать всё окно"
        >
          <div>
            <div className="detail-label">Сейчас</div>
            <Scene choices={base} crop={idea.crop} />
          </div>
          <div>
            <div className="detail-label">
              {combined ? "Сочетание" : "Вариант " + num(idea.id)}
              <span>{idea.short}</span>
            </div>
            <Scene choices={current} crop={idea.crop} />
          </div>
        </div>
      ) : (
        <Scene
          choices={showingBase ? base : current}
          cls="hero"
          toggle={
            current.length
              ? () => {
                  showBefore(false);
                  zoom(true);
                }
              : undefined
          }
        />
      )}
      <div className="demo-picker">
        <span>{combined ? "Выбрано " + current.length : "10 вариантов"}</span>
        {combined && (
          <button
            title="Снять выбор"
            aria-label="Снять выбор"
            disabled={!mix.length}
            onClick={() => {
              setMix([]);
              zoom(false);
              showBefore(false);
            }}
          >
            <RotateCcw size={14} />
          </button>
        )}
        <button className="mix" aria-pressed={combined} onClick={toggleMix}>
          <Layers size={15} />
          {combined ? "По одному" : "Собрать свой"}
        </button>
      </div>
      <div className="ideas">
        {ideas.map((item) => (
          <Choice
            key={item.id}
            idea={item}
            active={current.includes(item.id)}
            combine={combined}
            choose={choose}
          />
        ))}
      </div>
    </div>
  );
}
createRoot(document.getElementById("root")).render(<Gallery />);
