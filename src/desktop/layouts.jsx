import React from "react";
import { ArrowLeftRight, BookOpen, Braces, ChevronDown, Folder, X } from "lucide-react";
import {
  useDesk,
  Space,
  Lights,
  Logo,
  Tool,
  Glyph,
  FindButton,
  NewButton,
  SideButton,
  Aa,
  History,
  More,
  Pin,
  Crumb,
  InspectorButton,
  Tabs,
} from "./ui";
import { Details } from "./details";
import { Side, Rail } from "./navigation";
import { Paper } from "./paper";
import { folders, label } from "./data";

function StatusBar() {
  const { active, syntax, markdown, open } = useDesk();
  const words = active.body.replace(/^- \[[xX ]\] /gm, "").match(/[\p{L}\p{N}]+/gu)?.length || 0;
  return (
    <div className="d-statusbar">
      <button onClick={() => open("folder")}>
        <Folder size={13} />
        {folders[active.group]}
      </button>
      <Space />
      <span>
        {words} {{ one: "слово", few: "слова" }[new Intl.PluralRules("ru").select(words)] || "слов"}
      </span>
      <span>{active.body.length} зн.</span>
      <button onClick={() => markdown(!syntax)} title="Переключить разметку">
        {syntax ? (
          <>
            <BookOpen size={13} />
            Чтение
          </>
        ) : (
          <>
            <Braces size={13} />
            Markdown
          </>
        )}
      </button>
    </div>
  );
}
function Bar() {
  const { index, side, inspector, active, syntax, markdown } = useDesk();
  if (index === 9)
    return (
      <div className="d-top d-split-top">
        <Glyph p={active} />
        <span className="d-clip">{label(active)}</span>
        <Space />
        <Pin />
        <Aa />
        <More />
        {!inspector && <InspectorButton />}
      </div>
    );
  const tabbed = [1, 3, 7].includes(index);
  return (
    <div className={"d-top" + (tabbed ? " tabbed" : "")}>
      {!side && index !== 2 && (
        <>
          <Lights />
          <SideButton />
        </>
      )}

      {index === 5 && <Logo />}
      {index === 6 && <FindButton />}
      {tabbed ? (
        <Tabs />
      ) : (
        <>
          <History />
          {index === 2 || index === 4 || index === 6 ? <Space /> : <Crumb />}
        </>
      )}
      <Space />
      {index === 2 && (
        <>
          <Aa />
          <Pin />
          {!side && <NewButton />}
        </>
      )}
      {[0, 6, 8].includes(index) && (
        <>
          <Pin />
          <Aa />
        </>
      )}
      {index === 3 && (
        <>
          <Pin />
          <Aa />
        </>
      )}
      {index === 4 && (
        <>
          <FindButton />
          <Pin />
          <Aa />
        </>
      )}
      {index === 5 && (
        <>
          <FindButton />
          <Pin />
        </>
      )}
      {index === 7 && (
        <Tool icon={syntax ? BookOpen : Braces} name="Переключить разметку" run={() => markdown(!syntax)} />
      )}
      {index === 6 && <NewButton />}
      <More />
      {(([1, 5, 8].includes(index) && !inspector) || index === 2) && <InspectorButton />}
    </div>
  );
}
function WindowBody() {
  const { index, inspector, other, note, open, go, inspect } = useDesk();
  return (
    <main className="d-body d-grow">
      <div className="d-primary d-grow">
        <Bar />
        {[1, 3, 7].includes(index) && (
          <div className="d-under">
            <History />
            <Crumb />
            <Space />
            {index !== 3 && (
              <>
                <Pin />
                <Aa />
              </>
            )}
          </div>
        )}
        <Paper />
        {[1, 3, 7].includes(index) && <StatusBar />}
      </div>
      {index === 9 && inspector ? (
        <div className="d-secondary">
          <div className="d-top d-split-top">
            <Tool name="Поменять местами" icon={ArrowLeftRight} run={() => go(other)} />
            <button className="d-choose" onClick={() => open("other")}>
              <Glyph p={note(other)} />
              <span className="d-clip">{label(note(other))}</span>
              <ChevronDown size={14} />
            </button>
            <Space />
            <Tool name="Закрыть вторую заметку" icon={X} run={() => inspect(false)} />
          </div>
          <Paper second />
        </div>
      ) : (
        <Details />
      )}
    </main>
  );
}
export function Desktop() {
  const { index } = useDesk();
  return (
    <div className="d-frame">
      {[2, 5, 9].includes(index) && <Rail />}
      <Side />
      <WindowBody />
    </div>
  );
}
